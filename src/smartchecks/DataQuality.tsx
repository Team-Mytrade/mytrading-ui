import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { formatNumber } from "../company/format";
import { MasterKind as Kind, masterLink } from "./masterLinks";
import { usePermissions } from "../access/usePermissions";
import { st } from "./smartCheckWords";

/**
 * Products, Customers, Vendors → how complete the records are: one line, and on Show what is missing and the records to
 * fix, the least complete first. Shows nothing while the check is off, or when it can't be read or seen.
 */

interface Scored { id: number; code: string | null; name: string | null; score: number; missing: string[] }
interface View {
  on: boolean; countryRead: boolean; score: number | null; records: number; complete: number;
  fixes: { code: string; count: number }[]; worst: Scored[];
}

const FIRST = 10;

const problemText = (code: string): string | null => {
  switch (code) {
    case "TAX_CODE": return st("No tax code");
    case "UNIT": return st("No unit");
    case "PRICE": return st("No selling price");
    case "COST": return st("No standard cost");
    case "HS_CODE": return st("No HS code");
    case "HS_CODE_WRONG": return st("HS code isn't 4 to 12 digits");
    case "CATEGORY": return st("No category");
    case "TAX_NUMBER": return st("No tax number");
    case "TAX_NUMBER_WRONG": return st("Tax number looks wrong");
    case "ADDRESS": return st("No address");
    case "ADDRESS_INCOMPLETE": return st("Address without street, city or country");
    case "CONTACT": return st("No phone or email");
    case "PAYMENT_TERMS": return st("No payment terms");
    case "BANK_ACCOUNT": return st("No bank account");
    default: return null;
  }
};

// Editing a record leaves the list; coming back, it is as it was left
const left: Partial<Record<Kind, { open: boolean; missing: string | null }>> = {};

export default function DataQuality({ kind }: { kind: Kind }) {
  const { canUpdate } = usePermissions();
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(left[kind]?.open ?? false);
  const [missing, setMissing] = useState<string | null>(left[kind]?.missing ?? null);
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState(0);

  useEffect(() => { left[kind] = { open, missing }; }, [kind, open, missing]);

  useEffect(() => {
    let current = true;
    axios.get<View>(`/v1/api/common/${kind}/data-quality`, { params: missing ? { missing } : {} })
      .then((r) => {
        if (!current) return;
        setView(r.data);
        // The last one with this was fixed: back to all of them
        if (missing && !r.data.fixes?.some((f) => f.code === missing)) setMissing(null);
      }).catch(() => undefined);
    return () => { current = false; };
  }, [kind, missing, asked]);

  if (!view?.on || view.score === null) return null;
  const toFix = view.records - view.complete;
  const shown = all ? view.worst : view.worst.slice(0, FIRST);
  const bar = view.score >= 90 ? "bg-emerald-500" : view.score >= 60 ? "bg-amber-500" : "bg-red-500";
  const chip = (on: boolean) => `rounded-full border px-2.5 py-1 text-xs ${on
    ? "border-cyan-600 bg-cyan-600 text-white"
    : "border-slate-200 text-slate-600 hover:border-cyan-500 dark:border-gray-700 dark:text-gray-300"}`;

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="data-quality" aria-label={st("Data quality")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Data quality: {score}%", { score: view.score })}</h2>
        <div className="h-2 w-32 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800" aria-hidden="true">
          <div className={`h-full ${bar}`} style={{ width: `${view.score}%` }} />
        </div>
        <span className="text-xs text-slate-500 dark:text-gray-400">
          {toFix === 0 ? st("Nothing is missing.") : st("Complete: {complete} of {records}", { complete: formatNumber(view.complete, 0), records: formatNumber(view.records, 0) })}
        </span>
        {toFix > 0 && (
          <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? st("Hide") : st("Show what to fix")}
          </button>
        )}
      </div>
      {open && toFix > 0 && (
        <div className="mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={chip(!missing)} aria-pressed={!missing} onClick={() => setMissing(null)}>{st("All")} · {formatNumber(toFix, 0)}</button>
            {view.fixes.map((f) => problemText(f.code) && (
              <button key={f.code} type="button" className={chip(missing === f.code)} aria-pressed={missing === f.code} onClick={() => setMissing(missing === f.code ? null : f.code)}>
                {problemText(f.code)} · {formatNumber(f.count, 0)}
              </button>
            ))}
            <button type="button" className="text-xs text-cyan-700 underline dark:text-cyan-400" onClick={() => setAsked(asked + 1)}>{st("Check again")}</button>
          </div>
          <ul className="mt-2 grid gap-x-6 md:grid-cols-2">
            {shown.map((r) => (
              <li key={r.id} className="flex items-start gap-3 border-t border-slate-100 py-2 dark:border-gray-800">
                <span className="w-10 shrink-0 text-end text-sm font-semibold tabular-nums text-slate-600 dark:text-gray-300">{r.score}%</span>
                <div className="min-w-0">
                  <Link to={masterLink(kind, r.id, r.name ?? r.code ?? "", canUpdate)} className="break-words text-sm text-cyan-700 hover:underline dark:text-cyan-400">
                    {r.code && <><bdi dir="ltr" className="font-semibold">{r.code}</bdi> · </>}{r.name}
                  </Link>
                  <p className="text-xs text-slate-500 dark:text-gray-400">{r.missing.map(problemText).filter(Boolean).join(" · ")}</p>
                </div>
              </li>
            ))}
          </ul>
          {view.worst.length > FIRST && (
            <button type="button" className="mt-1 text-xs text-cyan-700 underline dark:text-cyan-400" onClick={() => setAll(!all)}>
              {all ? st("Show fewer") : st("Show {n}", { n: view.worst.length })}
            </button>
          )}
          {!view.countryRead && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{st("The company's country isn't known, so tax details aren't checked.")}</p>}
        </div>
      )}
    </section>
  );
}
