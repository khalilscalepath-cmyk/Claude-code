"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, inputClass } from "../_components/ui";

/** Only send people back to this site's hub or front-desk screen, never to another site or the login page. */
function safeNext(value: string | null): string {
  return value && /^\/(agency|desk)(\/|\?|$)/.test(value) && !value.startsWith("/agency/login") && !value.startsWith("/desk/login") ? value : "/agency";
}

export function LoginForm() {
  const params = useSearchParams();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!pin.trim()) {
      setError("Enter the PIN");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/agency/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (res.ok && body?.ok) {
        location.replace(safeNext(params.get("next")));
        return;
      }
      setError(body?.error ?? "Couldn't sign in. Try again.");
      setPin("");
    } catch {
      setError("No connection. Check your internet and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">PIN</span>
        <input
          type="password"
          name="pin"
          autoComplete="current-password"
          autoFocus
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "pin-error" : undefined}
          className={`${inputClass} h-12 text-lg tracking-widest`}
        />
      </label>
      <p id="pin-error" role="alert" aria-live="polite" className="min-h-5 text-sm text-danger">
        {error}
      </p>
      <Button type="submit" variant="primary" disabled={busy} className="h-12">
        {busy ? "Checking…" : "Sign in"}
      </Button>
    </form>
  );
}
