declare const process: { env: Record<string, string | undefined> };

interface VercelRequest {
  method?: string;
  body?: {
    recipient?: string;
    subject?: string;
    replyTo?: string;
    text?: string;
    html?: string;
  };
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (data: unknown) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    res.status(501).json({
      ok: false,
      configured: false,
      error: 'RESEND_API_KEY is not configured in Vercel environment variables.',
    });
    return;
  }

  const { recipient, subject, replyTo, text, html } = req.body || {};

  if (!recipient || !EMAIL_REGEX.test(recipient.trim())) {
    res.status(400).json({ ok: false, error: 'Invalid recipient email address.' });
    return;
  }

  if (!subject || !text) {
    res.status(400).json({ ok: false, error: 'Missing required email subject or body.' });
    return;
  }

  const fromAddress =
    process.env.MAIL_FROM?.trim() || 'SISCAT Cotizaciones <onboarding@resend.dev>';

  try {
    const resendResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddress,
        to: [recipient.trim()],
        reply_to: replyTo && EMAIL_REGEX.test(replyTo.trim()) ? replyTo.trim() : undefined,
        subject: subject.trim(),
        text,
        html: html || undefined,
      }),
    });

    const data = (await resendResponse.json()) as { id?: string; message?: string };

    if (!resendResponse.ok) {
      res.status(resendResponse.status).json({
        ok: false,
        configured: true,
        error: data?.message || 'Resend rejected the email request.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      configured: true,
      id: data?.id,
      provider: 'resend',
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      configured: true,
      error: err instanceof Error ? err.message : 'Unexpected mail dispatch error.',
    });
  }
}
