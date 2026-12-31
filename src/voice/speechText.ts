/** The plain text side of voice (backlog 10.19 LEAD-28): no browser API here, so it can be checked on its own. */

/** What was said put after what is already in the box, kept within the box's length. */
export const appendSpoken = (current: string, said: string, separator: string, maxLength?: number): string => {
  const words = said.trim();
  if (!words) return current;
  const before = current.trimEnd();
  const joined = before ? `${before}${separator}${words}` : words;
  // Never shortens what was typed, even when it is already over
  return maxLength != null && joined.length > maxLength ? joined.slice(0, Math.max(maxLength, current.length)) : joined;
};

/** "ar" when most of the letters are Arabic, else "en": an answer is read in the language it was written in. */
export const textLanguage = (text: string): "ar" | "en" => {
  const arabic = (text.match(/[\u0620-\u064A\u0671-\u06D3]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return arabic > latin ? "ar" : "en";
};

/** An answer without the marks nobody reads out (bullets, bold, headings, table lines, Ask MyTrade's part marks). */
export const speakable = (text: string): string => text
  .replace(/^[ \t:|-]*-{3,}[ \t:|-]*$/gm, "")
  .replace(/^[ \t]*(?:[-*•=>!]|#{1,6})[ \t]+/gm, "")
  .replace(/\*\*|__|`/g, "")
  .replace(/[ \t]*\|[ \t]*/g, ", ")
  .replace(/^(?:, ?)+|(?:, ?)+$/gm, "")
  .trim();

/**
 * Cut at sentence and line ends into short pieces: Chrome goes silent part-way through a long one. A full stop inside
 * a figure (1,200.50) isn't an end.
 */
export const speechPieces = (text: string, longest = 180): string[] => {
  const out: string[] = [];
  for (const sentence of text.split(/\n+|(?<=[.!?؟])\s+/)) {
    let rest = sentence.trim();
    while (rest.length > longest) {
      const space = rest.lastIndexOf(" ", longest);
      const cut = space > 0 ? space : longest;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
  }
  return out;
};
