"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};
const read = (name: string) => () => document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? null;

/** The clinic's name and WhatsApp number from the root layout's meta tags (null while rendering on the server). */
export function useClinicContact(): { name: string | null; whatsapp: string | null } {
  const name = useSyncExternalStore(noop, read("clinic-name"), () => null);
  const whatsapp = useSyncExternalStore(noop, read("clinic-whatsapp"), () => null);
  return { name, whatsapp };
}
