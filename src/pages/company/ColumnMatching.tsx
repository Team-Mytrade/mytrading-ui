import { useMemo, useState } from "react";
import { FileTable, How, listWords, matchByName, sendable, shapes, unknownWords, withOurColumns } from "../../dataImport/fileColumns";
import type { ImportType } from "../../dataImport/importApi";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, TOOL_BUTTON } from "../Payroll/hrmsUi";
import ColumnHelp, { ColumnAnswer } from "./ColumnHelp";
import { cw } from "./columnWords";
import { BAD_TEXT, CELL, NOTE, TABLE_BOX, TBODY, TD, TH, THEAD, TOOL_SELECT, WARN_TEXT } from "./importUi";

const HOW: Record<How, string> = {
  EXACT: "Same name", SYNONYM: "Known name", FUZZY: "Similar spelling: check it", AI: "AI", AI_CHECK: "AI, not sure: check it",
  PERSON: "Your choice", NONE: "Not matched",
};
const MOST_SHOWN = 20;

interface Props {
  type: ImportType;
  table: FileTable;
  busy: boolean;
  onCancel: () => void;
  /** The file with MyTrade's headers, for the usual check. */
  onCheck: (file: File) => void;
}

/** Match the columns, for business records: another system's file goes to the check with MyTrade's headers and words. */
export default function ColumnMatching({ type, table, busy, onCancel, onCheck }: Props) {
  const [matched, setMatched] = useState(() => matchByName(table.columns.map((c) => c.header), type.columns));
  // By the file's column: a word in it and the allowed value it means
  const [meanings, setMeanings] = useState<Record<string, string>[]>(() => table.columns.map(() => ({})));
  const [byAi, setByAi] = useState<string[]>([]);

  const used = matched.flatMap((m) => (m.column === null ? [] : [m.column]));
  const missing = type.columns.filter((c, i) => c.required && !used.includes(i)).map((c) => c.header);
  const twice = [...new Set(used.filter((c, i) => used.indexOf(c) !== i))].map((c) => type.columns[c].header);
  const unknown = useMemo(() => table.columns.map((c, i) => {
    const column = matched[i].column;
    return column === null ? [] : unknownWords(c.values, type.columns[column].choices);
  }), [matched, table, type]);

  // What is left for AI: columns without a match, and matched ones with words nobody has explained
  const freeList = type.columns.some((c, i) => c.choices.length > 0 && !used.includes(i));
  const open = table.columns.flatMap((c, i) => {
    const words = matched[i].column === null ? (freeList ? listWords(c.values) : [])
      : sendable(unknown[i].map((u) => u.word).filter((w) => !meanings[i][w]));
    return matched[i].column === null || words.length > 0
      ? [{ at: i, asked: { header: c.header, shapes: shapes(c.values), words, column: matched[i].column } }] : [];
  }).slice(0, 100);

  const place = (i: number, column: number | null) => {
    setMatched((all) => all.map((m, k) => (k === i ? { column, how: column === null ? "NONE" : "PERSON" } : m)));
    // The words belonged to the column it was
    setMeanings((all) => all.map((m, k) => (k === i ? {} : m)));
  };

  const take = (answer: ColumnAnswer) => {
    // What the person chose while AI was thinking stays
    setMatched((all) => {
      const next = [...all];
      answer.matches.forEach(({ file, column, sure }) => {
        const at = open[file]?.at;
        if (at !== undefined && next[at].column === null && !next.some((m) => m.column === column)) next[at] = { column, how: sure ? "AI" : "AI_CHECK" };
      });
      return next;
    });
    setMeanings((all) => {
      const next = all.map((m) => ({ ...m }));
      answer.meanings.forEach(({ file, from, to }) => { if (open[file]) next[open[file].at][from] ||= to; });
      return next;
    });
    setByAi((all) => [...all, ...answer.meanings.flatMap(({ file, from }) => (open[file] ? [`${open[file].at}|${from}`] : []))]);
    return answer.matches.length + answer.meanings.length;
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={CARD_TITLE}>{cw("Match the columns")}: {t(type.title)} · <bdi>{table.name}</bdi></h2>
          <p className={`mt-1 ${NOTE}`}>{cw("The file's own headers, matched to MyTrade's columns. Check the suggestions, choose a column for the rest or ignore them.")}</p>
        </div>
        <button type="button" className={TOOL_BUTTON} disabled={busy} onClick={onCancel}>{cw("Cancel")}</button>
      </div>
      <ColumnHelp title={type.title} disabled={busy} file={open.map((o) => o.asked)} onAnswer={take}
        columns={type.columns.map((c, i) => ({ header: c.header, required: c.required, note: c.note, choices: c.choices, taken: used.includes(i) }))}
        note={cw("One AI use. The headers go to the AI, with what the values look like (letters and digits masked) and short words that repeat, such as units; not the rows.")} />
      <div className={`${TABLE_BOX} max-h-[420px]`}>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className={`sticky top-0 ${THEAD}`}>
            <tr>
              <th className={TH}>{cw("In your file")}</th>
              <th className={TH}>{t("Example")}</th>
              <th className={TH}>{cw("MyTrade column")}</th>
              <th className={TH}>{cw("Found by")}</th>
            </tr>
          </thead>
          <tbody className={TBODY}>
            {table.columns.map((c, i) => {
              const look = matched[i].how === "FUZZY" || matched[i].how === "AI_CHECK";
              return (
                <tr key={c.at} className={look ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}>
                  <td className={`${TD} font-medium`}><bdi>{c.header}</bdi></td>
                  <td className={`${TD} max-w-[16rem] truncate text-xs`}><bdi>{c.values[0] ?? ""}</bdi></td>
                  <td className="px-3 py-1">
                    <select aria-label={cw("Column for {header}", { header: c.header })} className={TOOL_SELECT} disabled={busy} value={matched[i].column ?? ""}
                      onChange={(e) => place(i, e.target.value === "" ? null : Number(e.target.value))}>
                      <option value="">{cw("Ignore this column")}</option>
                      {type.columns.map((x, k) => <option key={x.header} value={k}>{x.header}{x.required ? " *" : ""}</option>)}
                    </select>
                  </td>
                  <td className={`${CELL} text-xs ${look ? WARN_TEXT : "text-slate-500 dark:text-gray-400"}`}>{cw(HOW[matched[i].how])}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {unknown.some((list) => list.length > 0) && (
        <div className="space-y-2">
          <h3 className={CARD_TITLE}>{cw("Values that aren't in MyTrade's list")}</h3>
          <p className={NOTE}>{cw("Choose what each one means. Those left as they are will be listed as problems.")}</p>
          {table.columns.map((c, i) => unknown[i].length > 0 && (
            <div key={c.at}>
              <p className="text-sm font-medium text-slate-700 dark:text-gray-200"><bdi>{c.header}</bdi></p>
              <ul className="mt-1 flex flex-wrap gap-x-6 gap-y-2">
                {unknown[i].slice(0, MOST_SHOWN).map(({ word, rows }) => (
                  <li key={word} className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                    <span><bdi>{word}</bdi> <span className={NOTE}>({rows === 1 ? cw("1 row") : cw("{n} rows", { n: formatNumber(rows, 0) })})</span></span>
                    <select aria-label={cw("Meaning of {word}", { word })} className={TOOL_SELECT} disabled={busy} value={meanings[i][word] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setMeanings((all) => all.map((m, k) => (k === i ? { ...m, [word]: value } : m)));
                        setByAi((all) => all.filter((w) => w !== `${i}|${word}`));
                      }}>
                      <option value="">{cw("Leave as it is")}</option>
                      {type.columns[matched[i].column as number].choices.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    {meanings[i][word] && byAi.includes(`${i}|${word}`) && <span className={`text-xs ${WARN_TEXT}`}>{cw("Suggested by AI")}</span>}
                  </li>
                ))}
              </ul>
              {unknown[i].length > MOST_SHOWN && (
                <p className={`mt-1 ${NOTE}`}>{cw("And {n} more in this column; correct those in the file.", { n: formatNumber(unknown[i].length - MOST_SHOWN, 0) })}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {missing.length > 0 && <p className={`text-sm ${WARN_TEXT}`}>{cw("Still needed: {columns}", { columns: missing.join(", ") })}</p>}
      {twice.length > 0 && <p className={`text-sm ${BAD_TEXT}`}>{cw("A column is chosen twice: {columns}", { columns: twice.join(", ") })}</p>}
      <div className="flex justify-end">
        <button type="button" className={PRIMARY_BUTTON} disabled={busy || missing.length > 0 || twice.length > 0}
          onClick={() => onCheck(withOurColumns(table, type.columns, matched.map((m) => m.column), meanings))}>
          {cw("Check with these columns")}
        </button>
      </div>
    </div>
  );
}
