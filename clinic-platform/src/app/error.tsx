"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ErrorScreen, errorPrimary, errorSecondary } from "@/components/ErrorScreen";
import { useClinicContact } from "@/components/useClinicContact";
import { whatsappLink } from "@/lib/whatsapp";

/** Something broke while showing a clinic page. Offer a retry, the booking page and WhatsApp. */
export default function ClinicError({ error, retry }: { error: unknown; retry: () => void }) {
  const { name, whatsapp } = useClinicContact();
  useEffect(() => {
    // Only the error code goes to the log: never what the patient typed.
    const digest = error instanceof Error && "digest" in error ? String((error as { digest?: unknown }).digest ?? "") : "";
    console.error(`[page] error${digest ? ` ${digest}` : ""}`);
  }, [error]);
  return (
    <ErrorScreen
      eyebrow={name ?? "Sorry"}
      title="Something went wrong on our side"
      actions={
        <>
          <button type="button" onClick={() => retry()} className={errorPrimary}>
            Try again
          </button>
          {whatsapp && (
            <a href={whatsappLink(whatsapp, `Hi${name ? ` ${name}` : ""}, I'd like to book a visit.`)} className={errorSecondary}>
              Message us on WhatsApp
            </a>
          )}
          <Link href="/" className={errorSecondary}>
            Back to the booking page
          </Link>
        </>
      }
    >
      Please try again. If it keeps happening, message us and we&apos;ll book you in.
    </ErrorScreen>
  );
}
