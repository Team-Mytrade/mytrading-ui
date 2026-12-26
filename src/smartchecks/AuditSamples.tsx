import { useState } from "react";
import axios from "axios";
import { ToasterService } from "../Services/ToasterService";
import { formatDate, formatNumber } from "../company/format";
import { periodOf } from "../company/periods";
import { CARD, CARD_TITLE, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ExportButtons, type ReportColumn } from "../pages/reports/center/reportKit";
import { apiError } from "../utils/apiError";
import { NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Audit pack: documents of the chosen period to check first, with the reasons. Shows nothing while the check is off. */

interface Item {
  kind: "BILL" | "PAYMENT" | "JOURNAL"; id: number; number: string | null; date: string; party: string | null; enteredBy: string | null; amount: number; currency: string | null; reasons: string[]; random: boolean;
}
interface View { on: boolean; from: string; to: string; of: { kind: Item["kind"]; documents: number; picked: number }[]; items: Item[] }

const KINDS: Record<Item["kind"], string> = { BILL: "Vendor bill", PAYMENT: "Vendor payment", JOURNAL: "Manual journal" };
const REASONS: Record<string, string> = {
  PAID_TWICE: "may have been paid twice",
  CASH_JOURNAL: "cash or bank journal by somebody who doesn't usually post them",
  NEW_VENDOR: "new vendor",
  SAME_PERSON: "bill entered and paid by the same person",
  BACKDATED: "entered more than a week after its date",
  LARGE: "among the 5 largest",
  PERIOD_END: "in the last 3 days of a month",
  ROUND_AMOUNT: "round amount",
};
const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const TD = "px-2 py-1.5 align-top text-xs text-slate-700 dark:text-gray-200";
const why = (i: Item) => [...i.reasons.map((r) => st(REASONS[r] ?? r)), i.random && st("picked at random")].filter(Boolean).join(" · ");

export default function AuditSamples({ from, to }: { from: string; to: string }) {
  const on = useCheck<{ on: boolean }>("/v1/api/invoice/audit-pack/samples/on");
  const [size, setSize] = useState(25);
  const [view, setView] = useState<View | null>(null);
  const [busy, setBusy] = useState(false);
  if (!on?.on) return null;

  const pick = async () => {
    setBusy(true);
    try {
      setView((await axios.get<View>("/v1/api/invoice/audit-pack/samples", { params: { from, to, size } })).data);
    } catch (e) {
      setView(null);
      ToasterService.error(apiError(e, st("The samples could not be picked")));
    } finally {
      setBusy(false);
    }
  };
  const columns: ReportColumn<Item>[] = [
    { label: st("Document"), value: (i) => st(KINDS[i.kind]) },
    { label: st("Number"), value: (i) => i.number ?? `#${i.id}` },
    { label: st("Date"), value: (i) => i.date },
    { label: st("Vendor or description"), value: (i) => i.party ?? "" },
    { label: st("Entered by"), value: (i) => i.enteredBy ?? "" },
    { label: st("Amount"), value: (i) => i.amount, format: "number" },
    { label: st("Currency"), value: (i) => i.currency ?? "" },
    { label: st("Why"), value: why },
  ];
  return (
    <section className={`${CARD} space-y-3 p-4`} data-smart-check="audit-samples">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className={CARD_TITLE}>{st("Samples to check first")}</h3>
          <p className={NOTE}>{st("Bills, vendor payments and manual journals of the period above, the riskiest first and some at random.")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label={st("How many")} value={size} onChange={(e) => setSize(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white ps-3 pe-8 py-2 text-sm text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-white">
            {[10, 25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button type="button" className={SECONDARY_BUTTON} disabled={busy || !from || !to} onClick={() => void pick()}>{busy ? st("Picking…") : st("Pick samples")}</button>
        </div>
      </div>
      {view && view.items.length === 0 && <p className={NOTE}>{st("No bills, vendor payments or manual journals in this period.")}</p>}
      {view && view.items.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={NOTE}>{formatDate(view.from)} – {formatDate(view.to)} · {view.of.filter((o) => o.documents > 0).map((o) => st("{kind}: {n} of {all}", { kind: st(KINDS[o.kind]), n: o.picked, all: o.documents })).join(" · ")}</p>
            <div className="flex flex-wrap gap-2">
              <ExportButtons modules={["INVOICE"]} report={{ title: st("Samples to check first"), period: periodOf(view.from, view.to, "custom"), columns, rows: view.items }} />
            </div>
          </div>
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full min-w-[44rem]">
              <thead><tr className="border-b border-slate-200 dark:border-gray-700">{["Document", "Date", "Vendor or description", "Amount", "Why"].map((h) => <th key={h} className={TH}>{st(h)}</th>)}</tr></thead>
              <tbody>
                {view.items.map((i) => (
                  <tr key={`${i.kind}${i.id}`} className="border-b border-slate-100 dark:border-gray-800">
                    <td className={TD}>{st(KINDS[i.kind])}<br /><bdi dir="ltr" className="font-semibold">{i.number ?? `#${i.id}`}</bdi></td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(i.date)}</td>
                    <td className={TD}><bdi>{i.party ?? "—"}</bdi>{i.enteredBy ? <span className="block text-slate-500"><bdi>{i.enteredBy}</bdi></span> : null}</td>
                    <td className={`${TD} whitespace-nowrap`}><bdi dir="ltr">{formatNumber(i.amount, 2)} {i.currency ?? ""}</bdi></td>
                    <td className={TD}>{why(i)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className={NOTE}>{st("A reason is a hint, not a finding. At least a fifth is random, and the same period and number give the same list. Your auditor decides what to take.")}</p>
    </section>
  );
}
