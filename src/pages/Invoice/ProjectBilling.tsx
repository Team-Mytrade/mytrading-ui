// Progress billing of a project (PRJ-2, backlog 9.3.4): bill of quantities, variation orders, advances, progress claims
// with retention and advance recovery, and released retention.
import { Fragment, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Check, Eye, FileText, Pencil, PenLine, Plus, Trash2, Undo2, X, Zap } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatMoney, todayIso } from "../../company/format";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import { ExportButtons, ReportColumn, TotalCard, num, useCanExport } from "../reports/center/reportKit";
import MilestoneClaims, { DraftedByRule, milestoneClaimsLabel } from "./MilestoneClaims";
import VariationImpact from "../../smartchecks/VariationImpact";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

import { language, t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

const MODULES = ["INVOICE"];
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 disabled:text-slate-400 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";
const END = "text-end";
const EMPTY = "px-3 py-6 text-center text-sm text-slate-400";
const TABLE = "min-w-full divide-y divide-slate-100 dark:divide-gray-800";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";

const AR: Record<string, string> = {
  "Contract": "العقد",
  "Revised contract": "العقد المعدل",
  "Variations": "أوامر التغيير",
  "approved variations": "أوامر تغيير معتمدة",
  "Work claimed": "الأعمال المطالب بها",
  "of the contract": "من العقد",
  "Retention held": "المحتجزات القائمة",
  "Retention due": "موعد رد المحتجزات",
  "Advance to recover": "دفعة مقدمة لم تُسترد",
  "Billing terms": "شروط الفوترة",
  "Retention %": "نسبة المحتجزات %",
  "Retention at most, % of contract": "حد المحتجزات % من العقد",
  "Release retention on": "تاريخ رد المحتجزات",
  "Advance recovered, % of work": "استرداد الدفعة المقدمة % من الأعمال",
  "Tax code": "رمز الضريبة",
  "Tax rate %": "نسبة الضريبة %",
  "Credit days": "أيام الائتمان",
  "Tax is charged on what each claim invoices: on an advance with its invoice, on retention when it is released.":
    "تُحسب الضريبة على ما تفوتره كل مطالبة: على الدفعة المقدمة مع فاتورتها، وعلى المحتجزات عند ردها.",
  "Bill of quantities": "جدول الكميات",
  "Edit bill": "تعديل الجدول",
  "Work has been claimed; the bill changes by variation orders only.": "طُولب بأعمال؛ لا يتغير الجدول إلا بأوامر التغيير.",
  "No bill of quantities yet. For a lump sum add one line with quantity 1; it is then billed by percent.":
    "لا يوجد جدول كميات بعد. للمقطوعية أضف سطرًا واحدًا بكمية 1 ثم يُفوتر بالنسبة.",
  "Paste from Excel": "لصق من Excel",
  "Columns: item, description, unit, quantity, rate": "الأعمدة: البند، الوصف، الوحدة، الكمية، السعر",
  "Add these lines": "أضف هذه الأسطر",
  "lines could not be read": "أسطر تعذّرت قراءتها",
  "Item": "البند",
  "Description": "الوصف",
  "Unit": "الوحدة",
  "Quantity": "الكمية",
  "Rate": "السعر",
  "Amount": "المبلغ",
  "Billed": "المفوتر",
  "Billed %": "المفوتر %",
  "Add line": "إضافة سطر",
  "Variation orders": "أوامر التغيير",
  "Variation": "أمر تغيير",
  "New variation": "أمر تغيير جديد",
  "Edit variation": "تعديل أمر التغيير",
  "No variation orders.": "لا توجد أوامر تغيير.",
  "Title": "العنوان",
  "Date": "التاريخ",
  "Reference": "المرجع",
  "Cost code": "بند التكلفة",
  "None": "بلا",
  "Added to the cost budget": "يضاف إلى موازنة التكلفة",
  "Give a negative rate to work that is left out.": "أعطِ سعرًا سالبًا للأعمال المحذوفة.",
  "Approve": "اعتماد",
  "Reject": "رفض",
  "Approve this variation? It can't be changed afterwards.": "اعتماد أمر التغيير؟ لا يمكن تغييره بعد ذلك.",
  "Reject this variation? It can't be changed afterwards.": "رفض أمر التغيير؟ لا يمكن تغييره بعد ذلك.",
  "Delete this variation?": "حذف أمر التغيير؟",
  "Delete this claim?": "حذف هذه المطالبة؟",
  "Milestones": "المراحل",
  "Milestone": "المرحلة",
  "New milestone": "مرحلة جديدة",
  "Edit milestone": "تعديل المرحلة",
  "No milestones. Add one for each point the customer signs off, with the part of the bill you may claim then.":
    "لا توجد مراحل. أضف مرحلة لكل نقطة يوقّع عليها العميل، مع الجزء الذي يحق لك المطالبة به عندها من جدول الكميات.",
  "Due": "الموعد",
  "Value": "القيمة",
  "PLANNED": "مخططة",
  "DONE": "منجزة",
  "SIGNED": "موقّعة",
  "This milestone": "هذه المرحلة",
  "This milestone %": "هذه المرحلة %",
  "In other milestones": "في مراحل أخرى",
  "Mark as done": "تعليم كمنجزة",
  "Not done after all": "لم تُنجز بعد",
  "Sign off": "تسجيل التوقيع",
  "Take back the sign-off": "سحب التوقيع",
  "Take back the sign-off of this milestone?": "سحب التوقيع على هذه المرحلة؟",
  "Delete this milestone?": "حذف هذه المرحلة؟",
  "Signed off by the customer": "توقيع العميل",
  "Who signed for the customer": "من وقّع عن العميل",
  "Signed on": "تاريخ التوقيع",
  "Certificate or letter": "الشهادة أو الخطاب",
  "done on": "أُنجزت في",
  "not claimed yet": "لم يُطالب بها بعد",
  "Signed off.": "سُجّل التوقيع.",
  "Signed off. A progress claim was drafted; check it below.": "سُجّل التوقيع. أُعدّت مسودة مطالبة أعمال؛ راجعها أدناه.",
  "Claims": "المطالبات",
  "Claim": "المطالبة",
  "No claims yet.": "لا توجد مطالبات بعد.",
  "New progress claim": "مطالبة أعمال جديدة",
  "Invoice an advance": "فوترة دفعة مقدمة",
  "Release retention": "رد المحتجزات",
  "ADVANCE": "دفعة مقدمة",
  "PROGRESS": "مطالبة أعمال",
  "RETENTION": "رد محتجزات",
  "DRAFT": "مسودة",
  "INVOICED": "فاتورة مسودة",
  "ISSUED": "صادرة",
  "CANCELLED": "ملغاة",
  "APPROVED": "معتمد",
  "REJECTED": "مرفوض",
  "Work": "الأعمال",
  "Work to date": "الأعمال حتى الآن",
  "Claimed before": "طُولب به سابقًا",
  "This claim": "هذه المطالبة",
  "Retention": "المحتجزات",
  "Recovery": "الاسترداد",
  "Advance recovered": "استرداد الدفعة المقدمة",
  "To invoice, before tax": "للفوترة قبل الضريبة",
  "Net": "الصافي",
  "Status": "الحالة",
  "Invoice": "الفاتورة",
  "Make invoice": "إنشاء الفاتورة",
  "Draft invoice made. Check and issue it on Invoices.": "أُنشئت مسودة الفاتورة. راجعها وأصدرها في «الفواتير».",
  "Done so far": "المنجز حتى الآن",
  "Done %": "المنجز %",
  "All done": "كلها منجزة",
  "Blank = by the billing terms": "فارغ = حسب شروط الفوترة",
  "By the terms": "حسب الشروط",
  "Notes": "ملاحظات",
  "Total": "الإجمالي",
  "Show": "عرض",
  "Edit": "تعديل",
  "Delete": "حذف",
  "Remove": "إزالة",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Actions": "الإجراءات",
  "Loading...": "جارٍ التحميل...",
  "Saved.": "تم الحفظ.",
  "Could not be saved": "تعذّر الحفظ",
  "Failed to load the project's billing": "تعذّر تحميل فوترة المشروع",
};
const EN: Record<string, string> = {
  ADVANCE: "Advance", PROGRESS: "Progress claim", RETENTION: "Retention release",
  PLANNED: "Planned", DONE: "Done", SIGNED: "Signed off",
  DRAFT: "Draft", INVOICED: "Draft invoice", ISSUED: "Issued", CANCELLED: "Cancelled", APPROVED: "Approved", REJECTED: "Rejected",
};
const tx = (text: string) => (language() === "ar" && AR[text]) || EN[text] || t(text);

const TONE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-600 dark:bg-[#2a2a2a] dark:text-gray-300",
  INVOICED: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  ISSUED: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  APPROVED: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  DONE: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  SIGNED: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300",
  CANCELLED: "bg-slate-200 text-slate-600 dark:bg-[#333333] dark:text-gray-300",
};
const Status = ({ value }: { value: string }) => (
  <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[value] ?? TONE.DRAFT}`}>{tx(value)}</span>
);

interface Terms {
  retentionPercent: number | null; retentionLimitPercent: number | null; retentionDue: string | null; recoveryPercent: number | null;
  taxCode: string | null; taxRate: number | null; creditDays: number | null;
}
interface Item {
  id: number; variationId: number | null; itemCode: string | null; description: string; unit: string | null; quantity: number; rate: number;
  amount: number; quantityBilled: number; amountBilled: number;
}
interface Variation {
  id: number; number: number; title: string; date: string; reference: string | null; status: string; amount: number; costCodeId: number | null;
  costBudget: number | null; decidedOn: string | null; decisionNote: string | null; items: Item[];
}
interface ClaimLine { billItemId: number; quantityToDate: number; amountToDate: number; amount: number }
interface Claim {
  id: number; number: number; type: string; date: string; status: string; workToDate: number; workBefore: number; work: number; retention: number;
  recovery: number; retentionByHand: boolean; recoveryByHand: boolean; amount: number; notes: string | null; invoiceId: number | null;
  invoiceNumber: string | null; lines: ClaimLine[]; byRule?: boolean;
}
interface Milestone {
  id: number; number: number; title: string; due: string | null; note: string | null; status: string; doneOn: string | null; signedOn: string | null;
  signedBy: string | null; signReference: string | null; amount: number; claimNumber: number | null; lines: { billItemId: number; quantity: number }[];
}
interface Billing {
  projectId: number; currency: string; terms: Terms; locked: boolean; items: Item[]; variations: Variation[]; claims: Claim[]; milestones?: Milestone[];
  totals: {
    contract: number; variations: number; revised: number; work: number; invoiced: number; retained: number; released: number;
    retentionHeld: number; advanced: number; recovered: number; advanceLeft: number;
  };
}
type ItemRow = { key: string; id: number | null; itemCode: string; description: string; unit: string; quantity: string; rate: string };
type VariationForm = { id: number | null; title: string; date: string; reference: string; costCodeId: string; costBudget: string; rows: ItemRow[] };
type ClaimForm = {
  id: number | null; type: string; date: string; amount: string; notes: string; retention: string; recovery: string; done: Record<number, string>;
};
type MilestoneForm = { id: number | null; title: string; due: string; note: string; parts: Record<number, string> };
type SignForm = { milestone: Milestone; signedBy: string; on: string; reference: string };
type PrintRow = { description: string; unit: string; quantity: number | null; toDate: number | null; amountToDate: number; before: number; amount: number };

let seq = 0;
const money = (value: number | null | undefined) => (value === null || value === undefined ? "—" : formatMoney(num(value)));
const qty = (value: number) => num(value).toLocaleString(undefined, { maximumFractionDigits: 4 });
const blank = (): ItemRow => ({ key: `i${seq++}`, id: null, itemCode: "", description: "", unit: "", quantity: "1", rate: "" });
const rowsOf = (items: Item[]): ItemRow[] => items.map((i) => ({
  key: `i${seq++}`, id: i.id, itemCode: i.itemCode ?? "", description: i.description, unit: i.unit ?? "", quantity: String(i.quantity), rate: String(i.rate),
}));
const used = (rows: ItemRow[]) => rows.filter((r) => r.id || r.description.trim() || r.rate);
const body = (rows: ItemRow[]) => used(rows).map((r) => ({
  id: r.id, itemCode: r.itemCode || null, description: r.description, unit: r.unit || null, quantity: Number(r.quantity) || 0, rate: r.rate === "" ? null : Number(r.rate),
}));
const total = (rows: ItemRow[]) => rows.reduce((sum, r) => sum + (Number(r.quantity) || 0) * (Number(r.rate) || 0), 0);
const trim = (n: number) => String(Math.round(n * 1e6) / 1e6);
const percentOf = (part: number, whole: number) => (num(whole) === 0 ? "—" : `${(Math.round((num(part) / num(whole)) * 1000) / 10).toLocaleString()}%`);
// "1,200.50" as Excel copies it
const read = (cell: string) => {
  const n = Number(cell.replace(/[,\s]/g, ""));
  return cell.trim() !== "" && Number.isFinite(n) ? n : null;
};
/** Rows copied from a sheet: item, description, unit, quantity, rate. Headings and subtotals without a rate are left out. */
const pastedRows = (text: string): { rows: ItemRow[]; skipped: number } => {
  const rows: ItemRow[] = [];
  let skipped = 0;
  text.split(/\r?\n/).filter((l) => l.trim()).forEach((line) => {
    const [itemCode = "", description = "", unit = "", quantity = "", rate = ""] = line.split("\t").map((c) => c.trim());
    const q = read(quantity);
    const r = read(rate);
    if (!description || q === null || q <= 0 || r === null) skipped++;
    else rows.push({ key: `i${seq++}`, id: null, itemCode, description, unit, quantity: String(q), rate: String(r) });
  });
  return { rows, skipped };
};

const PRINT: ReportColumn<PrintRow>[] = [
  { label: "Description", value: (r) => r.description },
  { label: "Unit", value: (r) => r.unit },
  { label: "Quantity", value: (r) => r.quantity, format: "number", align: "right" },
  { label: "Done so far", value: (r) => r.toDate, format: "number", align: "right" },
  { label: "Work to date", value: (r) => r.amountToDate, format: "money", align: "right" },
  { label: "Claimed before", value: (r) => r.before, format: "money", align: "right" },
  { label: "This claim", value: (r) => r.amount, format: "money", align: "right" },
];

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className={LABEL}>{tx(label)}</span>{children}</label>;
}

/** Lines of the bill or of a variation. */
function ItemEditor({ rows, onChange, negative }: { rows: ItemRow[]; onChange: (rows: ItemRow[]) => void; negative?: boolean }) {
  const [pasting, setPasting] = useState<string | null>(null);
  const set = (key: string, patch: Partial<ItemRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = () => {
    const { rows: read, skipped } = pastedRows(pasting ?? "");
    onChange([...used(rows), ...read]);
    if (skipped) ToasterService.error(`${skipped} ${tx("lines could not be read")}`);
    setPasting(null);
  };
  return (
    <div>
      <div className="overflow-x-auto">
        <table className={TABLE}>
          <thead>
            <tr>{["Item", "Description", "Unit", "Quantity", "Rate", "Amount"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}<th className={TH} aria-label={tx("Actions")} /></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="p-1"><input aria-label={tx("Item")} className={`${INPUT} min-w-20`} maxLength={30} value={r.itemCode} onChange={(e) => set(r.key, { itemCode: e.target.value })} /></td>
                <td className="p-1"><input aria-label={tx("Description")} className={`${INPUT} min-w-56`} maxLength={300} value={r.description} onChange={(e) => set(r.key, { description: e.target.value })} /></td>
                <td className="p-1"><input aria-label={tx("Unit")} className={`${INPUT} min-w-16`} maxLength={20} value={r.unit} onChange={(e) => set(r.key, { unit: e.target.value })} /></td>
                <td className="p-1"><input aria-label={tx("Quantity")} type="number" min="0" step="any" className={`${INPUT} min-w-24 text-end`} value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} /></td>
                <td className="p-1"><input aria-label={tx("Rate")} type="number" min={negative ? undefined : "0"} step="any" className={`${INPUT} min-w-24 text-end`} value={r.rate} onChange={(e) => set(r.key, { rate: e.target.value })} /></td>
                <td className={`${TD} ${END} whitespace-nowrap`}>{money((Number(r.quantity) || 0) * (Number(r.rate) || 0))}</td>
                <td className="p-1 text-end"><button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove")} aria-label={tx("Remove")} onClick={() => onChange(rows.filter((x) => x.key !== r.key))}><Trash2 className="h-4 w-4" /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => onChange([...rows, blank()])}><Plus className="h-4 w-4" /> {tx("Add line")}</button>
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setPasting(pasting === null ? "" : null)}>{tx("Paste from Excel")}</button>
        </div>
        <span className="text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("Total")}: {money(total(rows))}</span>
      </div>
      {pasting !== null && (
        <div className="mt-2 space-y-2">
          <p className={NOTE}>{tx("Columns: item, description, unit, quantity, rate")}</p>
          <textarea aria-label={tx("Paste from Excel")} rows={5} className={INPUT} value={pasting} onChange={(e) => setPasting(e.target.value)} />
          <button type="button" className={SECONDARY_BUTTON} disabled={!pasting.trim()} onClick={add}>{tx("Add these lines")}</button>
        </div>
      )}
    </div>
  );
}

export default function ProjectBilling({ projectId, code, costCodes, onChanged }: {
  projectId: number; code: string; costCodes: { id: number; code: string; name: string }[]; onChanged: () => void;
}) {
  const { access } = useContext(AuthContext);
  const admin = hasPermission(access, "INVOICE:ADMIN");
  const canCreate = hasPermission(access, "INVOICE:CREATE");
  const canUpdate = hasPermission(access, "INVOICE:UPDATE");
  const canDelete = hasPermission(access, "INVOICE:DELETE");
  const canApprove = hasPermission(access, "INVOICE:APPROVE");
  const canExport = useCanExport(MODULES);
  const api = `${INVOICE_API}/projects/${projectId}/billing`;
  const [data, setData] = useState<Billing | null>(null);
  const [terms, setTerms] = useState<Record<keyof Terms, string> | null>(null);
  const [bill, setBill] = useState<ItemRow[] | null>(null);
  const [variation, setVariation] = useState<VariationForm | null>(null);
  const [claim, setClaim] = useState<ClaimForm | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const [openVariation, setOpenVariation] = useState<number | null>(null);
  const [milestone, setMilestone] = useState<MilestoneForm | null>(null);
  const [signing, setSigning] = useState<SignForm | null>(null);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    let current = true;
    axios.get<Billing>(api).then((r) => current && setData(r.data))
      .catch((err) => current && ToasterService.error(apiError(err, tx("Failed to load the project's billing"))));
    return () => {
      current = false;
    };
  }, [api]);
  useEffect(load, [load]);

  const send = async (call: Promise<{ data: Billing }>, done?: () => void, message: string | ((answer: Billing) => string) = "Saved.") => {
    setBusy(true);
    try {
      const r = await call;
      setData(r.data);
      ToasterService.success(tx(typeof message === "string" ? message : message(r.data)));
      done?.();
      onChanged();
    } catch (err) {
      ToasterService.error(apiError(err, tx("Could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  if (!data) return <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div>;
  const { totals, items } = data;
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const milestones = data.milestones ?? [];
  // How far some milestones take each bill item, all together
  const together = (list: Milestone[]) => {
    const sum = new Map<number, number>();
    list.forEach((m) => m.lines.forEach((l) => sum.set(l.billItemId, (sum.get(l.billItemId) ?? 0) + num(l.quantity))));
    return sum;
  };
  const text = (v: number | string | null) => (v === null ? "" : String(v));
  const open = (type: string) => data.claims.some((c) => c.type === type && (c.status === "DRAFT" || c.status === "INVOICED"));

  const saveTerms = () => {
    if (!terms) return;
    const n = (v: string) => (v === "" ? null : Number(v));
    send(axios.put(`${api}/terms`, {
      retentionPercent: n(terms.retentionPercent), retentionLimitPercent: n(terms.retentionLimitPercent), retentionDue: terms.retentionDue || null,
      recoveryPercent: n(terms.recoveryPercent), taxCode: terms.taxCode || null, taxRate: n(terms.taxRate), creditDays: n(terms.creditDays),
    }), () => setTerms(null));
  };
  const saveVariation = () => {
    if (!variation) return;
    const request = {
      title: variation.title, date: variation.date || null, reference: variation.reference || null,
      costCodeId: variation.costCodeId ? Number(variation.costCodeId) : null, costBudget: variation.costBudget === "" ? null : Number(variation.costBudget),
      items: body(variation.rows),
    };
    send(variation.id ? axios.put(`${api}/variations/${variation.id}`, request) : axios.post(`${api}/variations`, request), () => setVariation(null));
  };
  const decide = async (v: Variation, approve: boolean) => {
    if (!await askConfirm(tx(approve ? "Approve this variation? It can't be changed afterwards." : "Reject this variation? It can't be changed afterwards."))) return;
    send(axios.post(`${api}/variations/${v.id}/${approve ? "approve" : "reject"}`, {}));
  };
  const startClaim = (type: string) => {
    setShown(null);
    // As far as the signed milestones go; more can be entered
    const signed = together(milestones.filter((m) => m.status === "SIGNED"));
    setClaim({
      id: null, type, date: todayIso(), amount: type === "RETENTION" ? trim(num(totals.retentionHeld)) : "", notes: "", retention: "", recovery: "",
      done: Object.fromEntries(items.map((i) => [i.id, trim(Math.min(num(i.quantity), Math.max(num(i.quantityBilled), signed.get(i.id) ?? 0)))])),
    });
  };
  const editClaim = (c: Claim) => {
    setShown(null);
    const reached = new Map(c.lines.map((l) => [l.billItemId, l.quantityToDate]));
    setClaim({
      id: c.id, type: c.type, date: c.date, amount: String(c.amount), notes: c.notes ?? "", retention: c.retentionByHand ? String(c.retention) : "",
      recovery: c.recoveryByHand ? String(c.recovery) : "",
      done: Object.fromEntries(items.map((i) => [i.id, trim(num(reached.get(i.id) ?? i.quantityBilled))])),
    });
  };
  const saveClaim = () => {
    if (!claim) return;
    const progress = claim.type === "PROGRESS";
    const request = {
      type: claim.type, date: claim.date || null, notes: claim.notes || null, amount: progress ? null : Number(claim.amount) || 0,
      lines: progress ? items.map((i) => ({ billItemId: i.id, quantityToDate: Number(claim.done[i.id]) || 0 })) : null,
      retention: claim.retention === "" ? null : Number(claim.retention), recovery: claim.recovery === "" ? null : Number(claim.recovery),
    };
    send(claim.id ? axios.put(`${api}/claims/${claim.id}`, request) : axios.post(`${api}/claims`, request), () => setClaim(null));
  };
  const saveMilestone = () => {
    if (!milestone) return;
    const request = {
      title: milestone.title, due: milestone.due || null, note: milestone.note || null,
      lines: items.map((i) => ({ billItemId: i.id, quantity: Number(milestone.parts[i.id]) || 0 })).filter((l) => l.quantity !== 0),
    };
    send(milestone.id ? axios.put(`${api}/milestones/${milestone.id}`, request) : axios.post(`${api}/milestones`, request), () => setMilestone(null));
  };
  const signOff = () => {
    if (!signing) return;
    const before = data.claims.length;
    send(axios.post(`${api}/milestones/${signing.milestone.id}/sign-off`, { signedBy: signing.signedBy, on: signing.on || null, reference: signing.reference || null }),
      () => setSigning(null), (answer) => (answer.claims.length > before ? "Signed off. A progress claim was drafted; check it below." : "Signed off."));
  };
  // What the open form comes to, before it is saved
  const formWork = claim ? items.reduce((sum, i) => sum + (num(i.quantity) ? (num(i.amount) * (Number(claim.done[i.id]) || 0)) / num(i.quantity) : 0) - num(i.amountBilled), 0) : 0;

  const card = (title: string, actions: ReactNode, content: ReactNode) => (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h2 className={CARD_TITLE}>{tx(title)}</h2>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      {content}
    </div>
  );
  const buttons = (save: () => void, close: () => void) => (
    <div className="flex justify-end gap-2">
      <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={close}>{tx("Close")}</button>
      <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{tx("Save")}</button>
    </div>
  );
  const icon = (label: string, Icon: typeof Eye, onClick: () => void, danger = false) => (
    <button type="button" className={danger ? ROW_ICON_BUTTON_DANGER : ROW_ICON_BUTTON} title={tx(label)} aria-label={tx(label)} disabled={busy} onClick={onClick}><Icon className="h-4 w-4" /></button>
  );

  const termsCard = card("Billing terms", admin && !terms && (
    <button type="button" className={SECONDARY_BUTTON} onClick={() => setTerms(Object.fromEntries(Object.entries(data.terms).map(([k, v]) => [k, text(v)])) as Record<keyof Terms, string>)}>
      <Pencil className="h-4 w-4" /> {tx("Edit")}
    </button>
  ), (
    <div className="space-y-3 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {([["retentionPercent", "Retention %", "number"], ["retentionLimitPercent", "Retention at most, % of contract", "number"], ["retentionDue", "Release retention on", "date"],
          ["recoveryPercent", "Advance recovered, % of work", "number"], ["taxCode", "Tax code", "text"], ["taxRate", "Tax rate %", "number"], ["creditDays", "Credit days", "number"],
        ] as [keyof Terms, string, string][]).map(([field, label, type]) => (
          <Labelled key={field} label={label}>
            {terms ? <input type={type} min={type === "number" ? "0" : undefined} step="any" maxLength={30} className={INPUT} value={terms[field]} onChange={(e) => setTerms({ ...terms, [field]: e.target.value })} />
              : <span className="text-sm text-slate-800 dark:text-white">{data.terms[field] === null ? "—" : type === "date" ? dateLabel(String(data.terms[field])) : String(data.terms[field])}</span>}
          </Labelled>
        ))}
      </div>
      <p className={NOTE}>{tx("Tax is charged on what each claim invoices: on an advance with its invoice, on retention when it is released.")}</p>
      {terms && buttons(saveTerms, () => setTerms(null))}
    </div>
  ));

  const itemTable = (list: Item[], billed: boolean) => (
    <div className="overflow-x-auto">
      <table className={TABLE}>
        <thead className="bg-slate-50 dark:bg-[#222222]">
          <tr>
            {["Item", "Description", "Unit"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}
            {["Quantity", "Rate", "Amount", ...(billed ? ["Billed", "Billed %"] : [])].map((h) => <th key={h} className={`${TH} ${END}`}>{tx(h)}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
          {list.map((i) => (
            <tr key={i.id}>
              <td className={TD}>{i.itemCode ?? "—"}</td>
              <td className={TD}>
                {i.description}
                {billed && i.variationId && <span className={`block ${NOTE}`}>{tx("Variation")} {data.variations.find((v) => v.id === i.variationId)?.number}</span>}
              </td>
              <td className={TD}>{i.unit ?? "—"}</td>
              <td className={`${TD} ${END}`}>{qty(i.quantity)}</td>
              <td className={`${TD} ${END}`}>{money(i.rate)}</td>
              <td className={`${TD} ${END}`}>{money(i.amount)}</td>
              {billed && <td className={`${TD} ${END}`}>{money(i.amountBilled)}</td>}
              {billed && <td className={`${TD} ${END}`}>{percentOf(i.amountBilled, i.amount)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const billCard = card("Bill of quantities", canUpdate && !data.locked && !bill && (
    <button type="button" className={SECONDARY_BUTTON} onClick={() => {
      const own = items.filter((i) => !i.variationId);
      setBill(own.length ? rowsOf(own) : [blank()]);
    }}><Pencil className="h-4 w-4" /> {tx("Edit bill")}</button>
  ), bill ? (
    <div className="space-y-3 p-4">
      <ItemEditor rows={bill} onChange={setBill} />
      {buttons(() => send(axios.put(`${api}/items`, body(bill)), () => setBill(null)), () => setBill(null))}
    </div>
  ) : items.length === 0 ? <p className={EMPTY}>{tx("No bill of quantities yet. For a lump sum add one line with quantity 1; it is then billed by percent.")}</p> : (
    <>
      {data.locked && <p className={`px-4 pt-3 ${NOTE}`}>{tx("Work has been claimed; the bill changes by variation orders only.")}</p>}
      {itemTable(items, true)}
    </>
  ));

  const variationCard = card("Variation orders", canCreate && !variation && (
    <button type="button" className={SECONDARY_BUTTON} onClick={() => setVariation({ id: null, title: "", date: todayIso(), reference: "", costCodeId: "", costBudget: "", rows: [blank()] })}>
      <Plus className="h-4 w-4" /> {tx("New variation")}
    </button>
  ), (
    <>
      {variation && (
        <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
          <h3 className={CARD_TITLE}>{tx(variation.id ? "Edit variation" : "New variation")}</h3>
          <div className="grid gap-3 md:grid-cols-5">
            <Labelled label="Title"><input className={INPUT} maxLength={150} value={variation.title} onChange={(e) => setVariation({ ...variation, title: e.target.value })} /></Labelled>
            <Labelled label="Date"><input type="date" className={INPUT} value={variation.date} onChange={(e) => setVariation({ ...variation, date: e.target.value })} /></Labelled>
            <Labelled label="Reference"><input className={INPUT} maxLength={100} value={variation.reference} onChange={(e) => setVariation({ ...variation, reference: e.target.value })} /></Labelled>
            <Labelled label="Cost code">
              <select className={INPUT} value={variation.costCodeId} onChange={(e) => setVariation({ ...variation, costCodeId: e.target.value })}>
                <option value="">{tx("None")}</option>
                {costCodes.filter((c) => c.code !== "BILLING").map((c) => <option key={c.id} value={String(c.id)}>{c.code} · {c.name}</option>)}
              </select>
            </Labelled>
            <Labelled label="Added to the cost budget"><input type="number" step="any" className={INPUT} disabled={!variation.costCodeId} value={variation.costBudget} onChange={(e) => setVariation({ ...variation, costBudget: e.target.value })} /></Labelled>
          </div>
          <ItemEditor rows={variation.rows} negative onChange={(rows) => setVariation({ ...variation, rows })} />
          <p className={NOTE}>{tx("Give a negative rate to work that is left out.")}</p>
          <VariationImpact projectId={projectId} amount={Math.round(total(used(variation.rows)) * 1000) / 1000}
            costCodeId={variation.costCodeId ? Number(variation.costCodeId) : null} costBudget={variation.costBudget === "" ? null : Number(variation.costBudget)} />
          {buttons(saveVariation, () => setVariation(null))}
        </div>
      )}
      {data.variations.length === 0 ? !variation && <p className={EMPTY}>{tx("No variation orders.")}</p> : (
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>{["Variation", "Title", "Date", "Reference"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}<th className={`${TH} ${END}`}>{tx("Amount")}</th><th className={TH}>{tx("Status")}</th><th className={TH} aria-label={tx("Actions")} /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {data.variations.map((v) => (
                <Fragment key={v.id}>
                  <tr>
                    <td className={`${TD} font-medium`}>{v.number}</td>
                    <td className={TD}>{v.title}</td>
                    <td className={TD}>{dateLabel(v.date)}</td>
                    <td className={TD}>{v.reference ?? "—"}</td>
                    <td className={`${TD} ${END}`}>{money(v.amount)}</td>
                    <td className={TD}><Status value={v.status} />{v.decisionNote && <span className={`block ${NOTE}`}>{v.decisionNote}</span>}</td>
                    <td className={`${TD} whitespace-nowrap text-end`}>
                      {icon("Show", Eye, () => setOpenVariation(openVariation === v.id ? null : v.id))}
                      {v.status === "DRAFT" && canUpdate && icon("Edit", Pencil, () => setVariation({
                        id: v.id, title: v.title, date: v.date, reference: v.reference ?? "", costCodeId: text(v.costCodeId), costBudget: text(v.costBudget), rows: rowsOf(v.items),
                      }))}
                      {v.status === "DRAFT" && canApprove && icon("Approve", Check, () => decide(v, true))}
                      {v.status === "DRAFT" && canApprove && icon("Reject", X, () => decide(v, false), true)}
                      {v.status === "DRAFT" && canDelete && icon("Delete", Trash2, async () => await askConfirm(tx("Delete this variation?"), "Delete") && send(axios.delete(`${api}/variations/${v.id}`)), true)}
                    </td>
                  </tr>
                  {openVariation === v.id && (
                    <tr><td colSpan={7} className="space-y-2 bg-slate-50/60 p-2 dark:bg-[#202020]">
                      {itemTable(v.items, false)}
                      {v.status === "DRAFT" && <VariationImpact projectId={projectId} amount={num(v.amount)} costCodeId={v.costCodeId} costBudget={v.costBudget} />}
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  ));

  const milestoneForm = milestone && (() => {
    const others = together(milestones.filter((m) => m.id !== milestone.id));
    const worth = items.reduce((sum, i) => sum + (num(i.quantity) ? (num(i.amount) * (Number(milestone.parts[i.id]) || 0)) / num(i.quantity) : 0), 0);
    return (
      <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
        <h3 className={CARD_TITLE}>{tx(milestone.id ? "Edit milestone" : "New milestone")}</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <Labelled label="Title"><input className={INPUT} maxLength={150} value={milestone.title} onChange={(e) => setMilestone({ ...milestone, title: e.target.value })} /></Labelled>
          <Labelled label="Due"><input type="date" className={INPUT} value={milestone.due} onChange={(e) => setMilestone({ ...milestone, due: e.target.value })} /></Labelled>
          <Labelled label="Notes"><input className={INPUT} maxLength={300} value={milestone.note} onChange={(e) => setMilestone({ ...milestone, note: e.target.value })} /></Labelled>
        </div>
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>{["Description", "Unit"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Quantity", "In other milestones", "This milestone", "This milestone %", "Amount"].map((h) => <th key={h} className={`${TH} ${END}`}>{tx(h)}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {items.map((i) => {
                const part = Number(milestone.parts[i.id]) || 0;
                const set = (value: string) => setMilestone({ ...milestone, parts: { ...milestone.parts, [i.id]: value } });
                return (
                  <tr key={i.id}>
                    <td className={TD}>{[i.itemCode, i.description].filter(Boolean).join(" · ")}</td>
                    <td className={TD}>{i.unit ?? "—"}</td>
                    <td className={`${TD} ${END}`}>{qty(i.quantity)}</td>
                    <td className={`${TD} ${END}`}>{qty(others.get(i.id) ?? 0)}</td>
                    <td className="p-1"><input aria-label={`${tx("This milestone")} ${i.description}`} type="number" min="0" max={trim(num(i.quantity) - (others.get(i.id) ?? 0))} step="any" className={`${INPUT} min-w-24 text-end`} value={milestone.parts[i.id] ?? ""} onChange={(e) => set(e.target.value)} /></td>
                    <td className="p-1"><input aria-label={`${tx("This milestone %")} ${i.description}`} type="number" min="0" max="100" step="any" className={`${INPUT} min-w-20 text-end`}
                      value={(milestone.parts[i.id] ?? "") === "" ? "" : trim(Math.round((part / num(i.quantity)) * 1e6) / 1e4)} onChange={(e) => set(e.target.value === "" ? "" : trim((num(i.quantity) * Number(e.target.value)) / 100))} /></td>
                    <td className={`${TD} ${END}`}>{money((num(i.amount) * part) / num(i.quantity))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-end text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("This milestone")}: {money(worth)}</p>
        {buttons(saveMilestone, () => setMilestone(null))}
      </div>
    );
  })();

  const milestonesCard = card("Milestones", (
    <>
      <button type="button" className={SECONDARY_BUTTON} onClick={() => setRuleOpen(true)}><Zap className="h-4 w-4" /> {milestoneClaimsLabel()}</button>
      {canCreate && !milestone && items.length > 0 && (
        <button type="button" className={SECONDARY_BUTTON} onClick={() => setMilestone({ id: null, title: "", due: "", note: "", parts: {} })}><Plus className="h-4 w-4" /> {tx("New milestone")}</button>
      )}
    </>
  ), (
    <>
      {milestoneForm}
      {signing && (
        <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
          <h3 className={CARD_TITLE}>{tx("Signed off by the customer")}: {signing.milestone.number} · {signing.milestone.title}</h3>
          <div className="grid gap-3 md:grid-cols-3">
            <Labelled label="Who signed for the customer"><input className={INPUT} maxLength={150} value={signing.signedBy} onChange={(e) => setSigning({ ...signing, signedBy: e.target.value })} /></Labelled>
            <Labelled label="Signed on"><input type="date" className={INPUT} min={signing.milestone.doneOn ?? undefined} max={todayIso()} value={signing.on} onChange={(e) => setSigning({ ...signing, on: e.target.value })} /></Labelled>
            <Labelled label="Certificate or letter"><input className={INPUT} maxLength={100} value={signing.reference} onChange={(e) => setSigning({ ...signing, reference: e.target.value })} /></Labelled>
          </div>
          {buttons(signOff, () => setSigning(null))}
        </div>
      )}
      {milestones.length === 0 ? !milestone && <p className={EMPTY}>{tx(items.length ? "No milestones. Add one for each point the customer signs off, with the part of the bill you may claim then."
        : "No bill of quantities yet. For a lump sum add one line with quantity 1; it is then billed by percent.")}</p> : (
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr><th className={TH}>{tx("Milestone")}</th><th className={TH}>{tx("Due")}</th><th className={`${TH} ${END}`}>{tx("Value")}</th><th className={TH}>{tx("Status")}</th><th className={TH}>{tx("Claim")}</th><th className={TH} aria-label={tx("Actions")} /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {milestones.map((m) => (
                <tr key={m.id}>
                  <td className={`${TD} font-medium`}>{m.number} · {m.title}{m.note && <span className={`block font-normal ${NOTE}`}>{m.note}</span>}</td>
                  <td className={TD}>{m.due ? <span className={m.status === "PLANNED" && m.due < todayIso() ? "text-red-600 dark:text-red-400" : ""}>{dateLabel(m.due)}</span> : "—"}</td>
                  <td className={`${TD} ${END}`}>{money(m.amount)}</td>
                  <td className={TD}>
                    <Status value={m.status} />
                    {m.status === "DONE" && m.doneOn && <span className={`block ${NOTE}`}>{tx("done on")} {dateLabel(m.doneOn)}</span>}
                    {m.status === "SIGNED" && <span className={`block ${NOTE}`}>{[m.signedBy, m.signedOn && dateLabel(m.signedOn), m.signReference].filter(Boolean).join(" · ")}</span>}
                  </td>
                  <td className={TD}>{m.claimNumber ?? (m.status === "SIGNED" ? <span className={NOTE}>{tx("not claimed yet")}</span> : "—")}</td>
                  <td className={`${TD} whitespace-nowrap text-end`}>
                    {m.status === "PLANNED" && canUpdate && icon("Mark as done", Check, () => send(axios.put(`${api}/milestones/${m.id}/done`, { done: true })))}
                    {m.status === "PLANNED" && canUpdate && icon("Edit", Pencil, () => setMilestone({
                      id: m.id, title: m.title, due: m.due ?? "", note: m.note ?? "", parts: Object.fromEntries(m.lines.map((l) => [l.billItemId, trim(num(l.quantity))])),
                    }))}
                    {m.status === "PLANNED" && canDelete && icon("Delete", Trash2, async () => await askConfirm(tx("Delete this milestone?"), "Delete") && send(axios.delete(`${api}/milestones/${m.id}`)), true)}
                    {m.status === "DONE" && canApprove && icon("Sign off", PenLine, () => setSigning({ milestone: m, signedBy: "", on: todayIso(), reference: "" }))}
                    {m.status === "DONE" && canUpdate && icon("Not done after all", Undo2, () => send(axios.put(`${api}/milestones/${m.id}/done`, { done: false })))}
                    {m.status === "SIGNED" && m.claimNumber === null && canApprove && icon("Take back the sign-off", Undo2, async () => await askConfirm(tx("Take back the sign-off of this milestone?")) && send(axios.post(`${api}/milestones/${m.id}/take-back`, {})))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <MilestoneClaims open={ruleOpen} canChange={canApprove} onClose={() => { setRuleOpen(false); load(); }} />
    </>
  ));

  const claimForm = claim && (
    <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
      <div className="flex items-center justify-between">
        <h3 className={CARD_TITLE}>{tx(claim.type)}</h3>
        {claim.type === "PROGRESS" && <button type="button" className={SECONDARY_BUTTON} onClick={() => setClaim({ ...claim, done: Object.fromEntries(items.map((i) => [i.id, trim(num(i.quantity))])) })}>{tx("All done")}</button>}
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Labelled label="Date"><input type="date" className={INPUT} value={claim.date} onChange={(e) => setClaim({ ...claim, date: e.target.value })} /></Labelled>
        {claim.type !== "PROGRESS" && <Labelled label="To invoice, before tax"><input type="number" min="0" step="any" className={INPUT} value={claim.amount} onChange={(e) => setClaim({ ...claim, amount: e.target.value })} /></Labelled>}
        {claim.type === "PROGRESS" && <Labelled label="Retention"><input type="number" min="0" step="any" className={INPUT} placeholder={tx("By the terms")} title={tx("Blank = by the billing terms")} value={claim.retention} onChange={(e) => setClaim({ ...claim, retention: e.target.value })} /></Labelled>}
        {claim.type === "PROGRESS" && <Labelled label="Advance recovered"><input type="number" min="0" step="any" className={INPUT} placeholder={tx("By the terms")} title={tx("Blank = by the billing terms")} value={claim.recovery} onChange={(e) => setClaim({ ...claim, recovery: e.target.value })} /></Labelled>}
        <Labelled label="Notes"><input className={INPUT} maxLength={300} value={claim.notes} onChange={(e) => setClaim({ ...claim, notes: e.target.value })} /></Labelled>
      </div>
      {claim.type === "PROGRESS" && (
        <>
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>{["Description", "Unit"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Quantity", "Done so far", "Done %", "Claimed before", "This claim"].map((h) => <th key={h} className={`${TH} ${END}`}>{tx(h)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {items.map((i) => {
                  const done = Number(claim.done[i.id]) || 0;
                  const set = (value: string) => setClaim({ ...claim, done: { ...claim.done, [i.id]: value } });
                  return (
                    <tr key={i.id}>
                      <td className={TD}>{[i.itemCode, i.description].filter(Boolean).join(" · ")}</td>
                      <td className={TD}>{i.unit ?? "—"}</td>
                      <td className={`${TD} ${END}`}>{qty(i.quantity)}</td>
                      <td className="p-1"><input aria-label={`${tx("Done so far")} ${i.description}`} type="number" min="0" max={i.quantity} step="any" className={`${INPUT} min-w-24 text-end`} value={claim.done[i.id] ?? ""} onChange={(e) => set(e.target.value)} /></td>
                      <td className="p-1"><input aria-label={`${tx("Done %")} ${i.description}`} type="number" min="0" max="100" step="any" className={`${INPUT} min-w-20 text-end`}
                        value={claim.done[i.id] === "" ? "" : trim(Math.round((done / num(i.quantity)) * 1e6) / 1e4)} onChange={(e) => set(e.target.value === "" ? "" : trim((num(i.quantity) * Number(e.target.value)) / 100))} /></td>
                      <td className={`${TD} ${END}`}>{money(i.amountBilled)}</td>
                      <td className={`${TD} ${END}`}>{money((num(i.amount) * done) / num(i.quantity) - num(i.amountBilled))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-end text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("This claim")}: {money(formWork)}</p>
        </>
      )}
      {buttons(saveClaim, () => setClaim(null))}
    </div>
  );

  const claimDetail = (c: Claim) => {
    const rows: PrintRow[] = c.lines.map((l) => {
      const i = itemsById.get(l.billItemId);
      return {
        description: i ? [i.itemCode, i.description].filter(Boolean).join(" · ") : `#${l.billItemId}`, unit: i?.unit ?? "", quantity: i ? num(i.quantity) : null,
        toDate: num(l.quantityToDate), amountToDate: num(l.amountToDate), before: num(l.amountToDate) - num(l.amount), amount: num(l.amount),
      };
    });
    return (
      <div className="space-y-3 p-3">
        {canExport && (
          <div className="flex justify-end">
            <ExportButtons modules={MODULES} report={{
              title: `${tx(c.type)} ${c.number} ${code}`, period: { preset: "all", from: "", to: c.date }, columns: PRINT.map((x) => ({ ...x, label: tx(x.label) })), rows,
              totals: { description: tx("Total"), unit: "", quantity: null, toDate: null, amountToDate: num(c.workToDate), before: num(c.workBefore), amount: num(c.work) },
              details: [
                { label: tx("Work"), value: money(c.work) }, { label: tx("Retention"), value: money(c.retention) },
                { label: tx("Advance recovered"), value: money(c.recovery) }, { label: tx("To invoice, before tax"), value: money(c.amount) },
              ],
            }} />
          </div>
        )}
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead><tr>{["Description", "Unit"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Quantity", "Done so far", "Work to date", "Claimed before", "This claim"].map((h) => <th key={h} className={`${TH} ${END}`}>{tx(h)}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {rows.map((r, n) => (
                <tr key={n}>
                  <td className={TD}>{r.description}</td><td className={TD}>{r.unit || "—"}</td>
                  <td className={`${TD} ${END}`}>{r.quantity === null ? "—" : qty(r.quantity)}</td><td className={`${TD} ${END}`}>{qty(r.toDate ?? 0)}</td>
                  <td className={`${TD} ${END}`}>{money(r.amountToDate)}</td><td className={`${TD} ${END}`}>{money(r.before)}</td><td className={`${TD} ${END}`}>{money(r.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const claimsCard = card("Claims", canCreate && !claim && (
    <>
      {!open("ADVANCE") && <button type="button" className={SECONDARY_BUTTON} onClick={() => startClaim("ADVANCE")}>{tx("Invoice an advance")}</button>}
      {!open("RETENTION") && num(totals.retentionHeld) > 0 && <button type="button" className={SECONDARY_BUTTON} onClick={() => startClaim("RETENTION")}>{tx("Release retention")}</button>}
      {!open("PROGRESS") && items.length > 0 && <button type="button" className={PRIMARY_BUTTON} onClick={() => startClaim("PROGRESS")}><Plus className="h-4 w-4" /> {tx("New progress claim")}</button>}
    </>
  ), (
    <>
      {claimForm}
      {data.claims.length === 0 ? !claim && <p className={EMPTY}>{tx("No claims yet.")}</p> : (
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tx("Claim")}</th><th className={TH}>{tx("Date")}</th>
                {["Work", "Retention", "Recovery", "Net"].map((h) => <th key={h} className={`${TH} ${END}`}>{tx(h)}</th>)}
                <th className={TH}>{tx("Status")}</th><th className={TH}>{tx("Invoice")}</th><th className={TH} aria-label={tx("Actions")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {data.claims.map((c) => {
                const progress = c.type === "PROGRESS";
                return (
                  <Fragment key={c.id}>
                    <tr className={c.status === "CANCELLED" ? "opacity-60" : ""}>
                      <td className={`${TD} font-medium`}>{c.number} · {tx(c.type)}{c.notes && <span className={`block font-normal ${NOTE}`}>{c.notes}</span>}</td>
                      <td className={TD}>{dateLabel(c.date)}</td>
                      <td className={`${TD} ${END}`}>{progress ? money(c.work) : "—"}</td>
                      <td className={`${TD} ${END}`}>{progress ? money(c.retention) : "—"}</td>
                      <td className={`${TD} ${END}`}>{progress ? money(c.recovery) : "—"}</td>
                      <td className={`${TD} ${END} font-semibold`}>{money(c.amount)}</td>
                      <td className={TD}><Status value={c.status} />{c.byRule && c.status === "DRAFT" && <span className="mt-1 block"><DraftedByRule /></span>}</td>
                      <td className={TD}>{c.invoiceId ? <Link className="text-cyan-700 hover:underline dark:text-cyan-400" to={`/invoices?invoiceId=${c.invoiceId}`}>{c.invoiceNumber}</Link> : "—"}</td>
                      <td className={`${TD} whitespace-nowrap text-end`}>
                        {progress && icon("Show", Eye, () => setShown(shown === c.id ? null : c.id))}
                        {c.status === "DRAFT" && canUpdate && icon("Edit", Pencil, () => editClaim(c))}
                        {c.status === "DRAFT" && canCreate && icon("Make invoice", FileText, () => send(axios.post(`${api}/claims/${c.id}/invoice`, {}), undefined, "Draft invoice made. Check and issue it on Invoices."))}
                        {c.status === "DRAFT" && canDelete && icon("Delete", Trash2, async () => await askConfirm(tx("Delete this claim?"), "Delete") && send(axios.delete(`${api}/claims/${c.id}`)), true)}
                      </td>
                    </tr>
                    {shown === c.id && <tr><td colSpan={9} className="bg-slate-50/60 dark:bg-[#202020]">{claimDetail(c)}</td></tr>}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  ));

  const retentionLate = data.terms.retentionDue !== null && data.terms.retentionDue <= todayIso() && num(totals.retentionHeld) > 0;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <TotalCard label={tx("Contract")} value={money(totals.contract)} hint={num(totals.variations) ? `${money(totals.variations)} ${tx("approved variations")}` : undefined} />
        <TotalCard label={tx("Revised contract")} value={money(totals.revised)} tone="cyan" />
        <TotalCard label={tx("Work claimed")} value={money(totals.work)} hint={`${percentOf(totals.work, totals.revised)} ${tx("of the contract")}`} />
        <TotalCard label={tx("Retention held")} value={money(totals.retentionHeld)} tone={retentionLate ? "red" : "slate"} hint={data.terms.retentionDue ? `${tx("Retention due")} ${dateLabel(data.terms.retentionDue)}` : undefined} />
        <TotalCard label={tx("Advance to recover")} value={money(totals.advanceLeft)} />
      </div>
      {milestonesCard}
      {claimsCard}
      {variationCard}
      {billCard}
      {termsCard}
    </>
  );
}
