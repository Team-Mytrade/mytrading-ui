/**
 * Finding the record a spoken name means (backlog 10.19 LEAD-28 step 2): "al noor" for "Al-Noor Trading LLC", "النور"
 * for "شركة النور". No browser API and no service here, so it can be checked on its own. The person always sees which
 * record was found; nothing is chosen for them when two fit about as well.
 */

export interface NameMatch<T> { item: T; score: number }

// What a company is, not what it is called
const LEGAL = new Set(["llc", "ltd", "limited", "co", "company", "pvt", "inc", "est", "fze", "fzco", "the", "mr", "mrs", "ms",
  "شركه", "مؤسسه", "السيد", "السيده"].map((w) => fold(w)));
const ENOUGH = 0.6;
const SURE = 0.8;
const CLEARLY_AHEAD = 0.1;

/** Lower case, without accents, Arabic vowel marks or the letter forms people write either way (أ/ا, ة/ه, ى/ي). */
function fold(text: string): string {
  return text.normalize("NFKD").replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "").toLowerCase().replace(/ة/g, "ه").replace(/ى/g, "ي");
}

const wordsOf = (name: string): string[] => {
  const all = fold(name).replace(/l\.l\.c\.?/g, "llc").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "Al Noor", "Al-Noor" and "النور" without their article
  const kept = all.filter((w) => !LEGAL.has(w) && w !== "al" && w !== "el").map((w) => (w.startsWith("ال") && w.length > 4 ? w.slice(2) : w));
  return kept.length ? kept : all;
};
const oneWord = (name: string): string => fold(name).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !LEGAL.has(w)).join("");

const distance = (a: string, b: string): number => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
};
const alike = (a: string, b: string): number => (a === b ? 1 : 1 - distance(a, b) / Math.max(a.length, b.length));

/** 1 = the same name; under ENOUGH = not it. */
export const nameScore = (said: string, name: string): number => {
  const a = wordsOf(said);
  const b = wordsOf(name);
  if (!a.length || !b.length) return 0;
  const joined = alike(oneWord(said), oneWord(name));
  if (joined === 1) return 1;
  const found = a.reduce((sum, w) => {
    const best = Math.max(...b.map((x) => alike(w, x)));
    return sum + (best >= 0.7 ? best : 0);
  }, 0) / a.length;
  // Part of a longer name fits, the whole name fits better
  const words = found * (0.7 + 0.3 * (Math.min(a.length, b.length) / Math.max(a.length, b.length)));
  return Math.max(words, joined >= 0.75 ? joined * 0.95 : 0);
};

/** The records the heard spellings fit, best first. namesOf: every name a record goes by. */
export const matchNames = <T,>(heard: string[], items: T[], namesOf: (item: T) => (string | null | undefined)[], most = 6): NameMatch<T>[] =>
  items
    .map((item) => ({ item, score: Math.max(0, ...namesOf(item).flatMap((n) => (n ? heard.map((h) => nameScore(h, n)) : []))) }))
    .filter((m) => m.score >= ENOUGH)
    .sort((x, y) => y.score - x.score)
    .slice(0, most);

/** The one it clearly is, else null: the person chooses. */
export const sureMatch = <T,>(matches: NameMatch<T>[]): T | null =>
  matches.length && matches[0].score >= SURE && (matches.length === 1 || matches[0].score - matches[1].score >= CLEARLY_AHEAD) ? matches[0].item : null;
