/**
 * An Ask MyTrade answer in its standard parts. The AI marks each line (AskService.SYSTEM in invoice-service): no mark = the
 * answer itself, "= Name: figure", "- " a detail, "> " the next step, "! " what limits the answer. An answer without
 * the marks (an older server) still reads: its first lines are the answer, bullets are details, the rest stays as text.
 */
export interface Source { tool: string; title: string; link: string; refused: boolean; note: string | null }
export interface SavedAnswer { answer: string; sources: Source[] }
export interface AnsweredTurn { id: number; at: string; question: string; answer: SavedAnswer }

export interface Named { name: string | null; text: string }
export interface AnswerParts { summary: string; figures: { name: string; value: string }[]; points: Named[]; more: string[]; next: string[]; notes: string[] }

const NAMED = /^(.{1,70}?)\s*[:：]\s+(.+)$/;
const named = (text: string): Named => {
  const m = NAMED.exec(text);
  return m ? { name: m[1], text: m[2] } : { name: null, text };
};

export const answerParts = (answer: string): AnswerParts => {
  const parts: AnswerParts = { summary: "", figures: [], points: [], more: [], next: [], notes: [] };
  // Puts a line that goes on from the one above back onto it
  let goOn: ((text: string) => void) | null = null;
  let marked = false;
  for (const raw of answer.split(/\r?\n/)) {
    const line = raw.replace(/\*\*|__|`/g, "").trim();
    if (!line) {
      goOn = null;
      continue;
    }
    const mark = /^([=>!]|[-*•]|\d{1,2}[.)])\s+(.+)$/.exec(line);
    if (!mark) {
      const text = line.replace(/^#{1,6}\s+/, "");
      if (!marked) parts.summary = parts.summary ? `${parts.summary}\n${text}` : text;
      else if (goOn) goOn(text);
      else {
        const at = parts.more.push(text) - 1;
        goOn = (more) => { parts.more[at] += ` ${more}`; };
      }
      continue;
    }
    marked = true;
    const [, sign, text] = mark;
    const figure = sign === "=" ? named(text) : null;
    if (figure?.name) {
      parts.figures.push({ name: figure.name, value: figure.text });
      goOn = null;
    } else if (sign === ">" || sign === "!") {
      const list = sign === ">" ? parts.next : parts.notes;
      const at = list.push(text) - 1;
      goOn = (more) => { list[at] += ` ${more}`; };
    } else {
      const point = named(text);
      parts.points.push(point);
      goOn = (more) => { point.text += ` ${more}`; };
    }
  }
  return parts;
};

/** The reports an answer used, each once (one looked at for two periods has two links). */
export const usedReports = (sources: Source[]): Source[] => sources.filter((s) => !s.refused);

/** The answer as plain text with the parts named, for copying. say: puts the names in the screen's language. */
export const answerText = ({ answer, sources }: SavedAnswer, say: (text: string) => string): string => {
  const p = answerParts(answer);
  const section = (name: string, lines: string[]) => (lines.length ? [`${say(name)}:\n${lines.join("\n")}`] : []);
  return [
    ...(p.summary ? [p.summary] : []),
    ...section("Key figures", p.figures.map((f) => `• ${f.name}: ${f.value}`)),
    ...section("Details", p.points.map((d) => `• ${d.name ? `${d.name}: ` : ""}${d.text}`)),
    ...p.more,
    ...section("Next step", p.next),
    ...section("Good to know", p.notes),
    ...section("Reports used", [...new Set(usedReports(sources).map((s) => `• ${say(s.title)}`))]),
  ].join("\n\n");
};
