import React, { useState, useEffect } from 'react';
import { 
  X, Send, CheckCircle2, MessageSquare, Mail,
  AlertCircle, Laptop, Compass, 
  FileSpreadsheet, Copy, Check
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { PartnerRole, CompanyConfig, QuoteFormData } from '../types';
import { PARTNERS } from '../data/partners';
import { buildWhatsAppUrl, getPartnerWhatsAppPhone, isValidWeb3FormsKey } from '../lib/phone';

interface QuotationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialRole?: PartnerRole;
  config: CompanyConfig;
}

type EmailStatus = 'idle' | 'sent' | 'needs_activation' | 'error';

const createEmptyFormData = (role: PartnerRole): QuoteFormData => ({
  partnerId: role,
  clientName: '',
  companyName: '',
  email: '',
  phone: '',
  city: '',
  department: '',
  serviceType: PARTNERS.find(p => p.id === role)?.quoteOptions.serviceTypes[0] || '',
  specificRequirements: '',
  subscriberCount: '',
  propertyType: '',
  propertyArea: '',
  providerType: '',
  urgency: 'media',
  notes: '',
});

export const QuotationModal: React.FC<QuotationModalProps> = ({
  isOpen,
  onClose,
  initialRole = 'sistemas',
  config,
}) => {
  const [selectedRole, setSelectedRole] = useState<PartnerRole>(initialRole);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedData, setSubmittedData] = useState<QuoteFormData | null>(null);
  const [emailStatus, setEmailStatus] = useState<EmailStatus>('idle');
  const [emailNotice, setEmailNotice] = useState('');
  const [copied, setCopied] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Form state
  const [formData, setFormData] = useState<QuoteFormData>(() => createEmptyFormData(initialRole));

  useEffect(() => {
    if (isOpen) {
      const role = initialRole || 'sistemas';
      setSelectedRole(role);
      setSubmittedData(null);
      setEmailStatus('idle');
      setEmailNotice('');
      setErrorMessage('');
      setCopied(false);
      setIsSubmitting(false);
      setFormData(createEmptyFormData(role));
    }
  }, [initialRole, isOpen]);

  if (!isOpen) return null;

  const currentPartner = PARTNERS.find(p => p.id === selectedRole) || PARTNERS[0];

  const getRecipientEmail = () => {
    switch (selectedRole) {
      case 'sistemas': return config.emailSistemas.trim();
      case 'catastral': return config.emailCatastral.trim();
      case 'contabilidad': return config.emailContabilidad.trim();
    }
  };

  const getRecipientPhone = () => getPartnerWhatsAppPhone(selectedRole, config);

  const handleRoleChange = (role: PartnerRole) => {
    setSelectedRole(role);
    setFormData(prev => ({
      ...prev,
      partnerId: role,
      serviceType: PARTNERS.find(p => p.id === role)?.quoteOptions.serviceTypes[0] || '',
    }));
  };

  const buildEmailSummary = (data: QuoteFormData, recipient: string) => {
    const emailSubject = `Nueva Cotización SISCAT - [${currentPartner.profession.toUpperCase()}] - ${data.clientName}`;
    const emailBody = `
=============================================
SOLICITUD DE COTIZACIÓN - SISCAT
MÓDULO: ${currentPartner.profession.toUpperCase()}
DESTINATARIO: ${recipient}
=============================================

DATOS DEL CLIENTE:
- Nombre: ${data.clientName}
- Empresa / Entidad: ${data.companyName || 'No especificada'}
- Ciudad / Municipio: ${data.city}, ${data.department}
- Correo Electrónico: ${data.email}
- Teléfono / WhatsApp: ${data.phone}

DETALLES DEL SERVICIO:
- Servicio Solicitado: ${data.serviceType}
- Urgencia: ${data.urgency.toUpperCase()}
${data.subscriberCount ? `- Cantidad de Suscriptores / Usuarios: ${data.subscriberCount}\n` : ''}${data.propertyType ? `- Tipo de Predio / Objeto: ${data.propertyType}\n` : ''}${data.propertyArea ? `- Área / Dimensión: ${data.propertyArea}\n` : ''}${data.providerType ? `- Tipo de Prestador: ${data.providerType}\n` : ''}
DESCRIPCIÓN DE LA NECESIDAD:
${data.specificRequirements}

${data.notes ? `NOTAS ADICIONALES:\n${data.notes}\n` : ''}=============================================
Enviado desde el Portal Web Oficial SISCAT
    `.trim();
    return { emailSubject, emailBody };
  };

  const fetchWithTimeout = async (input: string, init: RequestInit, timeoutMs = 12000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const sendViaVercelApi = async (recipient: string, emailSubject: string, emailBody: string, data: QuoteFormData) => {
    const res = await fetchWithTimeout(
      '/api/send-quote',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          recipient,
          subject: emailSubject,
          replyTo: data.email,
          text: emailBody,
        }),
      },
      8000
    );
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) return false;
    const json = await res.json();
    return Boolean(json?.ok);
  };

  const sendViaFormSubmit = async (recipient: string, emailSubject: string, data: QuoteFormData) => {
    const res = await fetchWithTimeout(
      `https://formsubmit.co/ajax/${encodeURIComponent(recipient)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          _subject: emailSubject,
          _replyto: data.email,
          _template: 'table',
          _captcha: 'false',
          Especialidad: currentPartner.profession,
          Socio_Destinatario: recipient,
          Cliente: data.clientName,
          Empresa: data.companyName || 'Particular',
          Telefono_WhatsApp: data.phone,
          Correo_Cliente: data.email,
          Ubicacion: `${data.city}, ${data.department}`,
          Servicio_Solicitado: data.serviceType,
          Urgencia: data.urgency.toUpperCase(),
          Detalles: data.specificRequirements,
          Suscriptores_o_Alcance: data.subscriberCount || data.propertyType || data.providerType || 'N/A',
          Dimension_o_Area: data.propertyArea || 'N/A',
        }),
      },
      12000
    );
    const json = await res.json();
    const ok = json.success === 'true' || json.success === true;
    return { ok, message: String(json.message || '') };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage('');
    setEmailStatus('idle');
    setEmailNotice('');

    const recipient = getRecipientEmail();
    const { emailSubject, emailBody } = buildEmailSummary(formData, recipient);

    try {
      let status: EmailStatus = 'error';
      let notice = '';

      // 1. Prefer fast Vercel serverless email dispatch when configured (RESEND_API_KEY)
      try {
        const apiSent = await sendViaVercelApi(recipient, emailSubject, emailBody, formData);
        if (apiSent) {
          status = 'sent';
        }
      } catch (err) {
        console.warn('Vercel /api/send-quote unavailable, falling back:', err);
      }

      // 2. Otherwise use Web3Forms when a valid UUID access key is configured
      if (status !== 'sent' && isValidWeb3FormsKey(config.web3FormsKey)) {
        try {
          const res = await fetchWithTimeout('https://api.web3forms.com/submit', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: JSON.stringify({
              access_key: config.web3FormsKey!.trim(),
              subject: emailSubject,
              from_name: `SISCAT Cotizaciones - ${formData.clientName}`,
              to_email: recipient,
              reply_to: formData.email,
              message: emailBody,
              ...formData,
              modulo_profesional: currentPartner.profession,
              destinatario_profesional: recipient,
            }),
          }, 10000);
          const json = await res.json();
          if (res.ok && json.success) {
            status = 'sent';
          }
        } catch (err) {
          console.warn('Web3Forms dispatch error, falling back to FormSubmit:', err);
        }
      }

      if (status !== 'sent') {
        try {
          const fsResult = await sendViaFormSubmit(recipient, emailSubject, formData);
          if (fsResult.ok) {
            status = 'sent';
          } else if (fsResult.message.toLowerCase().includes('activat')) {
            status = 'needs_activation';
            notice = `El correo ${recipient} requiere una activación única en FormSubmit: revisa su bandeja de entrada (o spam) y haz clic en "Activate Form".`;
          } else {
            status = 'error';
            notice = fsResult.message || 'No se pudo confirmar el envío automático del correo.';
          }
        } catch (err) {
          console.warn('FormSubmit dispatch error:', err);
          status = 'error';
          notice = 'No fue posible conectar con el servidor de correo automático.';
        }
      }

      setIsSubmitting(false);
      setEmailStatus(status);
      setEmailNotice(notice);
      setSubmittedData({ ...formData });
      setFormData(createEmptyFormData(selectedRole));

      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
        });
      } catch (_) {}
    } catch (_) {
      setIsSubmitting(false);
      setErrorMessage('Ocurrió un error al procesar la cotización. Por favor intenta de nuevo o contáctanos por WhatsApp.');
    }
  };

  const getWhatsAppMessage = () => {
    if (!submittedData) return '';
    const message = [
      `Hola ${currentPartner.partnerName}, acabo de generar una solicitud de cotización en SISCAT:`,
      '',
      `*Especialidad:* ${currentPartner.profession}`,
      `*Cliente:* ${submittedData.clientName}`,
      `*Empresa:* ${submittedData.companyName || 'N/A'}`,
      `*Municipio:* ${submittedData.city}, ${submittedData.department}`,
      `*Servicio:* ${submittedData.serviceType}`,
      `*Detalles:* ${submittedData.specificRequirements}`,
      '',
      `*Correo:* ${submittedData.email}`,
      `*Tel:* ${submittedData.phone}`,
    ].join('\n');
    return message;
  };

  const getMailtoHref = () => {
    if (!submittedData) return '#';
    const recipient = getRecipientEmail();
    const { emailSubject, emailBody } = buildEmailSummary(submittedData, recipient);
    return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
  };

  const copySummaryToClipboard = () => {
    if (!submittedData) return;
    const text = `COTIZACIÓN SISCAT\nEspecialista: ${currentPartner.profession}\nCliente: ${submittedData.clientName}\nEmpresa: ${submittedData.companyName}\nServicio: ${submittedData.serviceType}\nCiudad: ${submittedData.city}\nTel: ${submittedData.phone}\nDetalles: ${submittedData.specificRequirements}`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-in fade-in">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border border-slate-100 overflow-hidden my-6">
        
        {/* Header Modal Bar */}
        <div className={`p-6 bg-gradient-to-r ${currentPartner.bgGradient} text-white flex items-center justify-between`}>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/20">
              {selectedRole === 'sistemas' && <Laptop className="w-6 h-6" />}
              {selectedRole === 'catastral' && <Compass className="w-6 h-6" />}
              {selectedRole === 'contabilidad' && <FileSpreadsheet className="w-6 h-6" />}
            </div>
            <div>
              <p className="text-xs uppercase font-extrabold tracking-widest text-white/80">
                Formulario de Cotización
              </p>
              <h3 className="text-xl sm:text-2xl font-bold">
                {currentPartner.profession}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/80 hover:text-white hover:bg-white/10 rounded-xl transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Modal Body: Either Success View or Form View */}
        {submittedData ? (
          <div className="p-6 sm:p-10 space-y-6">
            <div className="text-center max-w-md mx-auto">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h4 className="text-2xl font-extrabold text-slate-900 mb-2">
                {emailStatus === 'sent'
                  ? '¡Cotización Enviada con Éxito!'
                  : '¡Solicitud Registrada!'}
              </h4>
              <p className="text-sm text-slate-600">
                {emailStatus === 'sent' ? (
                  <>
                    Tu cotización fue enviada por correo al especialista a cargo:{' '}
                    <strong className="text-slate-900">{getRecipientEmail()}</strong>.
                  </>
                ) : (
                  <>
                    Especialista asignado:{' '}
                    <strong className="text-slate-900">{getRecipientEmail()}</strong>
                    {getRecipientPhone() ? ` (+${getRecipientPhone()})` : ''}. 
                  </>
                )}
              </p>
            </div>

            {emailStatus !== 'sent' && emailNotice && (
              <div className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                emailStatus === 'needs_activation'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {emailStatus === 'needs_activation'
                      ? 'Activación requerida para este nuevo correo'
                      : 'Aviso de envío automático de correo'}
                  </p>
                  <p>{emailNotice}</p>
                </div>
              </div>
            )}

            {/* Structured Receipt Card */}
            <div className="bg-slate-50 rounded-2xl p-6 border border-slate-200 text-sm space-y-3">
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase">
                <span>Resumen de la Solicitud</span>
                <span className="text-blue-600">{currentPartner.profession}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-slate-700">
                <div>
                  <span className="text-xs text-slate-400 block">Solicitante:</span>
                  <strong>{submittedData.clientName}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Empresa / Municipio:</span>
                  <strong>{submittedData.companyName || 'Particular'} ({submittedData.city})</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Teléfono / Celular:</span>
                  <strong>{submittedData.phone}</strong>
                </div>
                <div>
                  <span className="text-xs text-slate-400 block">Correo del Cliente:</span>
                  <strong>{submittedData.email}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-slate-400 block">Servicio Solicitado:</span>
                  <strong className="text-blue-700">{submittedData.serviceType}</strong>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-xs text-slate-400 block">Requerimientos:</span>
                  <p className="text-xs text-slate-600 italic bg-white p-2.5 rounded-lg border border-slate-200 mt-1">
                    "{submittedData.specificRequirements}"
                  </p>
                </div>
              </div>
            </div>

            {/* Quick Actions after Submission */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              {buildWhatsAppUrl(getRecipientPhone(), getWhatsAppMessage()) && (
                <a
                  href={buildWhatsAppUrl(getRecipientPhone(), getWhatsAppMessage())}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-md shadow-emerald-600/20 transition text-sm text-center"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Confirmar por WhatsApp</span>
                </a>
              )}

              {emailStatus !== 'sent' && (
                <a
                  href={getMailtoHref()}
                  className="w-full sm:flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl shadow-md shadow-blue-600/20 transition text-sm text-center"
                >
                  <Mail className="w-4 h-4" />
                  <span>Enviar por Correo</span>
                </a>
              )}

              <button
                type="button"
                onClick={copySummaryToClipboard}
                className="w-full sm:flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl border border-slate-200 transition text-sm"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copiado al Portapapeles' : 'Copiar Resumen'}</span>
              </button>
            </div>

            <div className="flex items-center justify-center gap-6 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSubmittedData(null);
                  setEmailStatus('idle');
                  setEmailNotice('');
                  setCopied(false);
                  setFormData(createEmptyFormData(selectedRole));
                }}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition underline"
              >
                Realizar otra cotización
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmittedData(null);
                  onClose();
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition underline"
              >
                Cerrar ventana
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
            
            {/* Step 1: Change Module Role if needed */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                1. Selecciona el Profesional a Quien Dirigir la Cotización:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PARTNERS.map(partner => (
                  <button
                    key={partner.id}
                    type="button"
                    onClick={() => handleRoleChange(partner.id)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold text-left transition ${
                      selectedRole === partner.id
                        ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {partner.id === 'sistemas' && <Laptop className="w-4 h-4 shrink-0 text-blue-400" />}
                    {partner.id === 'catastral' && <Compass className="w-4 h-4 shrink-0 text-emerald-400" />}
                    {partner.id === 'contabilidad' && <FileSpreadsheet className="w-4 h-4 shrink-0 text-amber-400" />}
                    <span className="truncate">{partner.profession}</span>
                  </button>
                ))}
              </div>

              {/* Recipient Notice */}
              <div className="mt-2.5 flex items-center justify-between p-2 rounded-lg bg-blue-50/80 border border-blue-200 text-blue-800 text-[11px]">
                <span className="flex items-center gap-1.5 font-medium">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  Esta cotización llegará directamente a: <strong>{getRecipientEmail()}</strong>
                </span>
                {getRecipientPhone() && (
                  <span className="font-semibold text-blue-600 hidden sm:inline">
                    +{getRecipientPhone()}
                  </span>
                )}
              </div>
            </div>

            {/* Step 2: Contact Information */}
            <div className="space-y-4">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                2. Datos de Contacto y Ubicación:
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre Completo *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Juan Pérez"
                    value={formData.clientName}
                    onChange={e => setFormData({ ...formData, clientName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Empresa, Alcaldía o Entidad
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Acueducto Municipal / Persona Natural"
                    value={formData.companyName}
                    onChange={e => setFormData({ ...formData, companyName: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Correo Electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="ejemplo@correo.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono / Celular WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej. 310 123 4567"
                    value={formData.phone}
                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Municipio / Ciudad *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Bogotá, Facatativá, Girardot..."
                    value={formData.city}
                    onChange={e => setFormData({ ...formData, city: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Departamento *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Cundinamarca, Boyacá, Tolima..."
                    value={formData.department}
                    onChange={e => setFormData({ ...formData, department: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                  />
                </div>
              </div>
            </div>

            {/* Step 3: Specific parameters for the selected module */}
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                3. Requerimientos Específicos para {currentPartner.profession}:
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Servicio Principal Solicitado *
                </label>
                <select
                  required
                  value={formData.serviceType}
                  onChange={e => setFormData({ ...formData, serviceType: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                >
                  {currentPartner.quoteOptions.serviceTypes.map((st, idx) => (
                    <option key={idx} value={st}>{st}</option>
                  ))}
                </select>
              </div>

              {/* Dynamic Context Fields based on profession */}
              {selectedRole === 'sistemas' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Cantidad Aproximada de Suscriptores / Usuarios
                    </label>
                    <select
                      value={formData.subscriberCount}
                      onChange={e => setFormData({ ...formData, subscriberCount: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                    >
                      <option value="">Selecciona un rango...</option>
                      {currentPartner.quoteOptions.unitTypes.map((u, idx) => (
                        <option key={idx} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Servicios a Facturar
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. Acueducto y Alcantarillado, Aseo"
                      value={formData.propertyType}
                      onChange={e => setFormData({ ...formData, propertyType: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                    />
                  </div>
                </div>
              )}

              {selectedRole === 'catastral' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Alcance / Tipo de Predio o Red
                    </label>
                    <select
                      value={formData.propertyType}
                      onChange={e => setFormData({ ...formData, propertyType: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                    >
                      <option value="">Selecciona el alcance...</option>
                      {currentPartner.quoteOptions.unitTypes.map((u, idx) => (
                        <option key={idx} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Área Aprox. (m² / Has) o Km de Red
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. 15 Hectáreas / 12 Km de tubería"
                      value={formData.propertyArea}
                      onChange={e => setFormData({ ...formData, propertyArea: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white transition"
                    />
                  </div>
                </div>
              )}

              {selectedRole === 'contabilidad' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Tipo de Entidad / Prestador
                    </label>
                    <select
                      value={formData.providerType}
                      onChange={e => setFormData({ ...formData, providerType: e.target.value })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                    >
                      <option value="">Selecciona el tipo...</option>
                      {currentPartner.quoteOptions.unitTypes.map((u, idx) => (
                        <option key={idx} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Urgencia de Presentación SUI
                    </label>
                    <select
                      value={formData.urgency}
                      onChange={e => setFormData({ ...formData, urgency: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition"
                    >
                      <option value="alta">Urgente (Plazo SSPD por vencer)</option>
                      <option value="media">Normal (1 mes)</option>
                      <option value="planeacion">Planificación periódica</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Descripción Detallada de la Necesidad o Proyecto *
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Por favor indícanos detalles específicos, estado actual de la información o normativas a cumplir..."
                  value={formData.specificRequirements}
                  onChange={e => setFormData({ ...formData, specificRequirements: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white transition"
                />
              </div>
            </div>

            {errorMessage && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Submission buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200">
              <span className="text-xs text-slate-500">
                Al enviar, recibirás copia y el socio especialista te contactará.
              </span>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full sm:w-auto px-5 py-2.5 text-slate-600 hover:text-slate-800 text-sm font-semibold rounded-xl hover:bg-slate-100 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 px-7 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold rounded-xl shadow-md shadow-blue-500/25 transition disabled:opacity-50 text-sm"
                >
                  {isSubmitting ? (
                    <span>Enviando cotización...</span>
                  ) : (
                    <>
                      <span>Enviar Cotización</span>
                      <Send className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </div>

          </form>
        )}

      </div>
    </div>
  );
};
