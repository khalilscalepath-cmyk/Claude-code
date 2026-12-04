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

/**
 * The same reference every time for the same key, e.g. a demo clinic's [DEMO DATA] marker for
 * one day. Looks like any other reference. FNV-1a, then a murmur3 finaliser per character.
 */
export function fixedReference(prefix: string, key: string, length = 5): string {
  let hash = 0x811c9dc5;
  for (const ch of key) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  let code = "";
  for (let i = 0; i < length; i++) {
    hash = (hash + 0x9e3779b9) >>> 0;
    hash ^= hash >>> 16;
    hash = Math.imul(hash, 0x85ebca6b) >>> 0;
    hash ^= hash >>> 13;
    hash = Math.imul(hash, 0xc2b2ae35) >>> 0;
    hash = (hash ^ (hash >>> 16)) >>> 0;
    code += ALPHABET[hash % ALPHABET.length];
  }
  return `${prefix.toUpperCase()}-${code}`;
}
