import type { Metadata } from "next";
import { Suspense } from "react";
import { getActiveClient } from "@/config/client.config";
import { DeskLoginForm } from "./DeskLoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default function DeskLoginPage() {
  const client = getActiveClient();
  return (
    <main className="flex min-h-dvh flex-col">
      <header className="bg-frame px-4 py-4 text-frame-fg sm:px-8">
        <p className="font-medium">{client.clinic.name}</p>
      </header>
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-medium">Front desk</h1>
          <p className="mt-2 text-muted">Enter the front-desk PIN. This phone or tablet stays signed in for 7 days.</p>
          <Suspense fallback={null}>
            <DeskLoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
