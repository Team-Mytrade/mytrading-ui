import { lw } from "./listingWords";

// What a marketplace takes (common-service ListingWriter.Limits), checked while the person types

export interface Limits {
  marketplace: "AMAZON" | "NOON" | "STORE";
  shortestTitle: number;
  title: number;
  bullets: number;
  bullet: number;
  description: number;
  searchBytes: number;
  notInTitle: string;
}

/** Letters as people count them, not UTF-16 units. */
export const letters = (text: string) => [...text].length;
export const bytes = (text: string) => new TextEncoder().encode(text).length;
export const bulletLines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** brand: Amazon allows its signs in a title. */
export const titleProblems = (title: string, limits: Limits, brand: string): string[] => {
  const text = title.trim();
  const problems: string[] = [];
  if (text && letters(text) < limits.shortestTitle) problems.push(lw("At least {n} letters.", { n: limits.shortestTitle }));
  const signs = [...new Set([...(brand ? text.split(brand).join("") : text)].filter((c) => limits.notInTitle.includes(c)))];
  if (signs.length > 0) problems.push(lw("Not allowed in the title: {signs}", { signs: signs.join(" ") }));
  if (limits.marketplace === "AMAZON") {
    const count = new Map<string, number>();
    (text.toLowerCase().match(/[\p{L}\p{M}]{4,}/gu) ?? []).forEach((w) => count.set(w, (count.get(w) ?? 0) + 1));
    const often = [...count].filter(([, n]) => n > 2).map(([w]) => w);
    if (often.length > 0) problems.push(lw("More than twice in the title: {words}", { words: often.join(", ") }));
  }
  return problems;
};

export const bulletProblems = (text: string, limits: Limits): string[] => bulletLines(text).flatMap((l, i) =>
  letters(l) > limits.bullet ? [lw("Line {line} has {n} letters; at most {most}.", { line: i + 1, n: letters(l), most: limits.bullet })] : []);