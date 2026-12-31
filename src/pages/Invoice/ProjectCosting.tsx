// Project costing (PRJ-3, backlog 9.3.5): hours, subcontractors, a project's profit, and where all projects stand.
import { Fragment, ReactNode, useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { Eye, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatMoney, todayIso } from "../../company/format";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import { ExportButtons, ReportColumn, TotalCard, num, useCanExport } from "../reports/center/reportKit";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

import { language, t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

const MODULES = ["INVOICE"];
const API = `${INVOICE_API}/projects`;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 disabled:text-slate-400 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const THE = `${TH} text-end`;
const CELL = "px-3 py-2 text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const CELL_END = `${CELL} text-end whitespace-nowrap`;
const TDE = `${CELL_END} ${PLAIN}`;
const EMPTY = "px-3 py-6 text-center text-sm text-slate-400";
const TABLE = "min-w-full divide-y divide-slate-100 dark:divide-gray-800";
const THEAD = "bg-slate-50 dark:bg-[#222222]";
const TBODY = "divide-y divide-slate-100 dark:divide-gray-800";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";
const RED = "text-red-600 dark:text-red-400";
const LINK = "text-cyan-700 hover:underline dark:text-cyan-400";

const AR: Record<string, string> = {
  "Hours": "الساعات",
  "Labour cost": "تكلفة العمالة",
  "Hours worked": "ساعات العمل",
  "Add hours": "إضافة ساعات",
  "No hours yet.": "لا توجد ساعات بعد.",
  "The latest 500 are listed.": "تُعرض أحدث 500.",
  "Hours are charged to the project at the rate given. Salaries stay as they are: the other side goes to Labour charged to projects.":
    "تُحمَّل الساعات على المشروع بالسعر المدخل. وتبقى الرواتب كما هي: يذهب الطرف الآخر إلى «عمالة محملة على المشاريع».",
  "Enter who worked, the cost code, hours and rate on every line.": "أدخل من عمل وبند التكلفة والساعات والسعر في كل سطر.",
  "Remove these hours? Their posting is reversed.": "إزالة هذه الساعات؟ يُعكس قيدها.",
  "Date": "التاريخ",
  "Worker or crew": "العامل أو الفريق",
  "Cost code": "بند التكلفة",
  "Choose": "اختر",
  "Rate": "السعر",
  "Amount": "المبلغ",
  "Notes": "ملاحظات",
  "Add line": "إضافة سطر",
  "Remove": "إزالة",
  "Subcontracts": "عقود الباطن",
  "Agreed": "المتفق عليه",
  "Work billed": "الأعمال المفوترة",
  "Left to bill": "المتبقي للفوترة",
  "Retention held": "المحتجزات القائمة",
  "New subcontract": "عقد باطن جديد",
  "Edit subcontract": "تعديل عقد الباطن",
  "No subcontracts yet.": "لا توجد عقود باطن بعد.",
  "Subcontractor": "مقاول الباطن",
  "Vendors could not be read; they need the Product Catalogue View right.": "تعذّر تحميل الموردين؛ يلزم حق عرض كتالوج المنتجات.",
  "Work": "الأعمال",
  "Agreed value, before tax": "القيمة المتفق عليها قبل الضريبة",
  "Retention %": "نسبة المحتجزات %",
  "Release retention on": "تاريخ رد المحتجزات",
  "Closed": "مغلق",
  "No more work is expected": "لا أعمال متبقية",
  "Bill for work": "فاتورة أعمال",
  "Release retention": "رد المحتجزات",
  "Their bill number": "رقم فاتورتهم",
  "Due date": "تاريخ الاستحقاق",
  "Work done, before tax": "الأعمال المنجزة قبل الضريبة",
  "Retention": "المحتجزات",
  "By the subcontract": "حسب العقد",
  "Amount, before tax": "المبلغ قبل الضريبة",
  "Tax on the bill": "ضريبة الفاتورة",
  "Make the bill": "إنشاء الفاتورة",
  "Bill made. Pay it on Vendor Payments.": "أُنشئت الفاتورة. ادفعها في «مدفوعات الموردين».",
  "Bill": "الفاتورة",
  "Net": "الصافي",
  "Tax": "الضريبة",
  "Retention released": "محتجزات مردودة",
  "Cancelled": "ملغاة",
  "No bills yet.": "لا توجد فواتير بعد.",
  "Retention due": "موعد رد المحتجزات",
  "Cancel a wrong bill on": "ألغِ الفاتورة الخاطئة في",
  "Vendor Bills": "فواتير الموردين",
  "From": "من",
  "To": "إلى",
  "Income": "الإيراد",
  "Cost": "التكلفة",
  "Profit": "الربح",
  "Account": "الحساب",
  "Total income": "إجمالي الإيراد",
  "Total cost": "إجمالي التكلفة",
  "Nothing posted in this period.": "لا شيء مرحّل في هذه الفترة.",
  "Project profit": "ربح المشروع",
  "Profit and WIP": "الربح والأعمال الجارية",
  "Up to": "حتى تاريخ",
  "Project": "المشروع",
  "Contract": "العقد",
  "Expected cost": "التكلفة المتوقعة",
  "Expected profit": "الربح المتوقع",
  "Committed": "ملتزم به",
  "Done %": "المنجز %",
  "Earned": "المكتسب",
  "Billed": "المفوتر",
  "Earned, not billed": "مكتسب غير مفوتر",
  "Billed ahead": "مفوتر مقدمًا",
  "Earned profit": "الربح المكتسب",
  "Expected losses": "خسائر متوقعة",
  "projects": "مشاريع",
  "Show closed": "إظهار المغلقة",
  "No projects.": "لا توجد مشاريع.",
  "Done is the cost so far of the expected cost: per cost code the larger of its budget and its cost with what is agreed with subcontractors. Earned is that share of the contract with approved variations. Contracts, budgets and agreements are today's. Nothing here is posted.":
    "المنجز هو التكلفة حتى الآن من التكلفة المتوقعة: لكل بند الأكبر من موازنته وتكلفته مع المتفق عليه مع مقاولي الباطن. والمكتسب حصته من العقد مع أوامر التغيير المعتمدة. والعقود والموازنات والاتفاقات هي الحالية. ولا يُرحَّل شيء من هنا.",
  "Total": "الإجمالي",
  "Show": "عرض",
  "Edit": "تعديل",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Actions": "الإجراءات",
  "Loading...": "جارٍ التحميل...",
  "Saved.": "تم الحفظ.",
  "Could not be saved": "تعذّر الحفظ",
  "Could not be loaded": "تعذّر التحميل",
};
const tx = (text: string) => (language() === "ar" && AR[text]) || t(text);

export interface CostCodeOption { id: number; code: string; name: string; active: boolean }
interface HoursRow { id: number; costCodeId: number; date: string; worker: string; hours: number; rate: number; amount: number; notes: string | null }
interface LabourData { entries: HoursRow[]; hours: number; amount: number }
interface SubBill {
  id: number; type: string; date: string; work: number; retention: number; amount: number; tax: number; billId: number | null; billNumber: string;
  cancelled: boolean;
}
interface Subcontract {
  id: number; number: number; vendorId: number; vendorName: string; costCodeId: number; title: string; value: number; retentionPercent: number | null;
  retentionDue: string | null; closed: boolean; work: number; left: number; retentionHeld: number; bills: SubBill[];
}
interface ProfitLine { costCodeId: number; costCode: string; name: string; category: string; accountCode: string; accountName: string; accountType: string; amount: number }
interface ProfitData { income: number; cost: number; profit: number; lines: ProfitLine[] }
interface Wip {
  id: number; code: string; name: string; customerName: string | null; status: string; contract: number | null; expectedCost: number;
  expectedProfit: number | null; cost: number; committed: number; percent: number | null; earned: number | null; billed: number;
  unbilled: number | null; earnedProfit: number | null;
}
interface Vendor { id: number; name: string; active?: boolean }
type Entry = { key: string; date: string; worker: string; costCodeId: string; hours: string; rate: string; notes: string };
type SubForm = { id: number | null; vendorId: string; vendorName: string; costCodeId: string; title: string; value: string; retentionPercent: string; retentionDue: string; closed: boolean };
type BillForm = { subcontractId: number; type: "WORK" | "RETENTION"; billNumber: string; date: string; dueDate: string; work: string; retention: string; amount: string; tax: string };

let seq = 0;
const money = (value: number | null | undefined) => (value === null || value === undefined ? "—" : formatMoney(num(value)));
const plain = (value: number) => num(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
const open = (codes: CostCodeOption[]) => codes.filter((c) => c.code !== "BILLING");
const codeLabel = (codes: CostCodeOption[], id: number) => {
  const c = codes.find((x) => x.id === id);
  return c ? `${c.code} · ${c.name}` : `#${id}`;
};
const failed = (err: unknown, text = "Could not be saved") => ToasterService.error(apiError(err, tx(text)));

/** Loads what a tab shows; `set` puts in what a save answered. */
function useLoaded<T>(url: string) {
  const [data, set] = useState<T | null>(null);
  useEffect(() => {
    let current = true;
    set(null);
    axios.get<T>(url).then((r) => current && set(r.data)).catch((err) => current && failed(err, "Could not be loaded"));
    return () => {
      current = false;
    };
  }, [url]);
  return [data, set] as const;
}

const Labelled = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className={LABEL}>{tx(label)}</span>{children}</label>
);
const CardHead = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
    <h2 className={CARD_TITLE}>{tx(title)}</h2>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
const Buttons = ({ busy, onSave, onClose, label = "Save" }: { busy: boolean; onSave: () => void; onClose: () => void; label?: string }) => (
  <div className="flex justify-end gap-2">
    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={onClose}>{tx("Close")}</button>
    <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={onSave}>{tx(label)}</button>
  </div>
);
const CodeSelect = ({ codes, value, onChange, label }: { codes: CostCodeOption[]; value: string; onChange: (id: string) => void; label?: string }) => (
  <select aria-label={label} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
    <option value="">{tx("Choose")}</option>
    {open(codes).filter((c) => c.active || String(c.id) === value).map((c) => <option key={c.id} value={String(c.id)}>{c.code} · {c.name}</option>)}
  </select>
);

const blankEntry = (last?: Entry): Entry => ({ key: `h${seq++}`, date: last?.date ?? todayIso(), worker: "", costCodeId: last?.costCodeId ?? "", hours: "", rate: last?.rate ?? "", notes: "" });

const HOUR_COLUMNS: ReportColumn<HoursRow & { code: string }>[] = [
  { label: "Date", value: (r) => r.date },
  { label: "Worker or crew", value: (r) => r.worker },
  { label: "Cost code", value: (r) => r.code },
  { label: "Hours", value: (r) => r.hours, format: "number", align: "right" },
  { label: "Rate", value: (r) => r.rate, format: "money", align: "right" },
  { label: "Amount", value: (r) => r.amount, format: "money", align: "right" },
  { label: "Notes", value: (r) => r.notes ?? "" },
];

export function ProjectLabour({ projectId, code, costCodes, onChanged }: { projectId: number; code: string; costCodes: CostCodeOption[]; onChanged: () => void }) {
  const { access } = useContext(AuthContext);
  const canCreate = hasPermission(access, "INVOICE:CREATE");
  const canDelete = hasPermission(access, "INVOICE:DELETE");
  const canExport = useCanExport(MODULES);
  const url = `${API}/${projectId}/labour`;
  const [data, setData] = useLoaded<LabourData>(url);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (call: Promise<{ data: LabourData }>, done?: () => void) => {
    setBusy(true);
    try {
      setData((await call).data);
      ToasterService.success(tx("Saved."));
      done?.();
      onChanged();
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    const given = (entries ?? []).filter((e) => e.worker.trim() || e.hours);
    if (given.length === 0 || given.some((e) => !e.worker.trim() || !e.costCodeId || !(Number(e.hours) > 0) || !(Number(e.rate) > 0))) {
      return ToasterService.error(tx("Enter who worked, the cost code, hours and rate on every line."));
    }
    send(axios.post(url, given.map((e) => ({
      date: e.date || null, worker: e.worker, costCodeId: Number(e.costCodeId), hours: Number(e.hours), rate: Number(e.rate), notes: e.notes || null,
    }))), () => setEntries(null));
  };
  if (!data) return <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div>;
  const set = (key: string, patch: Partial<Entry>) => setEntries((list) => (list ?? []).map((e) => (e.key === key ? { ...e, ...patch } : e)));
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <TotalCard label={tx("Hours worked")} value={plain(data.hours)} />
        <TotalCard label={tx("Labour cost")} value={money(data.amount)} tone="cyan" />
      </div>
      <div className={`${CARD} overflow-hidden`}>
        <CardHead title="Hours">
          {canExport && data.entries.length > 0 && (
            <ExportButtons modules={MODULES} report={{
              title: `${tx("Hours")} ${code}`, period: { preset: "all", from: "", to: "" }, columns: HOUR_COLUMNS.map((c) => ({ ...c, label: tx(c.label) })),
              rows: data.entries.map((e) => ({ ...e, code: codeLabel(costCodes, e.costCodeId) })),
            }} />
          )}
          {canCreate && !entries && <button type="button" className={PRIMARY_BUTTON} onClick={() => setEntries([blankEntry()])}><Plus className="h-4 w-4" /> {tx("Add hours")}</button>}
        </CardHead>
        {entries && (
          <div className="space-y-3 border-b border-slate-100 p-4 dark:border-gray-800">
            <div className="overflow-x-auto">
              <table className={TABLE}>
                <thead><tr>{["Date", "Worker or crew", "Cost code", "Hours", "Rate", "Amount", "Notes"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}<th aria-label={tx("Actions")} /></tr></thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.key}>
                      <td className="p-1"><input aria-label={tx("Date")} type="date" max={todayIso()} className={INPUT} value={e.date} onChange={(x) => set(e.key, { date: x.target.value })} /></td>
                      <td className="p-1"><input aria-label={tx("Worker or crew")} maxLength={100} className={`${INPUT} min-w-36`} value={e.worker} onChange={(x) => set(e.key, { worker: x.target.value })} /></td>
                      <td className="p-1"><CodeSelect label={tx("Cost code")} codes={costCodes} value={e.costCodeId} onChange={(id) => set(e.key, { costCodeId: id })} /></td>
                      <td className="p-1"><input aria-label={tx("Hours")} type="number" min="0" step="any" className={`${INPUT} min-w-20 text-end`} value={e.hours} onChange={(x) => set(e.key, { hours: x.target.value })} /></td>
                      <td className="p-1"><input aria-label={tx("Rate")} type="number" min="0" step="any" className={`${INPUT} min-w-24 text-end`} value={e.rate} onChange={(x) => set(e.key, { rate: x.target.value })} /></td>
                      <td className={TDE}>{money((Number(e.hours) || 0) * (Number(e.rate) || 0))}</td>
                      <td className="p-1"><input aria-label={tx("Notes")} maxLength={300} className={`${INPUT} min-w-28`} value={e.notes} onChange={(x) => set(e.key, { notes: x.target.value })} /></td>
                      <td className="p-1"><button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove")} aria-label={tx("Remove")} onClick={() => setEntries(entries.filter((x) => x.key !== e.key))}><Trash2 className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setEntries([...entries, blankEntry(entries[entries.length - 1])])}><Plus className="h-4 w-4" /> {tx("Add line")}</button>
            <p className={NOTE}>{tx("Hours are charged to the project at the rate given. Salaries stay as they are: the other side goes to Labour charged to projects.")}</p>
            <Buttons busy={busy} onSave={save} onClose={() => setEntries(null)} />
          </div>
        )}
        {data.entries.length === 0 ? !entries && <p className={EMPTY}>{tx("No hours yet.")}</p> : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead className={THEAD}><tr>{["Date", "Worker or crew", "Cost code"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Hours", "Rate", "Amount"].map((h) => <th key={h} className={THE}>{tx(h)}</th>)}<th className={TH}>{tx("Notes")}</th><th aria-label={tx("Actions")} /></tr></thead>
              <tbody className={TBODY}>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td className={TD}>{dateLabel(e.date)}</td><td className={TD}>{e.worker}</td><td className={TD}>{codeLabel(costCodes, e.costCodeId)}</td>
                    <td className={TDE}>{plain(e.hours)}</td><td className={TDE}>{money(e.rate)}</td><td className={TDE}>{money(e.amount)}</td><td className={TD}>{e.notes ?? "—"}</td>
                    <td className={TDE}>{canDelete && <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove")} aria-label={tx("Remove")} disabled={busy}
                      onClick={async () => await askConfirm(tx("Remove these hours? Their posting is reversed."), "Remove") && send(axios.delete(`${url}/${e.id}`))}><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.entries.length >= 500 && <p className={`px-4 py-3 ${NOTE}`}>{tx("The latest 500 are listed.")}</p>}
          </div>
        )}
      </div>
    </>
  );
}

export function ProjectSubcontracts({ projectId, costCodes, onChanged }: { projectId: number; costCodes: CostCodeOption[]; onChanged: () => void }) {
  const { access } = useContext(AuthContext);
  const canCreate = hasPermission(access, "INVOICE:CREATE");
  const canAgree = hasPermission(access, "INVOICE:APPROVE");
  const url = `${API}/${projectId}/subcontracts`;
  const [data, setData] = useLoaded<Subcontract[]>(url);
  const [vendors, setVendors] = useState<Vendor[] | null>(null);
  const [form, setForm] = useState<SubForm | null>(null);
  const [bill, setBill] = useState<BillForm | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    axios.get<Vendor[]>("/v1/api/common/vendors", { skipSessionExpiredHandling: true } as object).then((r) => setVendors(Array.isArray(r.data) ? r.data : [])).catch(() => setVendors([]));
  }, []);

  const send = async (call: Promise<{ data: Subcontract[] }>, done: () => void, message = "Saved.") => {
    setBusy(true);
    try {
      setData((await call).data);
      ToasterService.success(tx(message));
      done();
      onChanged();
    } catch (err) {
      failed(err);
    } finally {
      setBusy(false);
    }
  };
  if (!data) return <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div>;
  const sum = (pick: (s: Subcontract) => number) => data.reduce((total, s) => total + num(pick(s)), 0);
  const save = () => {
    if (!form) return;
    const request = {
      vendorId: form.vendorId ? Number(form.vendorId) : null, costCodeId: form.costCodeId ? Number(form.costCodeId) : null, title: form.title,
      value: form.value === "" ? null : Number(form.value), retentionPercent: form.retentionPercent === "" ? null : Number(form.retentionPercent),
      retentionDue: form.retentionDue || null, closed: form.closed,
    };
    send(form.id ? axios.put(`${url}/${form.id}`, request) : axios.post(url, request), () => setForm(null));
  };
  const saveBill = () => {
    if (!bill) return;
    const work = bill.type === "WORK";
    send(axios.post(`${url}/${bill.subcontractId}/bills`, {
      type: bill.type, billNumber: bill.billNumber, date: bill.date || null, dueDate: bill.dueDate || null, work: work ? Number(bill.work) || 0 : null,
      retention: work && bill.retention !== "" ? Number(bill.retention) : null, amount: work ? null : Number(bill.amount) || 0, tax: bill.tax === "" ? null : Number(bill.tax),
    }), () => setBill(null), "Bill made. Pay it on Vendor Payments.");
  };
  const startBill = (s: Subcontract, type: "WORK" | "RETENTION") => setBill({
    subcontractId: s.id, type, billNumber: "", date: todayIso(), dueDate: "", work: "", retention: "", amount: type === "RETENTION" ? String(s.retentionHeld) : "", tax: "",
  });
  const billed = bill && data.find((s) => s.id === bill.subcontractId);
  const icon = (label: string, Icon: typeof Eye, onClick: () => void) => (
    <button type="button" className={ROW_ICON_BUTTON} title={tx(label)} aria-label={tx(label)} onClick={onClick}><Icon className="h-4 w-4" /></button>
  );
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <TotalCard label={tx("Agreed")} value={money(sum((s) => s.value))} />
        <TotalCard label={tx("Work billed")} value={money(sum((s) => s.work))} tone="cyan" />
        <TotalCard label={tx("Left to bill")} value={money(sum((s) => (s.closed ? 0 : s.left)))} />
        <TotalCard label={tx("Retention held")} value={money(sum((s) => s.retentionHeld))} />
      </div>
      {form && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tx(form.id ? "Edit subcontract" : "New subcontract")}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Labelled label="Subcontractor">
              <select className={INPUT} disabled={form.id !== null} value={form.vendorId} onChange={(e) => setForm({ ...form, vendorId: e.target.value })}>
                <option value="">{tx("Choose")}</option>
                {form.id !== null && <option value={form.vendorId}>{form.vendorName}</option>}
                {form.id === null && (vendors ?? []).filter((v) => v.active !== false).map((v) => <option key={v.id} value={String(v.id)}>{v.name}</option>)}
              </select>
            </Labelled>
            <Labelled label="Work"><input className={INPUT} maxLength={150} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Labelled>
            <Labelled label="Cost code"><CodeSelect codes={costCodes} value={form.costCodeId} onChange={(id) => setForm({ ...form, costCodeId: id })} /></Labelled>
            <Labelled label="Agreed value, before tax"><input type="number" min="0" step="any" className={INPUT} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Labelled>
            <Labelled label="Retention %"><input type="number" min="0" max="99" step="any" className={INPUT} value={form.retentionPercent} onChange={(e) => setForm({ ...form, retentionPercent: e.target.value })} /></Labelled>
            <Labelled label="Release retention on"><input type="date" className={INPUT} value={form.retentionDue} onChange={(e) => setForm({ ...form, retentionDue: e.target.value })} /></Labelled>
          </div>
          {form.id === null && vendors?.length === 0 && <p className={NOTE}>{tx("Vendors could not be read; they need the Product Catalogue View right.")}</p>}
          {form.id !== null && <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={form.closed} onChange={(e) => setForm({ ...form, closed: e.target.checked })} /> {tx("Closed")} · {tx("No more work is expected")}</label>}
          <Buttons busy={busy} onSave={save} onClose={() => setForm(null)} />
        </div>
      )}
      {bill && billed && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tx(bill.type === "WORK" ? "Bill for work" : "Release retention")} · {billed.vendorName} · {billed.title}</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Labelled label="Their bill number"><input className={INPUT} maxLength={100} value={bill.billNumber} onChange={(e) => setBill({ ...bill, billNumber: e.target.value })} /></Labelled>
            <Labelled label="Date"><input type="date" max={todayIso()} className={INPUT} value={bill.date} onChange={(e) => setBill({ ...bill, date: e.target.value })} /></Labelled>
            <Labelled label="Due date"><input type="date" min={bill.date} className={INPUT} value={bill.dueDate} onChange={(e) => setBill({ ...bill, dueDate: e.target.value })} /></Labelled>
            {bill.type === "WORK" ? (
              <>
                <Labelled label="Work done, before tax"><input type="number" min="0" max={billed.left} step="any" className={INPUT} value={bill.work} onChange={(e) => setBill({ ...bill, work: e.target.value })} /></Labelled>
                <Labelled label="Retention"><input type="number" min="0" step="any" className={INPUT} placeholder={tx("By the subcontract")} value={bill.retention} onChange={(e) => setBill({ ...bill, retention: e.target.value })} /></Labelled>
              </>
            ) : <Labelled label="Amount, before tax"><input type="number" min="0" max={billed.retentionHeld} step="any" className={INPUT} value={bill.amount} onChange={(e) => setBill({ ...bill, amount: e.target.value })} /></Labelled>}
            <Labelled label="Tax on the bill"><input type="number" min="0" step="any" className={INPUT} value={bill.tax} onChange={(e) => setBill({ ...bill, tax: e.target.value })} /></Labelled>
          </div>
          <Buttons busy={busy} label="Make the bill" onSave={saveBill} onClose={() => setBill(null)} />
        </div>
      )}
      <div className={`${CARD} overflow-hidden`}>
        <CardHead title="Subcontracts">
          {canAgree && !form && <button type="button" className={PRIMARY_BUTTON} onClick={() => {
            setBill(null);
            setForm({ id: null, vendorId: "", vendorName: "", costCodeId: "", title: "", value: "", retentionPercent: "", retentionDue: "", closed: false });
          }}><Plus className="h-4 w-4" /> {tx("New subcontract")}</button>}
        </CardHead>
        {data.length === 0 ? <p className={EMPTY}>{tx("No subcontracts yet.")}</p> : (
          <div className="overflow-x-auto">
            <table className={TABLE}>
              <thead className={THEAD}><tr>{["Subcontractor", "Work", "Cost code"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Agreed", "Work billed", "Left to bill", "Retention held"].map((h) => <th key={h} className={THE}>{tx(h)}</th>)}<th aria-label={tx("Actions")} /></tr></thead>
              <tbody className={TBODY}>
                {data.map((s) => (
                  <Fragment key={s.id}>
                    <tr className={s.closed ? "opacity-70" : ""}>
                      <td className={`${TD} font-medium`}>{s.number} · {s.vendorName}{s.closed && <span className={`block font-normal ${NOTE}`}>{tx("Closed")}</span>}</td>
                      <td className={TD}>{s.title}</td><td className={TD}>{codeLabel(costCodes, s.costCodeId)}</td>
                      <td className={TDE}>{money(s.value)}</td><td className={TDE}>{money(s.work)}</td><td className={TDE}>{money(s.left)}</td>
                      <td className={TDE}>{money(s.retentionHeld)}{s.retentionDue && num(s.retentionHeld) > 0 && (
                        <span className={`block text-xs ${s.retentionDue <= todayIso() ? RED : "text-slate-500 dark:text-gray-400"}`}>{tx("Retention due")} {dateLabel(s.retentionDue)}</span>)}</td>
                      <td className={TDE}>
                        {icon("Show", Eye, () => setShown(shown === s.id ? null : s.id))}
                        {canAgree && icon("Edit", Pencil, () => {
                          setBill(null);
                          setForm({ id: s.id, vendorId: String(s.vendorId), vendorName: s.vendorName, costCodeId: String(s.costCodeId), title: s.title, value: String(s.value), retentionPercent: s.retentionPercent === null ? "" : String(s.retentionPercent), retentionDue: s.retentionDue ?? "", closed: s.closed });
                        })}
                        {canCreate && !s.closed && num(s.left) > 0 && icon("Bill for work", FileText, () => {
                          setForm(null);
                          startBill(s, "WORK");
                        })}
                        {canCreate && num(s.retentionHeld) > 0 && <button type="button" className={`${LINK} px-1 text-xs`} onClick={() => {
                          setForm(null);
                          startBill(s, "RETENTION");
                        }}>{tx("Release retention")}</button>}
                      </td>
                    </tr>
                    {shown === s.id && (
                      <tr><td colSpan={8} className="bg-slate-50/60 p-2 dark:bg-[#202020]">
                        {s.bills.length === 0 ? <p className={EMPTY}>{tx("No bills yet.")}</p> : (
                          <table className={TABLE}>
                            <thead><tr>{["Date", "Bill"].map((h) => <th key={h} className={TH}>{tx(h)}</th>)}{["Work", "Retention", "Net", "Tax"].map((h) => <th key={h} className={THE}>{tx(h)}</th>)}</tr></thead>
                            <tbody className={TBODY}>
                              {s.bills.map((b) => (
                                <tr key={b.id} className={b.cancelled ? "opacity-60" : ""}>
                                  <td className={TD}>{dateLabel(b.date)}</td>
                                  <td className={TD}>{b.billNumber}{b.type === "RETENTION" && <span className={`block ${NOTE}`}>{tx("Retention released")}</span>}{b.cancelled && <span className={`block text-xs ${RED}`}>{tx("Cancelled")}</span>}</td>
                                  <td className={TDE}>{b.type === "WORK" ? money(b.work) : "—"}</td><td className={TDE}>{b.type === "WORK" ? money(b.retention) : "—"}</td>
                                  <td className={TDE}>{money(b.amount)}</td><td className={TDE}>{money(b.tax)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                        <p className={`px-3 py-2 ${NOTE}`}>{tx("Cancel a wrong bill on")} <Link className={LINK} to="/purchaseInvoices">{tx("Vendor Bills")}</Link>.</p>
                      </td></tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

const PROFIT_COLUMNS: ReportColumn<ProfitLine>[] = [
  { label: "Account", value: (r) => `${r.accountCode} ${r.accountName}` },
  { label: "Cost code", value: (r) => `${r.costCode} · ${r.name}` },
  { label: "Income", value: (r) => (r.accountType === "INCOME" ? r.amount : null), format: "money", align: "right" },
  { label: "Cost", value: (r) => (r.accountType === "INCOME" ? null : r.amount), format: "money", align: "right" },
];

export function ProjectProfit({ projectId, code, to: upTo }: { projectId: number; code: string; to: string }) {
  const canExport = useCanExport(MODULES);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(upTo);
  const query = new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString();
  const wrong = Boolean(from && to && to < from);
  const [data] = useLoaded<ProfitData>(`${API}/${projectId}/profit${query && !wrong ? `?${query}` : ""}`);
  const section = (title: string, totalLabel: string, lines: ProfitLine[], total: number) => lines.length > 0 && (
    <>
      <tr className={THEAD}><td colSpan={3} className={`${TD} font-semibold`}>{tx(title)}</td></tr>
      {lines.map((l) => (
        <tr key={`${l.costCodeId}-${l.accountCode}`}>
          <td className={TD}>{l.accountCode} {l.accountName}</td><td className={TD}>{l.costCode} · {l.name}</td><td className={TDE}>{money(l.amount)}</td>
        </tr>
      ))}
      <tr><td colSpan={2} className={`${TD} font-semibold`}>{tx(totalLabel)}</td><td className={`${TDE} font-semibold`}>{money(total)}</td></tr>
    </>
  );
  return (
    <>
      <div className={`${CARD} flex flex-wrap items-end gap-3 p-4`}>
        <Labelled label="From"><input type="date" className={INPUT} value={from} onChange={(e) => setFrom(e.target.value)} /></Labelled>
        <Labelled label="To"><input type="date" min={from} className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} /></Labelled>
        {canExport && data && data.lines.length > 0 && (
          <ExportButtons modules={MODULES} report={{
            title: `${tx("Project profit")} ${code}`, period: { preset: "all", from, to }, columns: PROFIT_COLUMNS.map((c) => ({ ...c, label: tx(c.label) })), rows: data.lines,
            details: [{ label: tx("Income"), value: money(data.income) }, { label: tx("Cost"), value: money(data.cost) }, { label: tx("Profit"), value: money(data.profit) }],
          }} />
        )}
      </div>
      {!data ? <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div> : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <TotalCard label={tx("Income")} value={money(data.income)} tone="cyan" />
            <TotalCard label={tx("Cost")} value={money(data.cost)} />
            <TotalCard label={tx("Profit")} value={money(data.profit)} tone={num(data.profit) < 0 ? "red" : "green"} />
          </div>
          <div className={`${CARD} overflow-x-auto`}>
            {data.lines.length === 0 ? <p className={EMPTY}>{tx("Nothing posted in this period.")}</p> : (
              <table className={TABLE}>
                <thead className={THEAD}><tr><th className={TH}>{tx("Account")}</th><th className={TH}>{tx("Cost code")}</th><th className={THE}>{tx("Amount")}</th></tr></thead>
                <tbody className={TBODY}>
                  {section("Income", "Total income", data.lines.filter((l) => l.accountType === "INCOME"), data.income)}
                  {section("Cost", "Total cost", data.lines.filter((l) => l.accountType !== "INCOME"), data.cost)}
                  <tr><td colSpan={2} className={`${TD} font-bold`}>{tx("Profit")}</td><td className={`${CELL_END} font-bold ${num(data.profit) < 0 ? RED : PLAIN}`}>{money(data.profit)}</td></tr>
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </>
  );
}

const WIP_COLUMNS: ReportColumn<Wip>[] = [
  { label: "Project", value: (r) => `${r.code} · ${r.name}` },
  { label: "Contract", value: (r) => r.contract, format: "money", align: "right" },
  { label: "Expected cost", value: (r) => r.expectedCost, format: "money", align: "right" },
  { label: "Expected profit", value: (r) => r.expectedProfit, format: "money", align: "right" },
  { label: "Cost", value: (r) => r.cost, format: "money", align: "right" },
  { label: "Committed", value: (r) => r.committed, format: "money", align: "right" },
  { label: "Done %", value: (r) => r.percent, format: "number", align: "right" },
  { label: "Earned", value: (r) => r.earned, format: "money", align: "right" },
  { label: "Billed", value: (r) => r.billed, format: "money", align: "right" },
  { label: "Earned, not billed", value: (r) => r.unbilled, format: "money", align: "right" },
  { label: "Earned profit", value: (r) => r.earnedProfit, format: "money", align: "right" },
];

export function ProjectWip({ onOpen }: { onOpen: (id: number) => void }) {
  const canExport = useCanExport(MODULES);
  const [to, setTo] = useState("");
  const [closed, setClosed] = useState(false);
  const [data] = useLoaded<Wip[]>(`${API}/wip${to ? `?to=${to}` : ""}`);
  const rows = (data ?? []).filter((r) => closed || r.status !== "CLOSED");
  const sum = (pick: (r: Wip) => number | null) => rows.reduce((total, r) => total + num(pick(r) ?? 0), 0);
  const losses = rows.filter((r) => num(r.expectedProfit ?? 0) < 0);
  return (
    <>
      <div className={`${CARD} flex flex-wrap items-end justify-between gap-3 p-4`}>
        <div className="flex flex-wrap items-end gap-3">
          <Labelled label="Up to"><input type="date" className={INPUT} value={to} onChange={(e) => setTo(e.target.value)} /></Labelled>
          <label className="flex items-center gap-2 py-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> {tx("Show closed")}</label>
        </div>
        {canExport && rows.length > 0 && <ExportButtons modules={MODULES} report={{ title: tx("Profit and WIP"), period: { preset: "all", from: "", to }, columns: WIP_COLUMNS.map((c) => ({ ...c, label: tx(c.label) })), rows }} />}
      </div>
      {!data ? <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <TotalCard label={tx("Earned profit")} value={money(sum((r) => r.earnedProfit))} tone={sum((r) => r.earnedProfit) < 0 ? "red" : "green"} />
            <TotalCard label={tx("Earned, not billed")} value={money(sum((r) => Math.max(0, num(r.unbilled ?? 0))))} tone="cyan" />
            <TotalCard label={tx("Billed ahead")} value={money(sum((r) => Math.max(0, -num(r.unbilled ?? 0))))} />
            <TotalCard label={tx("Expected losses")} value={money(losses.reduce((total, r) => total + num(r.expectedProfit ?? 0), 0))} hint={`${losses.length} ${tx("projects")}`} tone={losses.length ? "red" : "slate"} />
          </div>
          <div className={`${CARD} overflow-x-auto`}>
            {rows.length === 0 ? <p className={EMPTY}>{tx("No projects.")}</p> : (
              <table className={TABLE}>
                <thead className={THEAD}><tr>{WIP_COLUMNS.map((c, n) => <th key={c.label} className={n === 0 ? TH : THE}>{tx(c.label)}</th>)}</tr></thead>
                <tbody className={TBODY}>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className={TD}><button type="button" className={LINK} onClick={() => onOpen(r.id)}>{r.code} · {r.name}</button>{r.customerName && <span className={`block ${NOTE}`}>{r.customerName}</span>}</td>
                      <td className={TDE}>{money(r.contract)}</td><td className={TDE}>{money(r.expectedCost)}</td>
                      <td className={`${CELL_END} ${num(r.expectedProfit ?? 0) < 0 ? RED : PLAIN}`}>{money(r.expectedProfit)}</td>
                      <td className={TDE}>{money(r.cost)}</td><td className={TDE}>{money(r.committed)}</td><td className={TDE}>{r.percent === null ? "—" : `${plain(r.percent)}%`}</td>
                      <td className={TDE}>{money(r.earned)}</td><td className={TDE}>{money(r.billed)}</td><td className={TDE}>{money(r.unbilled)}</td>
                      <td className={`${CELL_END} ${num(r.earnedProfit ?? 0) < 0 ? RED : PLAIN}`}>{money(r.earnedProfit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <p className={NOTE}>{tx("Done is the cost so far of the expected cost: per cost code the larger of its budget and its cost with what is agreed with subcontractors. Earned is that share of the contract with approved variations. Contracts, budgets and agreements are today's. Nothing here is posted.")}</p>
        </>
      )}
    </>
  );
}
