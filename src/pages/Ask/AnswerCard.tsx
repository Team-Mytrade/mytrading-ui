import { useContext, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Check, Copy, FileText, Info, Lightbulb, Lock, Sparkles, Volume2, VolumeX } from "lucide-react";
import { canAccessPath } from "../../access/access";
import { formatDateTime } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import { t } from "../../i18n/i18n";
import { vt } from "../../voice/dictation";
import { canReadAloud } from "../../voice/readAloud";
import { textLanguage } from "../../voice/speechText";
import { CARD } from "../Payroll/hrmsUi";
import { answerParts, answerText, daysLate, figureColumns, isTotal, type AnsweredTurn, type Table } from "./answerParts";

const LABEL = "text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const ICON_BUTTON = "flex-none rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-gray-400 dark:hover:bg-gray-800";

const Cell = ({ text }: { text: string }) => {
  const late = daysLate(text);
  if (late == null) return <bdi>{text || "—"}</bdi>;
  return (
    <span className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${late > 30
      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"}`}>{text}</span>
  );
};

const DetailTable = ({ table }: { table: Table }) => {
  const figures = figureColumns(table);
  const side = (i: number) => (figures[i] ? "text-end tabular-nums" : "text-start");
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200 dark:border-gray-800">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-slate-50 dark:bg-white/5">
            {table.head.map((name, i) => <th key={i} scope="col" className={`px-3 py-2 text-xs font-semibold text-slate-600 dark:text-gray-300 ${side(i)}`}><bdi>{name}</bdi></th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, r) => {
            const total = isTotal(row);
            return (
              <tr key={r} className={`border-t border-slate-100 dark:border-gray-800 ${total ? "bg-slate-50 font-semibold text-slate-900 dark:bg-white/5 dark:text-white" : ""}`}>
                {row.map((cell, i) => (
                  <td key={i} className={`px-3 py-2 align-top ${side(i)} ${i === 0 && !total ? "font-medium text-slate-900 dark:text-white" : ""}`}>
                    {total && !cell ? null : <Cell text={cell} />}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

/** Every answer in the same order: the answer, key figures, details (a table where things are compared), next step, good to know, the reports it used. */
export default function AnswerCard({ turn, reading, onRead }: { turn: AnsweredTurn; reading: boolean; onRead: () => void }) {
  const { access } = useContext(AuthContext);
  const [copied, setCopied] = useState(false);
  const { answer, sources } = turn.answer;
  const p = answerParts(answer);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answerText(turn.answer, t));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Not allowed by the browser: the text can still be selected
    }
  };

  return (
    <article className={`${CARD} overflow-hidden`}>
      <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-2 dark:border-gray-800">
        <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-950/50 dark:text-cyan-300"><Sparkles className="h-4 w-4" aria-hidden="true" /></span>
        <span className="text-sm font-semibold text-slate-800 dark:text-gray-100">MyTrade</span>
        <time dateTime={turn.at} className="flex-1 truncate text-xs text-slate-500 dark:text-gray-400">{formatDateTime(turn.at)}</time>
        {!!navigator.clipboard && (
          <button type="button" className={ICON_BUTTON} aria-label={t(copied ? "Copied" : "Copy")} title={t(copied ? "Copied" : "Copy")} onClick={() => void copy()}>
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
          </button>
        )}
        {canReadAloud() && (
          <button type="button" className={ICON_BUTTON} aria-label={vt(reading ? "Stop reading" : "Read aloud")} title={vt(reading ? "Stop reading" : "Read aloud")} onClick={onRead}>
            {reading ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}
      </header>

      <div dir={textLanguage(answer) === "ar" ? "rtl" : "ltr"} className="space-y-4 p-4 text-sm leading-6 text-slate-700 dark:text-gray-200">
        {p.summary && <p className="whitespace-pre-wrap text-[15px] font-medium text-slate-900 dark:text-white">{p.summary}</p>}

        {p.figures.length > 0 && (
          <section>
            <h3 className={LABEL}>{t("Key figures")}</h3>
            <dl className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
              {p.figures.map((f, i) => (
                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-gray-800 dark:bg-white/5">
                  <dt className="text-xs text-slate-500 dark:text-gray-400"><bdi>{f.name}</bdi></dt>
                  <dd className="break-words text-base font-semibold text-slate-900 dark:text-white"><bdi>{f.value}</bdi></dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {(p.tables.length > 0 || p.points.length > 0 || p.more.length > 0) && (
          <section>
            {(p.tables.length > 0 || p.points.length > 0) && <h3 className={LABEL}>{t("Details")}</h3>}
            {p.tables.map((table, i) => <DetailTable key={i} table={table} />)}
            {p.points.length > 0 && <ul className={`${p.tables.length ? "mt-3" : "mt-1.5"} space-y-1.5`}>
              {p.points.map((d, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="mt-2.5 h-1.5 w-1.5 flex-none rounded-full bg-cyan-500" aria-hidden="true" />
                  <span className="min-w-0">{d.name && <strong className="font-semibold text-slate-900 dark:text-white">{d.name}: </strong>}{d.text}</span>
                </li>
              ))}
            </ul>}
            {p.more.map((line, i) => <p key={i} className="mt-2">{line}</p>)}
          </section>
        )}

        {p.next.length > 0 && (
          <section className="flex gap-2.5 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2.5 dark:border-cyan-900 dark:bg-cyan-950/30">
            <Lightbulb className="mt-1 h-4 w-4 flex-none text-cyan-700 dark:text-cyan-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h3 className={LABEL}>{t("Next step")}</h3>
              {p.next.map((line, i) => <p key={i}>{line}</p>)}
            </div>
          </section>
        )}

        {p.notes.length > 0 && (
          <section className="flex gap-2.5 text-[13px] text-slate-600 dark:text-gray-300">
            <Info className="mt-1 h-4 w-4 flex-none text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h3 className={LABEL}>{t("Good to know")}</h3>
              {p.notes.map((line, i) => <p key={i}>{line}</p>)}
            </div>
          </section>
        )}
      </div>

      {sources.length > 0 && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-gray-800 dark:bg-white/[0.03]">
          <span className={LABEL}>{t("Reports used")}</span>
          {sources.map((s) => s.refused ? (
            <span key={`${s.tool} ${s.link}`} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-500 dark:bg-gray-800 dark:text-gray-400" title={t("You don't have access to this report")}>
              <Lock className="h-3 w-3" /> {t(s.title)}
            </span>
          ) : !canAccessPath(access, s.link.split("?")[0]) ? (
            // They may have its figures but not its page (the departments, for who only views HR)
            <span key={`${s.tool} ${s.link}`} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 dark:border-gray-700 dark:bg-white/5 dark:text-gray-300">
              <FileText className="h-3 w-3" aria-hidden="true" /> {t(s.title)}
            </span>
          ) : (
            <Link key={`${s.tool} ${s.link}`} to={s.link} className="inline-flex items-center gap-1 rounded-full border border-cyan-200 bg-white px-2.5 py-1 text-xs font-medium text-cyan-800 hover:bg-cyan-50 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200">
              <FileText className="h-3 w-3" aria-hidden="true" /> {t(s.title)} <ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" aria-hidden="true" />
            </Link>
          ))}
        </footer>
      )}
    </article>
  );
}
