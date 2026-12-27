// Short path P6: once a week the matched bills due soon are put into one payment run, approved once. The banner of a run that
// waits, the run itself, the switch (Off, Try, On) and what the rule did.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowDownTrayIcon, CheckIcon, TrashIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { useBankAccounts } from "./bankShared";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";
import { ActionButton } from "./invoiceUi";
import { askConfirm } from "../../Services/dialogs";

const API = `${INVOICE_API}/vendor-payments/payment-runs`;

interface Settings extends ShortPathSettings { weekday: number; dueDays: number; bankAccountId: number | null }
interface Week extends ShortPathRun { sourceNumber: string | null; runId: number | null; runNumber: string | null; runStatus: RunStatus | null; vendors: number | null; bills: number | null }
type RunStatus = "TRIED" | "PREPARED" | "APPROVED" | "DISCARDED" | "REPLACED";
type LineStatus = "READY" | "PAID" | "LEFT" | "TAKEN_OUT";
interface Line {
  id: number; billId: number; billNumber: string | null; dueDate: string | null; vendorId: number | null; vendorName: string | null; amount: number; currency: string | null;
  status: LineStatus; reason: string | null; bankName: string | null; bankAccount: string | null; bankCode: string | null; paymentId: number | null; moneyOut: number | null;
}
interface Run {
  id: number; number: string; runDate: string; dueTo: string; status: RunStatus; currency: string; bankAccountName: string | null; bankBalance: number | null; total: number;
  vendors: number; bills: number; decidedBy: string | null; decidedAt: string | null; note: string | null; unfinished: boolean; lines: Line[];
}

