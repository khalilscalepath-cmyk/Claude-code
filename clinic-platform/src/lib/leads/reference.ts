// No 0/O, 1/I/L: easy to read out over the phone.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** "BSD-7K2QM" */
export function makeReference(prefix: string, length = 5): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return `${prefix.toUpperCase()}-${code}`;
}

/** A random code for links, e.g. the private review link or a patient's referral link. */
export function randomCode(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let code = "";
  for (const b of bytes) code += ALPHABET[b % ALPHABET.length];
  return code.toLowerCase();
}
