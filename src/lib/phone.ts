import { CompanyConfig, PartnerRole } from '../types';

/**
 * Normalizes a phone number into digits suitable for WhatsApp links.
 * Strips spaces, '+', dashes, parentheses, and leading '00' international exit prefix;
 * prepends Colombia prefix '57' when a 10-digit mobile number starting with '3' is provided.
 */
export function formatWhatsAppPhone(phone?: string): string {
  let digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00') && digits.length > 10) {
    digits = digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('3')) {
    return `57${digits}`;
  }
  return digits;
}

/**
 * Checks whether a phone value yields a valid E.164-like WhatsApp digit length.
 */
export function isValidWhatsAppPhone(phone?: string): boolean {
  const digits = formatWhatsAppPhone(phone);
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Resolves the configured WhatsApp digits for a specialist role, optionally falling back
 * to the company general phone if the specialist does not have one configured.
 */
export function getPartnerWhatsAppPhone(
  role: PartnerRole,
  config: CompanyConfig,
  useGeneralFallback = false
): string {
  const raw =
    role === 'sistemas'
      ? config.phoneSistemas
      : role === 'catastral'
        ? config.phoneCatastral
        : config.phoneContabilidad;
  if (isValidWhatsAppPhone(raw)) {
    return formatWhatsAppPhone(raw);
  }
  if (useGeneralFallback && isValidWhatsAppPhone(config.generalPhone)) {
    return formatWhatsAppPhone(config.generalPhone);
  }
  return '';
}

/**
 * Builds a direct WhatsApp URL using api.whatsapp.com/send (consistent across desktop & mobile),
 * returning an empty string if no valid phone number is configured.
 */
export function buildWhatsAppUrl(
  phone?: string,
  message?: string,
  fallbackPhone?: string
): string {
  const target = isValidWhatsAppPhone(phone)
    ? formatWhatsAppPhone(phone)
    : isValidWhatsAppPhone(fallbackPhone)
      ? formatWhatsAppPhone(fallbackPhone)
      : '';
  if (!target) return '';
  const query = message ? `&text=${encodeURIComponent(message)}` : '';
  return `https://api.whatsapp.com/send?phone=${target}${query}`;
}

/**
 * Validates whether a string looks like a Web3Forms UUID access key.
 */
export function isValidWeb3FormsKey(key?: string): boolean {
  if (!key) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key.trim());
}