// This page part's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Payment run": "دفعة المدفوعات",
  "Weekly payment run": "دفعة المدفوعات الأسبوعية",
  "Once a week the bills due soon are put into one payment run. A person looks it over and approves it once, instead of recording a payment for every bill.": "مرة في الأسبوع تُجمع الفواتير القريبة الاستحقاق في دفعة واحدة، يراجعها شخص ويعتمدها مرة واحدة بدل تسجيل دفعة لكل فاتورة.",
  "Payments are recorded one by one, as today.": "تُسجَّل المدفوعات واحدة واحدة كما هو الحال اليوم.",
  "No run waits for approval. The list shows what each week's run would hold.": "لا تنتظر أي دفعة الاعتماد. تعرض القائمة ما كانت ستحتويه دفعة كل أسبوع.",
  "A run is made every week and waits for approval. Nothing is paid before that.": "تُعدّ دفعة كل أسبوع وتنتظر الاعتماد. لا يُدفع شيء قبل ذلك.",
  "Most for one vendor in a run ({currency})": "أقصى مبلغ لمورد واحد في الدفعة ({currency})",
  "Most bills in a run": "أقصى عدد فواتير في الدفعة",
  "Always left to a person: a bill that wasn't made from a goods receipt; a vendor whose bank details are new or changed in the last 30 days, or who has an advance; a bill with a letter of credit, a finance partner or a payment waiting for approval; and anything over the payment approval limit.": "يُترك دائمًا لشخص: فاتورة لم تُنشأ من استلام بضائع؛ ومورد بيانات بنكه جديدة أو تغيّرت خلال آخر 30 يومًا أو لديه دفعة مقدمة؛ وفاتورة لها اعتماد مستندي أو شريك تمويل أو دفعة بانتظار الاعتماد؛ وكل ما يتجاوز حد اعتماد المدفوعات.",
  "Only people who may approve in finance can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المالية.",
  "Nothing yet. The first run is made on the chosen day, from 6 in the morning.": "لا شيء بعد. تُعدّ أول دفعة في اليوم المختار، ابتداءً من السادسة صباحًا.",
  "From now on a payment run is made every week, with up to {amount} for each vendor. It waits for approval. Switch it on?": "من الآن فصاعدًا تُعدّ دفعة مدفوعات كل أسبوع، بحد أقصى {amount} لكل مورد، وتنتظر الاعتماد. هل تريد التشغيل؟",
  "Would prepare": "كانت ستُعدّ",
  "Prepared": "أُعدّت",
  "Nothing to approve": "لا شيء للاعتماد",
  "Day of the week": "يوم الأسبوع",
  "Bills due within … days": "الفواتير المستحقة خلال … يومًا",
  "Paid from": "تُدفع من",
  "Choose an account": "اختر حسابًا",
  "Monday": "الاثنين",
  "Tuesday": "الثلاثاء",
  "Wednesday": "الأربعاء",
  "Thursday": "الخميس",
  "Friday": "الجمعة",
  "Saturday": "السبت",
  "Sunday": "الأحد",
  "{vendors} vendors, {bills} bills": "الموردون: {vendors}، الفواتير: {bills}",
  "Payment run {number} waits for approval": "دفعة المدفوعات {number} بانتظار الاعتماد",
  "Payment run {number} isn't finished: some bills weren't reached": "لم تكتمل دفعة المدفوعات {number}: لم يصل الدور إلى بعض الفواتير",
  "Review": "مراجعة",
  "Tried": "تجربة",
  "Waits for approval": "بانتظار الاعتماد",
  "Approved": "معتمدة",
  "Discarded": "مستبعدة",
  "Replaced": "حلّت محلها دفعة أحدث",
  "Approved by {name} on {date}": "اعتمدها {name} في {date}",
  "Discarded by {name} on {date}": "استبعدها {name} في {date}",
  "To pay": "للدفع",
  "Paid": "مدفوعة",
  "Left to a person": "متروكة لشخص",
  "Taken out": "أُخرجت من الدفعة",
  "Bills due up to {date}": "الفواتير المستحقة حتى {date}",
  "In the books on {account}: {amount}": "الرصيد الدفتري في {account}: {amount}",
  "That is less than this run pays.": "وهذا أقل مما تدفعه هذه الدفعة.",
  "Bank": "البنك",
  "Account": "الحساب",
  "Code": "الرمز",
  "Bill": "الفاتورة",
  "Due": "الاستحقاق",
  "Amount": "المبلغ",
  "Sent to the vendor": "المرسل للمورد",
  "Why": "السبب",
  "Vendor": "المورد",
  "Pay {name}": "ادفع لـ {name}",
  "Approving records the payments in the books, dated today. It doesn't move money: send it from your bank with the list you can download afterwards. Tax to deduct (TDS) is taken off then.": "الاعتماد يسجّل المدفوعات في الدفاتر بتاريخ اليوم ولا ينقل المال: أرسله من بنكك بالقائمة التي يمكنك تنزيلها بعد ذلك. وتُخصم حينها الضريبة المقتطعة (TDS).",
  "Approve and record {amount}": "اعتماد وتسجيل {amount}",
  "Finish": "إكمال",
  "Discard": "استبعاد",
  "List for the bank": "قائمة للبنك",
  "Record payments of {amount} to {vendors} vendors, dated today?": "هل تريد تسجيل مدفوعات بمبلغ {amount} إلى {vendors} موردًا بتاريخ اليوم؟",
  "Discard this run? Its bills come back in the next one if they are still due.": "هل تريد استبعاد هذه الدفعة؟ تعود فواتيرها في الدفعة التالية إن بقيت مستحقة.",
  "The payments are recorded": "سُجّلت المدفوعات",
  "{n} bills were left to a person; the reasons are in the list.": "تُركت {n} من الفواتير لشخص؛ والأسباب في القائمة.",
  "The run is discarded": "استُبعدت الدفعة",
  "It could not be approved": "تعذّر الاعتماد",
  "It could not be discarded": "تعذّر الاستبعاد",
  "It could not be read": "تعذّرت القراءة",
  "Reference": "المرجع",
  "Bills": "الفواتير",
  "Currency": "العملة",
  // The reasons the service gives
  "The bill has no due date": "ليس للفاتورة تاريخ استحقاق",
  "Not matched: the bill wasn't made from a goods receipt": "غير مطابقة: لم تُنشأ الفاتورة من استلام بضائع",
  "Overdue for more than 90 days: check it wasn't paid already": "متأخرة أكثر من 90 يومًا: تأكد أنها لم تُدفع من قبل",
  "In another currency than the bank account": "بعملة غير عملة الحساب البنكي",
  "Its purchase order has a letter of credit": "لأمر شرائها اعتماد مستندي",
  "A payment of it already waits for approval": "توجد دفعة لها بانتظار الاعتماد",
  "A finance partner is asked to pay it": "طُلب من شريك تمويل دفعها",
  "The vendor isn't active": "المورد غير نشط",
  "The vendor has no bank account number": "ليس للمورد رقم حساب بنكي",
  "It isn't known when the vendor's bank details last changed": "لا يُعرف متى تغيّرت بيانات بنك المورد آخر مرة",
  "The vendor's bank details are new or changed in the last 30 days": "بيانات بنك المورد جديدة أو تغيّرت خلال آخر 30 يومًا",
  "The vendor has an advance that can pay it": "لدى المورد دفعة مقدمة يمكن أن تسددها",
  "More for this vendor than the rule may pay": "أكثر لهذا المورد مما يُسمح للقاعدة بدفعه",
  "Over the payment approval limit": "تتجاوز حد اعتماد المدفوعات",
  "The run already has its most bills": "بلغت الدفعة أقصى عدد من الفواتير",
  "The bill changed after the run was made": "تغيّرت الفاتورة بعد إعداد الدفعة",
  "The vendor's bank details changed after the run was made": "تغيّرت بيانات بنك المورد بعد إعداد الدفعة",
  "It could not be paid": "تعذّر دفعها",
  "No bills were due": "لم تكن هناك فواتير مستحقة",
  "Every bill due is left to a person": "كل الفواتير المستحقة متروكة لشخص",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Weekly payment run",
  intro: "Once a week the bills due soon are put into one payment run. A person looks it over and approves it once, instead of recording a payment for every bill.",
  modes: {
    OFF: "Payments are recorded one by one, as today.",
    TRY: "No run waits for approval. The list shows what each week's run would hold.",
    ON: "A run is made every week and waits for approval. Nothing is paid before that.",
  },
  max: "Most for one vendor in a run ({currency})",
  perDay: "Most bills in a run",
  always: "Always left to a person: a bill that wasn't made from a goods receipt; a vendor whose bank details are new or changed in the last 30 days, or who has an advance; a bill with a letter of credit, a finance partner or a payment waiting for approval; and anything over the payment approval limit.",
  noRight: "Only people who may approve in finance can change this.",
  empty: "Nothing yet. The first run is made on the chosen day, from 6 in the morning.",
  outcomes: { WOULD: "Would prepare", DONE: "Prepared", LEFT: "Nothing to approve" },
  noSample: true,
  confirm: "From now on a payment run is made every week, with up to {amount} for each vendor. It waits for approval. Switch it on?",
};
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const STATUS: Record<RunStatus, string> = { TRIED: "Tried", PREPARED: "Waits for approval", APPROVED: "Approved", DISCARDED: "Discarded", REPLACED: "Replaced" };

