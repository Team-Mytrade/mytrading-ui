import { useEffect, useState } from "react";
import axios from "axios";
import { formatDate, formatMoney, formatNumber } from "../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ToasterService } from "../Services/ToasterService";
import { DisputeBox, useDisputeOn } from "./DisputeSummary";
import { t } from "../i18n/i18n";
import { st } from "./smartCheckWords";
import ShortPaymentReport from "./ShortPaymentReport";
import ShortPaymentNoteAi, { type NoteRead, useNoteAi } from "./ShortPaymentNoteAi";

/**
 * Collections → invoices paid a little short (ar.short-payment-reasons), with what the reason may be. A person confirms the
 * reason and may tell the invoice's sales person. Shows nothing while the check is off or when nothing is short.
 */

type Reason = "GOODS" | "PRICE" | "TAX" | "DISCOUNT" | "BANK_CHARGES" | "OTHER";
interface Clue { reason: Reason; kind: "NOTE" | "TAX_ALL" | "TAX_RATE" | "PERCENT" | "ITEMS" | "FEE"; number: number | null; text: string | null }
interface Given { reason: Reason; note: string | null; by: string | null; at: string; toldTo: string | null }
interface Row {
  invoiceId: number; invoiceNumber: string; customerId: number; customerName: string | null; currency: string; total: number; left: number;
  paidOn: string; receiptNumber: string; salesPerson: string | null; canTell: boolean; suggested: Reason | null; clues: Clue[]; given: Given | null;
  noteToRead?: boolean;
}
interface View { on: boolean; more: boolean; rows: Row[] }

const API = "/v1/api/invoice/collections/short-payments";
const FIRST = 10;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const REASONS: Record<Reason, string> = {
  GOODS: "Damaged, missing or returned goods", PRICE: "Price not as agreed", TAX: "Tax kept back or not agreed", DISCOUNT: "Discount taken",
  BANK_CHARGES: "Bank charges", OTHER: "Another reason",
};

const why = (c: Clue): string => {
  const n = c.number == null ? "" : formatNumber(c.number);
  switch (c.kind) {
    case "NOTE": return st("the payment's note says “{text}”", { text: c.text ?? "" });
    case "TAX_ALL": return st("the open amount is the invoice's whole tax");
    case "TAX_RATE": return st("the open amount is {n}%, as when tax is deducted at source", { n });
    case "PERCENT": return st("the open amount is {n}% of the invoice", { n });
    case "ITEMS": return st("the open amount is the price of {n} × {item}", { n, item: c.text ?? "" });
    case "FEE": return st("a small amount on a payment in another currency");
  }
};

