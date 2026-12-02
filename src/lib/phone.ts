/**
 * Normalizes a phone number into digits suitable for WhatsApp wa.me links.
 * Strips spaces, '+', dashes, and parentheses; prepends Colombia prefix '57'
 * when a 10-digit mobile number starting with '3' is provided.
 */
export function formatWhatsAppPhone(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('3')) {
    return `57${digits}`;
  }
  return digits;
}

/**
 * Validates whether a string looks like a Web3Forms UUID access key.
 */
export function isValidWeb3FormsKey(key?: string): boolean {
  if (!key) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key.trim());
}
