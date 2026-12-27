import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { usePermissions } from "../access/usePermissions";
import { formatNumber } from "../company/format";
import { masterLink } from "./masterLinks";
import { st } from "./smartCheckWords";

/**
 * Customers, Vendors → tax numbers that need a look: one line, and on Show each record with why. Fixed rules only; whether
 * a number is registered is looked up at the tax authority, by hand. Shows nothing while the check is off, or without any.
 */

type Kind = "customers" | "vendors";
type Problem = "FORMAT" | "MISTYPED" | "SAME" | "PAN" | "STATE";
interface Side { id: number; code: string | null; name: string | null }
interface Row {
  record: Side; taxNumber: string; country: string | null; problems: Problem[]; sameAs: Side[]; pan: string | null;
  numberState: string | null; addressState: string | null;
}
interface View { on: boolean; checked: number; total: number; rows: Row[] }

const FIRST = 5;
const LINK = "text-xs text-cyan-700 underline dark:text-cyan-400";

/** Where anyone can look a number up, by country. */
const LOOKUPS: Record<string, { name: string; url: string }> = {
  IN: { name: "GST portal (India)", url: "https://www.gst.gov.in/" },
  AE: { name: "Federal Tax Authority (UAE)", url: "https://tax.gov.ae/" },
  SA: { name: "ZATCA lookup (Saudi Arabia)", url: "https://zatca.gov.sa/en/eServices/Pages/TaxpayerLookup.aspx" },
};

// Editing a record leaves the list; coming back, it is as it was left
const left: Partial<Record<Kind, boolean>> = {};

export default function TaxNumbers({ kind }: { kind: Kind }) {
  const { canUpdate } = usePermissions();
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(left[kind] ?? false);
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState(0);

  useEffect(() => { left[kind] = open; }, [kind, open]);

  useEffect(() => {
    let current = true;
    axios.get<View>(`/v1/api/common/${kind}/tax-numbers`).then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [kind, asked]);

  if (!view?.on || view.total === 0) return null;

  const link = (s: Side): ReactNode => (
    <Link to={masterLink(kind, s.id, s.name ?? s.code ?? "", canUpdate)} className="break-words text-cyan-700 hover:underline dark:text-cyan-400">
      {s.code && <><bdi dir="ltr" className="font-semibold">{s.code}</bdi> · </>}{s.name}
    </Link>
  );
  const why = (problem: Problem, r: Row): ReactNode => {
    switch (problem) {
      case "FORMAT": return st("Not in its country's format");
      case "MISTYPED": return st("Mistyped: no such GSTIN can exist");
      case "SAME": return <>{st("Also the number of")} {r.sameAs.map((s, i) => <span key={s.id}>{i > 0 && ", "}{link(s)}</span>)}</>;
      case "PAN": return st("The PAN on file is {pan}, not the one in the GSTIN", { pan: r.pan ?? "" });
      case "STATE": return st("The GSTIN is of {has}, the address in {expected}", { has: r.numberState ?? "", expected: r.addressState ?? "" });
      default: return null;
    }
  };
  const shown = all ? view.rows : view.rows.slice(0, FIRST);
  const lookups = Object.keys(LOOKUPS).filter((c) => view.rows.some((r) => r.country === c)).map((c) => LOOKUPS[c]);

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="tax-numbers" aria-label={st("Tax number check")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Tax numbers to look at: {n}", { n: formatNumber(view.total, 0) })}</h2>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show tax numbers")}
        </button>
      </div>
      {open && (
        <div className="mt-2">
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {lookups.length > 0 && <>
              {st("These follow fixed rules. Whether a number is really registered, only the tax authority can say:")}{" "}
              {lookups.map((l) => <span key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer" className={LINK}>{st(l.name)}</a>{" · "}</span>)}
            </>}
            <button type="button" className={LINK} onClick={() => setAsked(asked + 1)}>{st("Check again")}</button>
          </p>
          <ul>
            {shown.map((r) => (
              <li key={r.record.id} className="mt-2 border-t border-slate-100 pt-2 dark:border-gray-800">
                <p className="flex flex-wrap gap-x-3 text-sm text-slate-700 dark:text-gray-200">
                  {link(r.record)} <bdi dir="ltr" className="font-mono text-xs leading-5">{r.taxNumber}</bdi>
                </p>
                <ul className="text-xs text-slate-500 dark:text-gray-400">{r.problems.map((p) => <li key={p}>{why(p, r)}</li>)}</ul>
              </li>
            ))}
          </ul>
          {view.rows.length > FIRST && (
            <button type="button" className={`mt-2 ${LINK}`} onClick={() => setAll(!all)}>{all ? st("Show fewer") : st("Show {n}", { n: view.rows.length })}</button>
          )}
          {all && view.total > view.rows.length && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{st("The first {count} are listed.", { count: view.rows.length })}</p>}
        </div>
      )}
    </section>
  );
}