export default function ShortPayments({ refresh, canGive }: { refresh: unknown; canGive: boolean }) {
  const [view, setView] = useState<View | null>(null);
  const [draft, setDraft] = useState<{ id: number; reason: Reason | ""; note: string } | null>(null);
  const disputes = useDisputeOn();
  const [summaryFor, setSummaryFor] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const noteAi = useNoteAi();

  useEffect(() => {
    let current = true;
    axios.get<View>(API).then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [refresh]);

  if (!view?.on) return null;
  const report = <ShortPaymentReport refresh={refresh} saved={saved} names={REASONS} />;
  if (view.rows.length === 0) return report;
  const rows = all ? view.rows : view.rows.slice(0, FIRST);

  const save = async (r: Row, tell: boolean) => {
    if (!draft) return;
    if (!draft.reason) { ToasterService.error(st("Choose a reason.")); return; }
    if (draft.reason === "OTHER" && !draft.note.trim()) { ToasterService.error(st("Write what the reason is.")); return; }
    setBusy(true);
    try {
      const { data: given } = await axios.post<Given>(`${API}/${r.invoiceId}/reason`, { reason: draft.reason, note: draft.note.trim() || null, tell });
      setView((v) => v && { ...v, rows: v.rows.map((x) => (x.invoiceId === r.invoiceId ? { ...x, given } : x)) });
      setDraft(null);
      setSaved((n) => n + 1);
      if (tell && !given.toldTo) ToasterService.error(st("Reason saved, but the sales person could not be told"), st("Try again later, or tell them yourself."));
      else ToasterService.success(given.toldTo ? st("Reason saved and {name} told", { name: given.toldTo }) : st("Reason saved"));
    } catch (err) {
      const said = axios.isAxiosError(err) ? err.response?.data?.error ?? err.response?.data?.message : null;
      ToasterService.error(st("The reason could not be saved"), typeof said === "string" ? said : "");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <section className={`${CARD} p-4`} data-smart-check="short-payments" aria-label={st("Invoices paid short")}>
      <h2 className={CARD_TITLE}>{st("Invoices paid short")}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {st("Up to a fifth of the invoice is still open after a payment in the last 180 days, or the payment's note gives a reason. What the reason may be comes from fixed rules: check with the customer. The invoice stays open until it is paid or credited.")}
        {view.more && ` ${st("There were more part-paid invoices than are read; the oldest were left out.")}`}
      </p>
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
        {rows.map((r) => {
          const open = draft?.id === r.invoiceId;
          return (
            <li key={r.invoiceId} className="py-3">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm font-semibold text-slate-800 dark:text-white">{r.customerName ?? `#${r.customerId}`}</p>
                  <p className="text-xs text-slate-500 dark:text-gray-400">
                    <bdi>{r.invoiceNumber}</bdi> · {st("paid {date}", { date: formatDate(r.paidOn) })} · <bdi>{r.receiptNumber}</bdi>
                    {r.salesPerson && <> · {st("Sales person")}: <bdi>{r.salesPerson}</bdi></>}
                  </p>
                  {r.given ? (
                    <p className="mt-1 break-words text-sm text-slate-700 dark:text-gray-200">
                      <span className="font-semibold">{st(REASONS[r.given.reason])}</span>
                      {r.given.note && <> – <bdi>{r.given.note}</bdi></>}
                      <span className="block text-xs text-slate-500 dark:text-gray-400">
                        {[r.given.by, formatDate(r.given.at.slice(0, 10)), r.given.toldTo && st("{name} was told", { name: r.given.toldTo })].filter(Boolean).join(" · ")}
                      </span>
                    </p>
                  ) : r.clues.length === 0 ? (
                    <p className="mt-1 text-sm text-slate-700 dark:text-gray-200">{r.noteToRead ? t("The payment's note gives no reason in words the rules know: read it, or ask the customer.") : st("Nothing points to a reason: ask the customer.")}</p>
                  ) : (
                    <ul className="mt-1 text-sm text-slate-700 dark:text-gray-200">
                      {r.clues.map((c) => (
                        <li key={`${c.reason}${c.kind}`} className="break-words"><span className="font-semibold">{st("Maybe: {reason}", { reason: st(REASONS[c.reason]) })}</span> – {why(c)}</li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="text-end text-sm text-slate-700 dark:text-gray-200">
                  <bdi dir="ltr" className="font-semibold">{formatMoney(r.left, r.currency)}</bdi>
                  <span className="block text-xs text-slate-500 dark:text-gray-400">{st("open of")} <bdi dir="ltr">{formatMoney(r.total, r.currency)}</bdi></span>
                </div>
                {disputes && summaryFor !== r.invoiceId && (
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setSummaryFor(r.invoiceId)}>{st("Summary")}</button>
                )}
                {!open && canGive && (
                  <button type="button" className={r.given ? SECONDARY_BUTTON : PRIMARY_BUTTON} disabled={busy}
                    onClick={() => setDraft({ id: r.invoiceId, reason: r.given?.reason ?? r.suggested ?? "", note: r.given?.note ?? "" })}>
                    {r.given ? st("Change") : st("Give the reason")}
                  </button>
                )}
              </div>
              {summaryFor === r.invoiceId && <DisputeBox invoiceId={r.invoiceId} onClose={() => setSummaryFor(null)} />}
              {noteAi && canGive && !r.given && r.noteToRead && (
                <ShortPaymentNoteAi invoiceId={r.invoiceId} currency={r.currency} reasonName={(k) => st(REASONS[k as Reason])}
                  onUse={(read: NoteRead) => setDraft({ id: r.invoiceId, reason: (read.reason ?? "") as Reason | "", note: read.quote ?? "" })} />
              )}
              {open && draft && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-[#222222]">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className={LABEL} htmlFor="sp-reason">{st("Reason for paying short")}</label>
                      <select id="sp-reason" className={INPUT} value={draft.reason} onChange={(e) => setDraft({ ...draft, reason: e.target.value as Reason | "" })}>
                        <option value="">{st("Choose…")}</option>
                        {(Object.keys(REASONS) as Reason[]).map((k) => <option key={k} value={k}>{st(REASONS[k])}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={LABEL} htmlFor="sp-note">{draft.reason === "OTHER" ? st("What the reason is") : st("Details (optional)")}</label>
                      <input id="sp-note" className={INPUT} maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                    {!r.canTell && <p className="me-auto text-xs text-slate-500 dark:text-gray-400">{st("Nobody to tell: the invoice has no sales person with a login.")}</p>}
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{st("Cancel")}</button>
                    <button type="button" className={r.canTell ? SECONDARY_BUTTON : PRIMARY_BUTTON} disabled={busy} onClick={() => save(r, false)}>{st("Save only")}</button>
                    {r.canTell && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => save(r, true)}>{st("Save and tell {name}", { name: r.salesPerson ?? "" })}</button>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!all && view.rows.length > FIRST && (
        <button type="button" className={`${SECONDARY_BUTTON} mt-2`} onClick={() => setAll(true)}>{st("Show all {n}", { n: view.rows.length })}</button>
      )}
    </section>
    {report}
    </>
  );
}