const size = (r: { vendors: number | null; bills: number | null }) => td("{vendors} vendors, {bills} bills", { vendors: r.vendors ?? 0, bills: r.bills ?? 0 });
const sum = (lines: Line[]) => lines.reduce((total, l) => total + Number(l.amount || 0), 0);

/** One row per vendor: what the bank is to send. As a sheet with text cells, because Excel shortens long account numbers in a CSV. */
const downloadForBank = async (run: Run) => {
  const XLSX = await import("xlsx");
  const byVendor = new Map<number | null, Line[]>();
  run.lines.filter((l) => l.status === "PAID").forEach((l) => byVendor.set(l.vendorId, [...(byVendor.get(l.vendorId) ?? []), l]));
  const rows = [...byVendor.values()].map((lines) => [
    lines[0].vendorName ?? "", lines[0].bankName ?? "", lines[0].bankAccount ?? "", lines[0].bankCode ?? "",
    Math.round(lines.reduce((total, l) => total + Number(l.moneyOut ?? l.amount), 0) * 1000) / 1000, run.currency, run.number, lines.map((l) => l.billNumber).join(", "),
  ]);
  const sheet = XLSX.utils.aoa_to_sheet([["Vendor", "Bank", "Account", "Code", "Amount", "Currency", "Reference", "Bills"].map((h) => td(h)), ...rows]);
  sheet["!cols"] = [{ wch: 30 }, { wch: 20 }, { wch: 30 }, { wch: 16 }, { wch: 14 }, { wch: 10 }, { wch: 18 }, { wch: 40 }];
  const book = XLSX.utils.book_new();
  if (language() === "ar") book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, run.number);
  XLSX.writeFile(book, `${run.number}.xlsx`);
};

