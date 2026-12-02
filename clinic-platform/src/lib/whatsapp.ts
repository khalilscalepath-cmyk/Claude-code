/** Click-to-chat link. Works with no API keys: it opens WhatsApp with the message typed in. */
export function whatsappLink(e164: string, text?: string): string {
  const digits = e164.replace(/\D/g, "");
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

export function telLink(e164: string): string {
  return `tel:${e164.replace(/[^\d+]/g, "")}`;
}
