/**
 * Which real services are switched on. Each one needs its keys in the environment
 * (Vercel → Settings → Environment Variables). Without them, messages go to the sandbox:
 * they're recorded and shown as a preview, but nothing is sent.
 */

export interface WhatsAppEnv {
  token: string;
  phoneNumberId: string;
  version: string;
  confirmationTemplate: string;
  templateLanguage: string;
}

export function whatsappEnv(): WhatsAppEnv | null {
  const token = process.env.WHATSAPP_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    version: process.env.WHATSAPP_API_VERSION?.trim() || "v27.0",
    confirmationTemplate: process.env.WHATSAPP_TEMPLATE_CONFIRMATION?.trim() || "booking_request_received",
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANG?.trim() || "en",
  };
}

export interface ResendEnv {
  key: string;
  from: string;
}

export function resendEnv(): ResendEnv | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return null;
  // Without a verified domain, Resend only delivers from this address to the account owner.
  return { key, from: process.env.RESEND_FROM?.trim() || "Clinic bookings <onboarding@resend.dev>" };
}
