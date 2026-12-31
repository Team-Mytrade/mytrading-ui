// The vendor portal's goods and money (PUR-1 step 2): receipts and returns, bills, payments with remittance advice,
// and a statement of account. Reading only; the vendor always comes from the sign-in.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Download } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatDate, formatMoney, formatNumber, todayIso } from "../../company/format";
import { language } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { tv } from "./portalShared";
import { remittancePdf, saveBlob, statementPdf, type Remittance, type Statement } from "./vendorPortalPdf";

const PURCHASE = "/v1/api/purchase/portal";
const FINANCE = "/v1/api/invoice/vendor-portal";
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const EMPTY = "px-3 py-8 text-center text-sm text-slate-400";

// This step's Arabic (kept here: the shared dictionaries are edited by other work at the same time)
const AR: Record<string, string> = {
  "Deliveries": "التسليمات",
  "Bills": "الفواتير",
  "Payments": "المدفوعات",
  "Statement": "كشف الحساب",
  "Goods received": "البضائع المستلمة",
  "Goods returned": "البضائع المرتجعة",
  "Receipt": "الاستلام",
  "Date": "التاريخ",
  "Delivered": "المسلَّم",
  "Accepted": "المقبول",
  "Rejected": "المرفوض",
  "Return": "المرتجع",
  "Reason": "السبب",
  "Settled by": "التسوية",
  "Debit note": "إشعار مدين",
  "Replacement": "استبدال",
  "Replaced": "تم الاستبدال",
  "Returned": "أُرجع",
  "Amount": "المبلغ",
  "Nothing received yet.": "لم يُستلم شيء بعد.",
  "Rejected at delivery": "مرفوض عند التسليم",
  "Nothing returned.": "لم يُرجع شيء.",
  "Could not be loaded": "تعذّر التحميل",
  "Our bill": "فاتورتنا",
  "Your invoice": "فاتورتك",
  "Bill date": "تاريخ الفاتورة",
  "Due": "الاستحقاق",
  "Paid": "المدفوع",
  "Debit notes": "إشعارات مدينة",
  "Still owed": "المتبقي",
  "Open": "مفتوحة",
  "Partly paid": "مدفوعة جزئيًا",
  "Overdue": "متأخرة",
  "Owed to you": "المستحق لك",
  "of it overdue": "منه متأخر",
  "Next due": "الاستحقاق التالي",
  "No bills yet.": "لا فواتير بعد.",
  "Reference": "المرجع",
  "Method": "الطريقة",
  "Settled": "المسدَّد",
  "Tax deducted": "الضريبة المقتطعة",
  "Early-payment discount": "خصم الدفع المبكر",
  "Sent to you": "المرسل إليك",
  "Advance": "دفعة مقدمة",
  "Remittance advice": "إشعار التحويل",
  "No payments yet.": "لا مدفوعات بعد.",
  "Post-dated cheque due {date}": "شيك مؤجل يستحق في {date}",
  "From": "من",
  "To": "إلى",
  "Show": "عرض",
  "Opening balance": "الرصيد الافتتاحي",
  "Closing balance": "الرصيد الختامي",
  "Billed": "المفوتر",
  "Balance": "الرصيد",
  "Document": "المستند",
  "Details": "التفاصيل",
  "Nothing in this period.": "لا شيء في هذه الفترة.",
  "A positive balance is what the company owes you.": "الرصيد الموجب هو ما تدين لك به الشركة.",
  "Choose a period.": "اختر فترة.",
};
export const mv = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return tv(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

function useLoad<T>(url: string | null, params?: Record<string, string>) {
  const [data, setData] = useState<T | null>(null);
  const key = JSON.stringify(params ?? {});
  const load = useCallback(() => {
    if (!url) return;
    setData(null);
    axios.get<T>(url, { params: JSON.parse(key) }).then((r) => setData(r.data)).catch((err) => {
      ToasterService.error(mv("Could not be loaded"), errorText(err, "Please try again."));
    });
  }, [url, key]);
  useEffect(() => { load(); }, [load]);
  return data;
}

/* ───────────── Deliveries: receipts and returns ───────────── */

interface ReceiptLine { productCode: string | null; productName: string | null; unitOfMeasure: string | null; orderedQuantity: number; receivedQuantity: number; acceptedQuantity: number; rejectedQuantity: number; remarks: string | null }
interface Receipt { id: number; receiptNumber: string; receiptDate: string; purchaseOrderId: number | null; poNumber: string | null; remarks: string | null; items: ReceiptLine[] }
interface ReturnLine { productCode: string | null; productName: string | null; unitOfMeasure: string | null; quantity: number; unitPrice: number | null; amount: number | null }
interface ReturnRow {
  id: number; returnNumber: string; returnDate: string; receiptNumber: string | null; poNumber: string | null; reason: string | null; resolution: string | null;
  status: string; totalAmount: number | null; debitNoteNumber: string | null; notes: string | null; rejectedGoods?: boolean; items: ReturnLine[];
}
const REASON: Record<string, string> = { DAMAGED: "Damaged", DEFECTIVE: "Defective", WRONG_ITEM: "Wrong item", EXCESS_QUANTITY: "Excess quantity", QUALITY_ISSUE: "Quality issue", OTHER: "Other" };

export function VendorDeliveries() {
  const receipts = useLoad<Receipt[]>(`${PURCHASE}/receipts`);
  const returns = useLoad<ReturnRow[]>(`${PURCHASE}/returns`);
  return (
    <div className="space-y-4">
      <div className={`${CARD} overflow-x-auto`}>
        <h2 className={`${CARD_TITLE} px-4 pt-4`}>{mv("Goods received")}</h2>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{mv("Receipt")}</th><th className={TH}>{mv("Date")}</th><th className={TH}>{tv("Purchase order")}</th><th className={TH}>{tv("Product")}</th>
            <th className={`${TH} text-end`}>{mv("Delivered")}</th><th className={`${TH} text-end`}>{mv("Accepted")}</th><th className={`${TH} text-end`}>{mv("Rejected")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {receipts === null ? <tr><td colSpan={7} className={EMPTY}>{tv("Loading…")}</td></tr>
              : receipts.length === 0 ? <tr><td colSpan={7} className={EMPTY}>{mv("Nothing received yet.")}</td></tr>
              : receipts.flatMap((r) => r.items.map((l, i) => (
                <tr key={`${r.id}-${i}`}>
                  <td className={`${TD} font-medium`}>{i === 0 ? r.receiptNumber : ""}</td>
                  <td className={`${TD} whitespace-nowrap`}>{i === 0 ? formatDate(r.receiptDate) : ""}</td>
                  <td className={TD}>{i === 0 ? r.poNumber ?? "—" : ""}</td>
                  <td className={TD}>{l.productName ?? "—"}{l.remarks && <div className="text-xs text-slate-500">{l.remarks}</div>}</td>
                  <td className={`${TD} text-end`}>{formatNumber(l.receivedQuantity)} {l.unitOfMeasure ?? ""}</td>
                  <td className={`${TD} text-end`}>{formatNumber(l.acceptedQuantity)}</td>
                  <td className={`${CELL} text-end ${l.rejectedQuantity > 0 ? "font-semibold text-rose-600" : PLAIN}`}>{formatNumber(l.rejectedQuantity)}</td>
                </tr>
              )))}
          </tbody>
        </table>
      </div>

      <div className={`${CARD} overflow-x-auto`}>
        <h2 className={`${CARD_TITLE} px-4 pt-4`}>{mv("Goods returned")}</h2>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{mv("Return")}</th><th className={TH}>{mv("Date")}</th><th className={TH}>{mv("Receipt")}</th><th className={TH}>{tv("Product")}</th>
            <th className={`${TH} text-end`}>{tv("Quantity")}</th><th className={`${TH} text-end`}>{mv("Amount")}</th><th className={TH}>{mv("Reason")}</th><th className={TH}>{mv("Settled by")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {returns === null ? <tr><td colSpan={8} className={EMPTY}>{tv("Loading…")}</td></tr>
              : returns.length === 0 ? <tr><td colSpan={8} className={EMPTY}>{mv("Nothing returned.")}</td></tr>
              : returns.flatMap((r) => r.items.map((l, i) => (
                <tr key={`${r.id}-${i}`}>
                  <td className={`${TD} font-medium`}>{i === 0 ? r.returnNumber : ""}</td>
                  <td className={`${TD} whitespace-nowrap`}>{i === 0 ? formatDate(r.returnDate) : ""}</td>
                  <td className={TD}>{i === 0 ? `${r.receiptNumber ?? ""}${r.poNumber ? ` · ${r.poNumber}` : ""}` : ""}</td>
                  <td className={TD}>{l.productName ?? "—"}</td>
                  <td className={`${TD} text-end`}>{formatNumber(l.quantity)} {l.unitOfMeasure ?? ""}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>{l.amount == null ? "—" : formatMoney(l.amount)}</td>
                  <td className={TD}>{i === 0 ? mv(REASON[r.reason ?? ""] ?? r.reason ?? "—") : ""}{i === 0 && r.rejectedGoods && <div className="text-xs font-medium text-amber-700">{mv("Rejected at delivery")}</div>}{i === 0 && r.notes && <div className="text-xs text-slate-500">{r.notes}</div>}</td>
                  <td className={TD}>{i === 0 ? (r.resolution === "REPLACEMENT"
                    ? `${mv("Replacement")}${r.status === "REPLACED" ? ` · ${mv("Replaced")}` : ""}`
                    : `${mv("Debit note")}${r.debitNoteNumber ? ` ${r.debitNoteNumber}` : ""}`) : ""}</td>
                </tr>
              )))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────── Bills ───────────── */

interface Bill {
  id: number; billNumber: string; vendorReference: string | null; billDate: string; dueDate: string | null; currency: string; total: number; paid: number;
  debitNotes: number; balance: number; status: "OPEN" | "PARTIALLY_PAID" | "PAID" | "OVERDUE"; overdue: boolean; poNumber: string | null; grnNumber: string | null;
}
interface Summary { vendorName: string | null; balances: { currency: string; owed: number; overdue: number; nextDue: string | null }[]; openBills: number; overdueBills: number }
const BILL_STATUS: Record<string, string> = { OPEN: "Open", PARTIALLY_PAID: "Partly paid", PAID: "Paid", OVERDUE: "Overdue" };
const BILL_TONE: Record<string, string> = { OVERDUE: "text-rose-600 font-semibold", PAID: "text-emerald-700", PARTIALLY_PAID: "text-amber-600", OPEN: "" };

export function VendorBills() {
  const summary = useLoad<Summary>(`${FINANCE}/summary`);
  const bills = useLoad<Bill[]>(`${FINANCE}/bills`);
  return (
    <div className="space-y-4">
      {summary && summary.balances.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {summary.balances.map((b) => (
            <div key={b.currency} className={`${CARD} p-4`}>
              <div className="text-xs font-semibold text-slate-500">{mv("Owed to you")}</div>
              <div className="text-xl font-semibold text-slate-900 dark:text-white">{formatMoney(b.owed, { currency: b.currency })}</div>
              {Number(b.overdue) > 0 && <div className="text-xs font-semibold text-rose-600">{formatMoney(b.overdue, { currency: b.currency })} {mv("of it overdue")}</div>}
              {b.nextDue && <div className="text-xs text-slate-500">{mv("Next due")}: {formatDate(b.nextDue)}</div>}
            </div>
          ))}
        </div>
      )}
      <div className={`${CARD} overflow-x-auto`}>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
            <th className={TH}>{mv("Our bill")}</th><th className={TH}>{mv("Your invoice")}</th><th className={TH}>{mv("Bill date")}</th><th className={TH}>{mv("Due")}</th>
            <th className={`${TH} text-end`}>{tv("Total")}</th><th className={`${TH} text-end`}>{mv("Paid")}</th><th className={`${TH} text-end`}>{mv("Debit notes")}</th>
            <th className={`${TH} text-end`}>{mv("Still owed")}</th><th className={TH}>{tv("Status")}</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {bills === null ? <tr><td colSpan={9} className={EMPTY}>{tv("Loading…")}</td></tr>
              : bills.length === 0 ? <tr><td colSpan={9} className={EMPTY}>{mv("No bills yet.")}</td></tr>
              : bills.map((b) => {
                const money = (v: number) => formatMoney(v, { currency: b.currency || undefined });
                return (
                  <tr key={b.id}>
                    <td className={`${TD} font-medium`}>{b.billNumber}{b.poNumber && <div className="text-xs text-slate-500">{b.poNumber}{b.grnNumber ? ` · ${b.grnNumber}` : ""}</div>}</td>
                    <td className={TD}>{b.vendorReference ?? "—"}</td>
                    <td className={`${TD} whitespace-nowrap`}>{formatDate(b.billDate)}</td>
                    <td className={`${TD} whitespace-nowrap`}>{b.dueDate ? formatDate(b.dueDate) : "—"}</td>
                    <td className={`${TD} whitespace-nowrap text-end`}>{money(b.total)}</td>
                    <td className={`${TD} whitespace-nowrap text-end`}>{money(b.paid)}</td>
                    <td className={`${TD} whitespace-nowrap text-end`}>{Number(b.debitNotes) ? money(b.debitNotes) : "—"}</td>
                    <td className={`${TD} whitespace-nowrap text-end font-semibold`}>{money(b.balance)}</td>
                    <td className={`${CELL} ${BILL_TONE[b.status] || PLAIN}`}>{mv(BILL_STATUS[b.status] ?? b.status)}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────── Payments ───────────── */

export function VendorPayments() {
  const payments = useLoad<Remittance[]>(`${FINANCE}/payments`);
  const vendorName = useLoad<Summary>(`${FINANCE}/summary`)?.vendorName ?? null;
  const [open, setOpen] = useState<string | null>(null);
  const pdf = async (r: Remittance) => {
    try {
      saveBlob(await remittancePdf(r, vendorName), `Remittance-${r.reference ?? r.paymentDate}`);
    } catch (err) {
      ToasterService.error(tv("The PDF could not be made"), errorText(err, "Please try again."));
    }
  };
  return (
    <div className={`${CARD} overflow-x-auto`}>
      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
        <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
          <th className={TH}>{mv("Date")}</th><th className={TH}>{mv("Reference")}</th><th className={TH}>{mv("Method")}</th>
          <th className={`${TH} text-end`}>{mv("Settled")}</th><th className={`${TH} text-end`}>{mv("Tax deducted")}</th><th className={`${TH} text-end`}>{mv("Sent to you")}</th>
          <th className={TH} aria-label={mv("Remittance advice")} />
        </tr></thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {payments === null ? <tr><td colSpan={7} className={EMPTY}>{tv("Loading…")}</td></tr>
            : payments.length === 0 ? <tr><td colSpan={7} className={EMPTY}>{mv("No payments yet.")}</td></tr>
            : payments.flatMap((r) => {
              const money = (v: number) => formatMoney(v, { currency: r.currency || undefined });
              const rows = [
                <tr key={r.key} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-[#222]" onClick={() => setOpen(open === r.key ? null : r.key)}>
                  <td className={`${TD} whitespace-nowrap`}>{formatDate(r.paymentDate)}</td>
                  <td className={`${TD} font-medium`}>{r.reference ?? "—"}{r.chequeDate && r.chequeStatus === "ISSUED" && <div className="text-xs text-amber-600">{mv("Post-dated cheque due {date}", { date: formatDate(r.chequeDate) })}</div>}</td>
                  <td className={TD}>{r.method ?? "—"}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>{money(Number(r.settled) + Number(r.advance))}{Number(r.discount) > 0 && <div className="text-xs text-slate-500">{mv("Early-payment discount")} {money(Number(r.discount))}</div>}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>{Number(r.taxDeducted) ? money(r.taxDeducted) : "—"}</td>
                  <td className={`${TD} whitespace-nowrap text-end font-semibold`}>{money(r.sent)}</td>
                  <td className={`${TD} text-end`}>
                    <button type="button" className={ROW_ICON_BUTTON} title={mv("Remittance advice")} aria-label={mv("Remittance advice")}
                      onClick={(e) => { e.stopPropagation(); void pdf(r); }}><Download className="h-4 w-4" /></button>
                  </td>
                </tr>,
              ];
              if (open === r.key) {
                rows.push(
                  <tr key={`${r.key}-bills`} className="bg-slate-50/60 dark:bg-[#1c1c1c]">
                    <td colSpan={7} className="px-6 py-2">
                      <table className="min-w-full text-xs">
                        <thead><tr><th className={TH}>{mv("Our bill")}</th><th className={TH}>{mv("Your invoice")}</th><th className={`${TH} text-end`}>{mv("Settled")}</th><th className={`${TH} text-end`}>{mv("Tax deducted")}</th></tr></thead>
                        <tbody>
                          {r.bills.map((b, i) => (
                            <tr key={i}><td className={TD}>{b.billNumber ?? "—"}</td><td className={TD}>{b.vendorReference ?? "—"}</td>
                              <td className={`${TD} text-end`}>{money(b.settled)}{Number(b.discount) > 0 && <div className="text-xs text-slate-500">{mv("Early-payment discount")} {money(Number(b.discount))}</div>}</td><td className={`${TD} text-end`}>{b.taxDeducted ? money(b.taxDeducted) : "—"}</td></tr>
                          ))}
                          {Number(r.advance) > 0 && <tr><td className={TD} colSpan={2}>{mv("Advance")}</td><td className={`${TD} text-end`}>{money(r.advance)}</td><td /></tr>}
                        </tbody>
                      </table>
                    </td>
                  </tr>,
                );
              }
              return rows;
            })}
        </tbody>
      </table>
    </div>
  );
}

/* ───────────── Statement ───────────── */

const firstOfYear = () => `${todayIso().slice(0, 4)}-01-01`;

export function VendorStatement() {
  const [from, setFrom] = useState(firstOfYear());
  const [to, setTo] = useState(todayIso());
  const [period, setPeriod] = useState({ from: firstOfYear(), to: todayIso() });
  const statement = useLoad<Statement>(`${FINANCE}/statement`, period);
  const show = () => {
    if (!from || !to || to < from) {
      ToasterService.error(mv("Choose a period."));
      return;
    }
    setPeriod({ from, to });
  };
  const pdf = async () => {
    if (!statement) return;
    try {
      saveBlob(await statementPdf(statement), `Statement-${statement.from}-${statement.to}`);
    } catch (err) {
      ToasterService.error(tv("The PDF could not be made"), errorText(err, "Please try again."));
    }
  };
  return (
    <div className="space-y-4">
      <div className={`${CARD} flex flex-wrap items-end gap-3 p-4`}>
        <h2 className={`${CARD_TITLE} me-auto`}>{mv("Statement")}</h2>
        <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">{mv("From")}<input type="date" className={`${INPUT} mt-1 block`} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-600 dark:text-gray-300">{mv("To")}<input type="date" className={`${INPUT} mt-1 block`} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button type="button" className={SECONDARY_BUTTON} onClick={show}>{mv("Show")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={!statement} onClick={() => void pdf()}><Download className="h-4 w-4" /> {tv("Download PDF")}</button>
      </div>
      {statement === null ? <div className={`${CARD} ${EMPTY}`}>{tv("Loading…")}</div>
        : statement.currencies.length === 0 ? <div className={`${CARD} ${EMPTY}`}>{mv("Nothing in this period.")}</div>
        : statement.currencies.map((c) => {
          const money = (v: number) => formatMoney(v, { currency: c.currency || undefined });
          return (
            <div key={c.currency} className={`${CARD} overflow-x-auto`}>
              <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                <thead className="bg-slate-50 dark:bg-[#222222]"><tr>
                  <th className={TH}>{mv("Date")}</th><th className={TH}>{mv("Document")}</th><th className={TH}>{mv("Details")}</th>
                  <th className={`${TH} text-end`}>{mv("Billed")} ({c.currency})</th><th className={`${TH} text-end`}>{mv("Paid")}</th><th className={`${TH} text-end`}>{mv("Balance")}</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  <tr className="font-medium"><td className={TD} colSpan={5}>{mv("Opening balance")}</td><td className={`${TD} text-end`}>{money(c.openingBalance)}</td></tr>
                  {c.lines.map((l, i) => (
                    <tr key={i}>
                      <td className={`${TD} whitespace-nowrap`}>{formatDate(l.date)}</td>
                      <td className={TD}>{l.documentNumber ?? "—"}</td>
                      <td className={TD}>{l.description}{l.reference && <span className="text-xs text-slate-500"> ({l.reference})</span>}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{Number(l.billed) ? money(l.billed) : ""}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{Number(l.paid) ? money(l.paid) : ""}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>{money(l.balance)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold"><td className={TD} colSpan={3}>{mv("Closing balance")}</td><td className={`${TD} text-end`}>{money(c.billed)}</td><td className={`${TD} text-end`}>{money(c.paid)}</td><td className={`${TD} text-end`}>{money(c.closingBalance)}</td></tr>
                </tbody>
              </table>
            </div>
          );
        })}
      <p className="text-xs text-slate-500">{mv("A positive balance is what the company owes you.")}</p>
    </div>
  );
}
