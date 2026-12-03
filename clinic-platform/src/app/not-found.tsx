import type { Metadata } from "next";
import Link from "next/link";
import { ErrorScreen, errorPrimary, errorSecondary } from "@/components/ErrorScreen";
import { getActiveClient } from "@/config/client.config";
import { themeStyle } from "@/lib/theme";
import { whatsappLink } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: false } };

/** Any address that doesn't exist: the clinic's colours, a way to book, and a way to ask. */
export default function NotFound() {
  const client = getActiveClient();
  const { clinic } = client;
  return (
    <div style={themeStyle(client.theme)}>
      <ErrorScreen
        eyebrow={clinic.name}
        title="This page isn't here"
        actions={
          <>
            <Link href="/" className={errorPrimary}>
              Book a visit
            </Link>
            <a href={whatsappLink(clinic.whatsapp, `Hi ${clinic.name}, I'd like to book a visit.`)} className={errorSecondary}>
              Message us on WhatsApp
            </a>
          </>
        }
      >
        The link may be old or mistyped. You can still book a visit, or message us and we&apos;ll help.
      </ErrorScreen>
    </div>
  );
}
