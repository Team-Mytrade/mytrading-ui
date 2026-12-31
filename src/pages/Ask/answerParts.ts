/**
 * An Ask MyTrade answer in its standard parts. The AI marks each line (AskService.SYSTEM in invoice-service): no mark = the
 * answer itself, "= Name: figure", "| a | b |" a row of the details table (the first names the columns), "- " another detail, "> " the next step, "! " what limits the answer. An answer without
 * the marks (an older server) still reads: its first lines are the answer, bullets are details, the rest stays as text.
 */
export interface Source { tool: string; title: string; link: string; refused: boolean; note: string | null }
export interface SavedAnswer { answer: string; sources: Source[] }
export interface AnsweredTurn { id: number; at: string; question: string; answer: SavedAnswer }

export interface Named { name: string | null; text: string }
export interface Table { head: string[]; rows: string[][] }
export interface AnswerParts { summary: string; figures: { name: string; value: string }[]; tables: Table[]; points: Named[]; more: string[]; next: string[]; notes: string[] }

const NAMED = /^(.{1,70}?)\s*[:：]\s+(.+)$/;
const named = (text: string): Named => {
  const m = NAMED.exec(text);
  return m ? { name: m[1], text: m[2] } : { name: null, text };
};

export const answerParts = (answer: string): AnswerParts => {
  const parts: AnswerParts = { summary: "", figures: [], tables: [], points: [], more: [], next: [], notes: [] };
  // Puts a line that goes on from the one above back onto it
  let goOn: ((text: string) => void) | null = null;
  let marked = false;
  let table: Table | null = null;
  for (const raw of answer.split(/\r?\n/)) {
    const line = raw.replace(/\*\*|__|`/g, "").trim();
    if (/^\|.*\|/.test(line)) {
      marked = true;
      goOn = null;
      const cells = line.replace(/^\|\s*|\s*\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-*:?$/.test(c))) continue; // a line of dashes under the names
      if (!table) parts.tables.push((table = { head: cells, rows: [] }));
      else table.rows.push(table.head.map((_, i) => cells[i] ?? ""));
      continue;
    }
    table = null;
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
  // Only the names and nothing under them says nothing
  parts.tables = parts.tables.filter((x) => x.rows.length > 0);
  return parts;
};

const FIGURE = /^[-+−]?(?:[A-Z]{3}\s?)?[-+−]?[\d,]+(?:\.\d+)?\s?%?$/;
/** The columns that hold figures only: they stand at the end, so their digits line up. */
export const figureColumns = ({ head, rows }: Table): boolean[] => head.map((_, i) => {
  const filled = rows.map((r) => r[i]).filter((c) => c && !/^[-–—]$/.test(c));
  return i > 0 && filled.length > 0 && filled.every((c) => FIGURE.test(c));
});
export const isTotal = (row: string[]): boolean => /^(?:grand )?total\b|^الإجمالي|^المجموع/i.test(row[0] ?? "");
/** "38 days late": the days, for its colour; null for anything else. */
export const daysLate = (cell: string): number | null => {
  const m = /^(\d+)\s*(?:days?\s+(?:late|overdue)|(?:يوم\S*|أيام)\s+(?:تأخير|متأخر\S*))$/i.exec(cell) ?? /^(?:متأخر\S*|تأخير)\s+(\d+)\s*(?:يوم\S*|أيام)$/.exec(cell);
  return m ? Number(m[1]) : null;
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
    ...section("Details", [...p.tables.flatMap((x) => [x.head, ...x.rows].map((r) => r.join("\t"))),
      ...p.points.map((d) => `• ${d.name ? `${d.name}: ` : ""}${d.text}`)]),
    ...p.more,
    ...section("Next step", p.next),
    ...section("Good to know", p.notes),
    ...section("Reports used", [...new Set(usedReports(sources).map((s) => `• ${say(s.title)}`))]),
  ].join("\n\n");
};
