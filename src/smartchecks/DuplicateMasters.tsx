import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { usePermissions } from "../access/usePermissions";
import { formatNumber } from "../company/format";
import { MasterKind, masterLink } from "./masterLinks";
import { st } from "./smartCheckWords";

/**
 * Products, Customers, Vendors → records that look entered twice: one line, and on Show each pair with why, which to keep
 * and what to copy to it. Nothing is merged here: people do that. Shows nothing while the check is off, or without any.
 */

interface Side { id: number; code: string | null; name: string | null }
interface Difference { field: string; keep: string | null; other: string }
interface Pair { keep: Side; other: Side; reasons: string[]; differences: Difference[] }
interface View { on: boolean; total: number; pairs: Pair[] }

const FIRST = 5;

const reasonText = (code: string): string | null => {
  switch (code) {
    case "TAX_NUMBER": return st("Same tax number");
    case "BARCODE": return st("Same barcode");
    case "NAME": return st("Same name");
    case "SIMILAR_NAME": return st("Nearly the same name");
    case "PHONE": return st("Same phone");
    case "EMAIL": return st("Same email");
    case "DIFFERENT_NUMBER": return st("But different tax numbers or barcodes");
    default: return null;
  }
};

const fieldText = (field: string): string | null => {
  switch (field) {
    case "TAX_NUMBER": return st("Tax number");
    case "PHONE": return st("Phone");
    case "EMAIL": return st("Email");
    case "ADDRESS": return st("Address");
    case "PAYMENT_TERMS": return st("Payment terms");
    case "SALES_PERSON": return st("Salesperson");
    case "BANK_ACCOUNT": return st("Bank account");
    case "BARCODE": return st("Barcode");
    case "UNIT": return st("Unit");
    case "BRAND": return st("Brand");
    case "MODEL": return st("Model");
    case "COST": return st("Standard cost");
    case "PRICE": return st("Selling price");
    case "TAX_CODE": return st("Tax code");
    case "HS_CODE": return st("HS code");
    default: return null;
  }
};

const LINK = "text-xs text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";

// Editing a record leaves the list; coming back, it is as it was left
const left: Partial<Record<MasterKind, boolean>> = {};

export default function DuplicateMasters({ kind }: { kind: MasterKind }) {
  const { canUpdate } = usePermissions();
  const [view, setView] = useState<View | null>(null);
  const [open, setOpen] = useState(left[kind] ?? false);
  const [all, setAll] = useState(false);
  const [asked, setAsked] = useState(0);
  // Pairs said not to be the same, still shown so it can be taken back
  const [apart, setApart] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { left[kind] = open; }, [kind, open]);

  useEffect(() => {
    let current = true;
    axios.get<View>(`/v1/api/common/${kind}/duplicates`)
      .then((r) => { if (current) { setView(r.data); setApart(new Set()); } }).catch(() => undefined);
    return () => { current = false; };
  }, [kind, asked]);

  if (!view?.on || view.total === 0) return null;

  const answer = async (key: string, p: Pair, same: boolean) => {
    setBusy(key);
    try {
      await axios.put(`/v1/api/common/${kind}/duplicates/${p.keep.id}/${p.other.id}`, null, { params: { same } });
      setApart((now) => { const next = new Set(now); if (same) next.delete(key); else next.add(key); return next; });
    } catch {
      // The page's own error message has said it; the pair stays as it was
    } finally {
      setBusy(null);
    }
  };
  const side = (label: string, s: Side): ReactNode => (
    <p className="text-sm text-slate-700 dark:text-gray-200">
      <span className="text-xs text-slate-500 dark:text-gray-400">{label}</span>{" "}
      <Link to={masterLink(kind, s.id, s.name ?? s.code ?? "", canUpdate)} className="break-words text-cyan-700 hover:underline dark:text-cyan-400">
        {s.code && <><bdi dir="ltr" className="font-semibold">{s.code}</bdi> · </>}{s.name}
      </Link>
    </p>
  );
  const list = (differences: Difference[], text: (d: Difference) => ReactNode) => differences.filter((d) => fieldText(d.field))
    .map((d) => <li key={d.field}>{fieldText(d.field)}: {text(d)}</li>);
  const shown = all ? view.pairs : view.pairs.slice(0, FIRST);

  return (
    <section className="mb-4 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="duplicates" aria-label={st("Possible duplicates")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Possible duplicates: {n}", { n: formatNumber(view.total - apart.size, 0) })}</h2>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show duplicates")}
        </button>
      </div>
      {open && (
        <div className="mt-2">
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {st("Nothing is merged for you: documents, balances and stock stay with the record they were made on. Copy what is missing to the one to keep, settle what is open on the other, then make the other inactive.")}{" "}
            <button type="button" className={LINK} onClick={() => setAsked(asked + 1)}>{st("Check again")}</button>
          </p>
          <ul>
            {shown.map((p) => {
              const key = `${p.keep.id}-${p.other.id}`;
              const copy = list(p.differences.filter((d) => d.keep === null), (d) => <bdi>{d.other}</bdi>);
              const compare = list(p.differences.filter((d) => d.keep !== null), (d) => <><bdi>{d.keep}</bdi> / <bdi>{d.other}</bdi></>);
              return (
                <li key={key} className="mt-2 border-t border-slate-100 pt-2 dark:border-gray-800">
                  {apart.has(key) ? (
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      <bdi>{p.keep.code ?? p.keep.name}</bdi>, <bdi>{p.other.code ?? p.other.name}</bdi>: {st("Not the same. It won't be shown again.")}{" "}
                      <button type="button" className={LINK} disabled={busy === key} onClick={() => void answer(key, p, true)}>{st("Undo")}</button>
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                        <div className="min-w-0">
                          {side(st("Keep"), p.keep)}
                          {side(st("Make inactive"), p.other)}
                        </div>
                        {canUpdate && <button type="button" className={LINK} disabled={busy === key} onClick={() => void answer(key, p, false)}>{st("Not the same")}</button>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{p.reasons.map(reasonText).filter(Boolean).join(" · ")}</p>
                      {(copy.length > 0 || compare.length > 0) && (
                        <div className="mt-1 grid gap-x-6 gap-y-1 text-xs text-slate-600 dark:text-gray-300 md:grid-cols-2">
                          {copy.length > 0 && <div><p className="font-semibold">{st("Copy to the one to keep")}</p><ul className="list-disc ps-4">{copy}</ul></div>}
                          {compare.length > 0 && <div><p className="font-semibold">{st("Differs: check which is right (keep / other)")}</p><ul className="list-disc ps-4">{compare}</ul></div>}
                        </div>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          {view.pairs.length > FIRST && (
            <button type="button" className={`mt-2 ${LINK}`} onClick={() => setAll(!all)}>{all ? st("Show fewer") : st("Show {n}", { n: view.pairs.length })}</button>
          )}
        </div>
      )}
    </section>
  );
}