function RunDialog({ id, canApprove, onClose, onChanged }: { id: number; canApprove: boolean; onClose: () => void; onChanged: () => void }) {
  const [run, setRun] = useState<Run | null>(null);
  const [out, setOut] = useState<Set<number | null>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    axios.get<Run>(`${API}/${id}`).then((r) => { if (current) setRun(r.data); })
      .catch((err) => { ToasterService.error(td("It could not be read"), apiError(err, t("Please try again."))); if (current) onClose(); });
    return () => { current = false; };
  }, [id, onClose]);

  const vendors = useMemo(() => {
    const groups = new Map<number | null, Line[]>();
    (run?.lines ?? []).filter((l) => l.status === "READY" || l.status === "PAID").forEach((l) => groups.set(l.vendorId, [...(groups.get(l.vendorId) ?? []), l]));
    return [...groups.entries()];
  }, [run]);
  const others = (run?.lines ?? []).filter((l) => l.status === "LEFT" || l.status === "TAKEN_OUT");
  const open = run !== null && canApprove && (run.status === "PREPARED" || run.unfinished);
  const kept = vendors.filter(([vendor]) => !out.has(vendor));
  const toPay = sum(kept.flatMap(([, lines]) => lines.filter((l) => l.status === "READY")));

  const approve = async () => {
    if (!run || !await askConfirm(td("Record payments of {amount} to {vendors} vendors, dated today?", { amount: money(toPay, run.currency), vendors: kept.length }))) return;
    setBusy(true);
    try {
      const { data } = await axios.post<Run>(`${API}/${id}/approve`, { takenOut: vendors.filter(([vendor]) => out.has(vendor)).flatMap(([, lines]) => lines.map((l) => l.id)) });
      const before = new Set(run.lines.filter((l) => l.status === "LEFT").map((l) => l.id));
      const left = data.lines.filter((l) => l.status === "LEFT" && !before.has(l.id)).length;
      setRun(data);
      setOut(new Set());
      const note = left ? td("{n} bills were left to a person; the reasons are in the list.", { n: left }) : undefined;
      if (data.bills > 0) ToasterService.success(td("The payments are recorded"), note);
      else ToasterService.error(td("It could not be approved"), note);
    } catch (err) {
      ToasterService.error(td("It could not be approved"), apiError(err, t("Please try again.")));
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const discard = async () => {
    if (!await askConfirm(td("Discard this run? Its bills come back in the next one if they are still due."))) return;
    setBusy(true);
    try {
      await axios.post(`${API}/${id}/discard`, {});
      ToasterService.success(td("The run is discarded"));
      onChanged();
      onClose();
    } catch (err) {
      ToasterService.error(td("It could not be discarded"), apiError(err, t("Please try again.")));
      setBusy(false);
    }
  };

  const decided = run?.decidedBy && run.decidedAt && (run.status === "APPROVED" || run.status === "DISCARDED")
    ? td(run.status === "APPROVED" ? "Approved by {name} on {date}" : "Discarded by {name} on {date}", { name: run.decidedBy, date: formatDateTime(run.decidedAt) }) : null;

  return (
    <PaginatedPopup isOpen title={run ? `${td("Payment run")} ${run.number}` : td("Payment run")} onClose={onClose} maxWidthClassName="max-w-5xl" content={
      <div className="max-h-[calc(100dvh-10rem)] space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {!run ? <p className="py-6 text-center text-sm text-slate-500">{t("Loading...")}</p> : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
              <span className="rounded-full border border-cyan-200 bg-cyan-50 px-2.5 py-0.5 text-xs font-semibold text-cyan-700">{td(STATUS[run.status])}</span>
              <span className="font-semibold text-slate-800">{money(run.total, run.currency)}</span>
              <span>{size(run)}</span>
              <span>{td("Bills due up to {date}", { date: dateLabel(run.dueTo) })}</span>
              {decided && <span>{decided}</span>}
            </div>
            {open && run.bankBalance != null && (
              <p className={`rounded-lg border px-3 py-2 text-sm ${run.bankBalance < toPay ? "border-amber-200 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
                {td("In the books on {account}: {amount}", { account: run.bankAccountName ?? "", amount: money(run.bankBalance, run.currency) })}{" "}
                {run.bankBalance < toPay && td("That is less than this run pays.")}
              </p>
            )}

            {vendors.length > 0 && (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {vendors.map(([vendor, lines]) => (
                  <li key={String(vendor)} className={`px-3 py-2 text-sm ${out.has(vendor) ? "opacity-50" : ""}`}>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {open && (
                        <input type="checkbox" checked={!out.has(vendor)} disabled={busy} aria-label={td("Pay {name}", { name: lines[0].vendorName ?? "" })}
                          onChange={() => setOut((now) => { const next = new Set(now); if (!next.delete(vendor)) next.add(vendor); return next; })} />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-slate-800">{lines[0].vendorName ?? "—"}</span>
                        <span className="block text-xs text-slate-500">{[lines[0].bankName, lines[0].bankAccount, lines[0].bankCode].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="font-semibold text-slate-800">{money(sum(lines), run.currency)}</span>
                    </div>
                    <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                      {lines.map((l) => (
                        <li key={l.id} className="flex flex-wrap justify-between gap-x-3">
                          <span>{l.billNumber ?? "—"} · {td("Due")} {dateLabel(l.dueDate)}{l.status === "PAID" ? ` · ${td("Paid")}` : ""}</span>
                          <span>{money(l.amount, run.currency)}{l.moneyOut != null && Number(l.moneyOut) !== Number(l.amount) ? ` · ${td("Sent to the vendor")}: ${money(l.moneyOut, run.currency)}` : ""}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}

            {others.length > 0 && (
              <section>
                <h4 className="mb-2 text-sm font-semibold text-slate-800">{td("Left to a person")} ({others.length})</h4>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {others.map((l) => (
                    <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-slate-800">{l.vendorName ?? "—"}</span>
                        <span className="text-slate-600"> · {l.billNumber ?? "—"} · {td("Due")} {dateLabel(l.dueDate)}</span>
                        <span className="block text-xs text-amber-700">{l.status === "TAKEN_OUT" ? td("Taken out") : l.reason ? td(l.reason) : ""}</span>
                      </span>
                      <span className="text-slate-800">{money(l.amount, l.currency)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {open && <p className="text-xs text-slate-500">{td("Approving records the payments in the books, dated today. It doesn't move money: send it from your bank with the list you can download afterwards. Tax to deduct (TDS) is taken off then.")}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              {open && run.status === "PREPARED" && <ActionButton tone="danger" icon={TrashIcon} label={td("Discard")} disabled={busy} onClick={() => void discard()} />}
              {canApprove && run.lines.some((l) => l.status === "PAID") && <ActionButton icon={ArrowDownTrayIcon} label={td("List for the bank")} disabled={busy} onClick={() => void downloadForBank(run)} />}
              {open && <ActionButton tone="primary" icon={CheckIcon} disabled={busy || kept.length === 0} onClick={() => void approve()}
                label={run.unfinished ? td("Finish") : td("Approve and record {amount}", { amount: money(toPay, run.currency) })} />}
            </div>
          </>
        )}
      </div>
    } />
  );
}

export const paymentRunLabel = () => td("Payment run");

/** On Vendor Payments: the banner of a run that waits, and the dialogs. canChange: may approve in finance and record payments. */
export default function PaymentRuns({ open, canChange, onClose, onPaid }: { open: boolean; canChange: boolean; onClose: () => void; onPaid: () => void }) {
  const [params, setParams] = useSearchParams();
  const [waiting, setWaiting] = useState<Run[]>([]);
  // From the bell: /vendorPayments?run=12
  const [shown, setShown] = useState<number | null>(() => Number(params.get("run")) || null);
  const [own, setOwn] = useState({ weekday: "1", dueDays: "7", bankAccountId: "" });
  const accounts = useBankAccounts();

  const load = useCallback(() => {
    axios.get<Run[]>(`${API}/open`).then((r) => setWaiting(Array.isArray(r.data) ? r.data : [])).catch(() => setWaiting([]));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    const asked = Number(params.get("run"));
    if (asked) setShown(asked);
  }, [params]);

  const close = useCallback(() => {
    setShown(null);
    setParams((now) => { const next = new URLSearchParams(now); next.delete("run"); return next; }, { replace: true });
  }, [setParams]);
  const changed = useCallback(() => { load(); onPaid(); }, [load, onPaid]);
  const onSettings = useCallback((s: Settings) => setOwn({ weekday: String(s.weekday), dueDays: String(s.dueDays), bankAccountId: s.bankAccountId ? String(s.bankAccountId) : "" }), []);

  return (
    <>
      {waiting.map((r) => (
        <div key={r.id} role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3">
          <div className="text-sm text-slate-700">
            <strong className="text-slate-900">{td(r.unfinished ? "Payment run {number} isn't finished: some bills weren't reached" : "Payment run {number} waits for approval", { number: r.number })}</strong>
            <span className="block text-xs text-slate-600">{money(r.total, r.currency)} · {size(r)}</span>
          </div>
          <ActionButton tone={canChange ? "primary" : "default"} icon={CheckIcon} label={td("Review")} onClick={() => setShown(r.id)} />
        </div>
      ))}
      <ShortPathDialog<Settings, Week> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
        extraBody={() => ({ weekday: Number(own.weekday), dueDays: Number(own.dueDays), bankAccountId: own.bankAccountId ? Number(own.bankAccountId) : null })}
        extra={(editable) => (
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
            <label className="text-xs text-slate-600">{td("Day of the week")}
              <select className={PATH_INPUT} value={own.weekday} disabled={!editable} onChange={(e) => setOwn({ ...own, weekday: e.target.value })}>
                {DAYS.map((day, i) => <option key={day} value={i + 1}>{td(day)}</option>)}
              </select>
            </label>
            <label className="text-xs text-slate-600">{td("Bills due within … days")}
              <input type="number" min={0} max={30} className={PATH_INPUT} value={own.dueDays} disabled={!editable} onChange={(e) => setOwn({ ...own, dueDays: e.target.value })} />
            </label>
            <label className="text-xs text-slate-600">{td("Paid from")}
              <select className={PATH_INPUT} value={own.bankAccountId} disabled={!editable} onChange={(e) => setOwn({ ...own, bankAccountId: e.target.value })}>
                <option value="">{td("Choose an account")}</option>
                {(accounts ?? []).filter((a) => a.kind === "BANK" && a.active).map((a) => <option key={a.id} value={a.id}>{a.accountName}{a.currency ? ` (${a.currency})` : ""}</option>)}
              </select>
            </label>
          </div>
        )}
        describe={(r) => ({ source: dateLabel(r.sourceNumber), document: r.runNumber, notes: [r.runId != null && size(r), r.runStatus && r.runStatus !== "TRIED" && td(STATUS[r.runStatus])] })}
        onOpenDocument={(r) => { if (r.runId) { onClose(); setShown(r.runId); } }}
      />
      {shown !== null && <RunDialog key={shown} id={shown} canApprove={canChange} onClose={close} onChanged={changed} />}
    </>
  );
}
