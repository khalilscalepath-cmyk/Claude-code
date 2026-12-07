/**
 * SMS length maths. GSM-7 fits 160 characters in one message (153 per part when split);
 * a single character outside GSM-7 (emoji, curly quotes) switches the whole text to UCS-2:
 * 70 characters, 67 per part. Patient copy should fit one GSM-7 segment where possible.
 */

const GSM7_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà";
const GSM7_EXTENDED = "^{}\\[~]|€";

export type SmsInfo = {
  encoding: "GSM-7" | "UCS-2";
  characters: number;
  segments: number;
  /** Characters that forced UCS-2, so copy can be fixed. */
  nonGsm: string[];
};

export function smsInfo(text: string): SmsInfo {
  const nonGsm = new Set<string>();
  let units = 0;
  for (const ch of text) {
    if (GSM7_BASIC.includes(ch)) units += 1;
    else if (GSM7_EXTENDED.includes(ch)) units += 2;
    else nonGsm.add(ch);
  }
  if (nonGsm.size === 0) {
    return {
      encoding: "GSM-7",
      characters: units,
      segments: units <= 160 ? 1 : Math.ceil(units / 153),
      nonGsm: [],
    };
  }
  // UCS-2 counts UTF-16 code units (emoji take two).
  const u = text.length;
  return {
    encoding: "UCS-2",
    characters: u,
    segments: u <= 70 ? 1 : Math.ceil(u / 67),
    nonGsm: [...nonGsm],
  };
}
