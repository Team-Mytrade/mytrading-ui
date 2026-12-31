// Projects (PRJ-1, backlog 9.3.3): cost codes with budgets against the ledger, and site stores.
import { Fragment, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, ChevronDown, ChevronRight, List, Pencil, Plus, Trash2 } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { formatMoney } from "../../company/format";
import { INVOICE_API, apiError, dateLabel } from "./invoiceShared";
import ProjectBilling from "./ProjectBilling";
import { ProjectLabour, ProjectProfit, ProjectSubcontracts, ProjectWip } from "./ProjectCosting";
import { ExportButtons, ReportColumn, TotalCard, num, useCanExport } from "../reports/center/reportKit";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

import { language, t } from "../../i18n/i18n";
import CustomFieldsPanel from "../../customfields/CustomFieldsPanel";
import CostAtCompletion from "../../smartchecks/CostAtCompletion";
import ProjectCashCurve from "../../smartchecks/ProjectCashCurve";

const API_URL = `${INVOICE_API}/projects`;
const MODULES = ["INVOICE"];
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:bg-slate-50 disabled:text-slate-400 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const CELL = "px-3 py-2 text-sm";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const EMPTY = "px-3 py-8 text-center text-sm text-slate-400";
const TABLE = "min-w-full divide-y divide-slate-100 dark:divide-gray-800";

const AR: Record<string, string> = {
  "Projects": "المشاريع",
  "Costs": "التكاليف",
  "Billing": "الفوترة",
  "Hours": "الساعات",
  "Subcontracts": "عقود الباطن",
  "Profit": "الربح",
  "Profit and WIP": "الربح والأعمال الجارية",
  "approved variations": "أوامر تغيير معتمدة",
  "Project": "المشروع",
  "New project": "مشروع جديد",
  "Edit project": "تعديل المشروع",
  "No projects yet.": "لا توجد مشاريع بعد.",
  "Failed to load projects": "تعذّر تحميل المشاريع",
  "Could not save the project": "تعذّر حفظ المشروع",
  "Could not load the ledger lines": "تعذّر تحميل قيود الدفتر",
  "Project saved.": "تم حفظ المشروع.",
  "Enter the code and the name.": "أدخل الرمز والاسم.",
  "Enter the code and the name of each cost code.": "أدخل رمز كل بند تكلفة واسمه.",
  "PLANNED": "مخطط",
  "ACTIVE": "نشط",
  "ON_HOLD": "متوقف",
  "CLOSED": "مغلق",
  "MATERIAL": "مواد",
  "LABOUR": "عمالة",
  "SUBCONTRACT": "مقاولو الباطن",
  "EQUIPMENT": "معدات",
  "OVERHEAD": "مصاريف عامة",
  "OTHER": "أخرى",
  "Open and planned": "المفتوحة والمخططة",
  "All projects": "كل المشاريع",
  "Customer": "العميل",
  "No customer": "بلا عميل",
  "Manager": "المدير",
  "Site": "الموقع",
  "Start": "البداية",
  "End": "النهاية",
  "Contract value": "قيمة العقد",
  "Contract value (before tax)": "قيمة العقد (قبل الضريبة)",
  "Budget": "الموازنة",
  "Cost": "التكلفة",
  "Cost so far": "التكلفة حتى الآن",
  "Left": "المتبقي",
  "Used": "المستخدم",
  "Income": "الإيراد",
  "Income less cost": "الإيراد ناقص التكلفة",
  "Expected profit": "الربح المتوقع",
  "Contract value less budget": "قيمة العقد ناقص الموازنة",
  "Over budget": "فوق الموازنة",
  "Cost codes over budget": "بنود فوق الموازنة",
  "Nearly used": "قارب النفاد",
  "Cost codes": "بنود التكلفة",
  "Cost code": "بند التكلفة",
  "Cost centre": "مركز التكلفة",
  "Add cost code": "إضافة بند تكلفة",
  "No cost codes yet. Edit the project to add them.": "لا توجد بنود تكلفة بعد. عدّل المشروع لإضافتها.",
  "Category": "الفئة",
  "By category": "حسب الفئة",
  "Code": "الرمز",
  "Name": "الاسم",
  "Status": "الحالة",
  "Notes": "ملاحظات",
  "Active": "نشط",
  "inactive": "غير نشط",
  "Total": "الإجمالي",
  "Up to": "حتى تاريخ",
  "Budget against cost": "الموازنة مقابل التكلفة",
  "Site stores": "مخازن الموقع",
  "No site stores.": "لا توجد مخازن للموقع.",
  "Choose the warehouses kept on this site": "اختر المستودعات الموجودة في هذا الموقع",
  "Warehouse": "المستودع",
  "Products": "الأصناف",
  "Stock value": "قيمة المخزون",
  "without a cost": "بلا تكلفة",
  "Stock on site is not yet a cost of the project; issue it to a cost code on Stock Movements.": "المخزون في الموقع ليس بعد تكلفة على المشروع؛ اصرفه على بند تكلفة في «حركات المخزون».",
  "The stock could not be read; it needs the Inventory View right.": "تعذّرت قراءة المخزون؛ يلزم حق عرض المخزون.",
  "Ledger lines": "قيود الدفتر",
  "All ledger lines": "كل قيود الدفتر",
  "Only the latest 500 lines are shown.": "تظهر آخر 500 قيد فقط.",
  "Nothing posted yet.": "لم يُرحَّل شيء بعد.",
  "Date": "التاريخ",
  "Entry": "القيد",
  "Description": "الوصف",
  "Account": "الحساب",
  "Amount": "المبلغ",
  "Journal Entries": "قيود اليومية",
  "Put costs on a project by choosing its cost code as the cost centre on bills, journals, recurring journals, spread costs and fixed assets.":
    "حمّل التكاليف على المشروع باختيار بند التكلفة كمركز تكلفة في فواتير الموردين والقيود والقيود المتكررة والتكاليف الموزعة والأصول الثابتة.",
  "Closed and on-hold projects take no new costs.": "المشاريع المغلقة والمتوقفة لا تقبل تكاليف جديدة.",
  "The code can't be changed later.": "لا يمكن تغيير الرمز لاحقًا.",
  "Remove": "إزالة",
  "Edit": "تعديل",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Back": "رجوع",
  "Actions": "الإجراءات",
  "Loading...": "جارٍ التحميل...",
};
const EN: Record<string, string> = {
  PLANNED: "Planned", ACTIVE: "Active", ON_HOLD: "On hold", CLOSED: "Closed",
  MATERIAL: "Material", LABOUR: "Labour", SUBCONTRACT: "Subcontract", EQUIPMENT: "Equipment", OVERHEAD: "Overhead", OTHER: "Other",
};
const tx = (text: string) => (language() === "ar" && AR[text]) || EN[text] || t(text);

const STATUSES = ["PLANNED", "ACTIVE", "ON_HOLD", "CLOSED"];
const CATEGORIES = ["MATERIAL", "LABOUR", "SUBCONTRACT", "EQUIPMENT", "OVERHEAD", "OTHER"];
const STATUS_TONE: Record<string, string> = {
  PLANNED: "bg-slate-100 text-slate-600 dark:bg-[#2a2a2a] dark:text-gray-300",
  ACTIVE: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
  ON_HOLD: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  CLOSED: "bg-slate-200 text-slate-700 dark:bg-[#333333] dark:text-gray-300",
};

interface Project {
  id: number; code: string; name: string; customerId: number | null; customerName: string | null; manager: string | null; site: string | null;
  startDate: string | null; endDate: string | null; contractValue: number | null; status: string; notes: string | null;
  budget: number; cost: number; income: number; used: number | null; over: boolean; overCodes: number; variations: number;
}
interface AccountLine { accountId: number; accountCode: string; accountName: string; accountType: string; amount: number }
interface CostCode {
  id: number; code: string; name: string; category: string; active: boolean; costCentreCode: string;
  budget: number; cost: number; left: number; used: number | null; over: boolean; income: number; accounts: AccountLine[];
}
interface Detail {
  project: Project; costCodes: CostCode[]; categories: { category: string; budget: number; cost: number }[];
  warehouseIds: number[]; profit: number; expectedProfit: number | null;
}
interface Line {
  journalEntryId: number; entryNumber: string; date: string; description: string | null; narration: string | null; costCode: string;
  accountCode: string; accountName: string; accountType: string; amount: number;
}
interface Customer { id: number; customerName?: string; customerCode?: string }
interface Warehouse { id: number; code?: string; name?: string }
interface Valuation { lines: { warehouseId: number; productId: number; value: number | null }[] }
type CodeRow = { key: string; id: number | null; code: string; name: string; category: string; budget: string; active: boolean };
type Form = {
  id: number | null; code: string; name: string; customerId: string; customerName: string; manager: string; site: string; startDate: string;
  endDate: string; contractValue: string; status: string; notes: string; codes: CodeRow[]; warehouseIds: number[];
};
type ExportRow = Pick<CostCode, "code" | "name" | "category" | "budget" | "cost" | "left" | "used" | "income">;

const money = (value: number | null | undefined) => (value === null || value === undefined ? "—" : formatMoney(num(value)));
const percent = (value: number | null) => (value === null ? "—" : `${num(value).toLocaleString(undefined, { maximumFractionDigits: 1 })}%`);
let seq = 0;
const blankCode = (): CodeRow => ({ key: `c${seq++}`, id: null, code: "", name: "", category: "MATERIAL", budget: "", active: true });
const quiet = { skipSessionExpiredHandling: true } as object;
const warehouseLabel = (w: Warehouse | undefined, id: number) => (w ? [w.code, w.name].filter(Boolean).join(" · ") : `#${id}`);

const COLUMNS: ReportColumn<ExportRow>[] = [
  { label: "Code", value: (r) => r.code },
  { label: "Name", value: (r) => r.name },
  { label: "Category", value: (r) => (r.category ? tx(r.category) : "") },
  { label: "Budget", value: (r) => num(r.budget), format: "money", align: "right" },
  { label: "Cost", value: (r) => num(r.cost), format: "money", align: "right" },
  { label: "Left", value: (r) => num(r.left), format: "money", align: "right" },
  { label: "Used", value: (r) => (r.used === null ? null : num(r.used)), format: "percent", align: "right" },
  { label: "Income", value: (r) => num(r.income), format: "money", align: "right" },
];

function Status({ value }: { value: string }) {
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_TONE[value] ?? STATUS_TONE.PLANNED}`}>{tx(value)}</span>;
}

/** How much of the budget is used; red above it, amber from 90%. */
function Used({ used, over }: { used: number | null; over: boolean }) {
  const n = num(used);
  const near = !over && used !== null && n >= 90;
  const bar = over ? "bg-red-500" : near ? "bg-amber-500" : "bg-cyan-600";
  return (
    <div className="min-w-28">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{percent(used)}</span>
        {(over || near) && <span className={over ? "text-red-600 dark:text-red-400" : "text-amber-600 dark:text-amber-400"}>{tx(over ? "Over budget" : "Nearly used")}</span>}
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-100 dark:bg-[#2a2a2a]">
        <div className={`h-full ${bar}`} style={{ width: `${over ? 100 : Math.max(0, Math.min(100, n))}%` }} />
      </div>
    </div>
  );
}

/** Projects, their cost codes against the budget, and the warehouses on site. INVOICE:ADMIN changes them. */
export default function Projects() {
  const { access } = useContext(AuthContext);
  const editable = hasPermission(access, "INVOICE:ADMIN");
  const canExport = useCanExport(MODULES);
  const [params, setParams] = useSearchParams();
  const shownId = params.get("project");
  const tab = params.get("tab") ?? "";
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [everything, setEverything] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [to, setTo] = useState("");
  const [openCodes, setOpenCodes] = useState<Set<number>>(new Set());
  const [lines, setLines] = useState<{ title: string; rows: Line[] | null; more: boolean } | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[] | null>(null);
  const [valuation, setValuation] = useState<Valuation | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    axios.get<Project[]>(API_URL).then((r) => setProjects(Array.isArray(r.data) ? r.data : [])).catch((err) => {
      setProjects([]);
      ToasterService.error(apiError(err, tx("Failed to load projects")));
    });
  }, []);

  const loadDetail = useCallback(() => {
    if (!shownId) return () => undefined;
    let current = true;
    axios.get<Detail>(`${API_URL}/${shownId}`, { params: to ? { to } : {} })
      .then((r) => current && setDetail(r.data))
      .catch((err) => current && ToasterService.error(apiError(err, tx("Failed to load projects"))));
    return () => {
      current = false;
    };
  }, [shownId, to]);

  useEffect(load, [load]);
  useEffect(() => {
    setLines(null);
    return loadDetail();
  }, [loadDetail]);
  useEffect(() => {
    setDetail(null);
    setOpenCodes(new Set());
  }, [shownId]);
  useEffect(() => {
    axios.get<Customer[]>("/v1/api/common/customers", quiet).then((r) => setCustomers(Array.isArray(r.data) ? r.data : [])).catch(() => setCustomers([]));
    axios.get<Warehouse[]>("/v1/api/inventory/warehouses", quiet).then((r) => setWarehouses(Array.isArray(r.data) ? r.data : null)).catch(() => setWarehouses(null));
  }, []);

  const refresh = () => {
    load();
    loadDetail();
  };

  const hasStores = (detail?.warehouseIds.length ?? 0) > 0;
  useEffect(() => {
    if (!hasStores) return;
    axios.get<Valuation>("/v1/api/inventory/reports/valuation", quiet).then((r) => setValuation(r.data)).catch(() => setValuation(null));
  }, [hasStores]);

  const stores = useMemo(() => (detail?.warehouseIds ?? []).map((id) => {
    const held = (valuation?.lines ?? []).filter((l) => l.warehouseId === id);
    return {
      id, label: warehouseLabel(warehouses?.find((w) => w.id === id), id), products: held.length,
      value: held.reduce((sum, l) => sum + num(l.value), 0), uncosted: held.filter((l) => l.value === null).length,
    };
  }), [detail, valuation, warehouses]);

  const listed = (projects ?? []).filter((p) => everything || p.status !== "CLOSED");
  const open = (id: number | null) => {
    setForm(null);
    const next = new URLSearchParams(params);
    next.delete("tab");
    if (id === null) next.delete("project");
    else next.set("project", String(id));
    setParams(next);
  };

  const tabs = (list: string[][]) => (
    <div className="flex flex-wrap gap-2" role="tablist">
      {list.map(([key, label]) => (
        <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? PRIMARY_BUTTON : SECONDARY_BUTTON}
          onClick={() => {
            const next = new URLSearchParams(params);
            if (key) next.set("tab", key);
            else next.delete("tab");
            setParams(next);
          }}>
          {tx(label)}
        </button>
      ))}
    </div>
  );

  const startNew = () => setForm({
    id: null, code: "", name: "", customerId: "", customerName: "", manager: "", site: "", startDate: "", endDate: "", contractValue: "",
    status: "PLANNED", notes: "", codes: [blankCode()], warehouseIds: [],
  });

  const startEdit = (d: Detail) => {
    const p = d.project;
    setForm({
      id: p.id, code: p.code, name: p.name, customerId: p.customerId ? String(p.customerId) : "", customerName: p.customerName ?? "",
      manager: p.manager ?? "", site: p.site ?? "", startDate: p.startDate ?? "", endDate: p.endDate ?? "",
      contractValue: p.contractValue === null ? "" : String(p.contractValue), status: p.status, notes: p.notes ?? "",
      codes: d.costCodes.map((c) => ({ key: `c${seq++}`, id: c.id, code: c.code, name: c.name, category: c.category, budget: num(c.budget) ? String(c.budget) : "", active: c.active })),
      warehouseIds: d.warehouseIds,
    });
  };

  const setCode = (key: string, patch: Partial<CodeRow>) =>
    setForm((f) => (f ? { ...f, codes: f.codes.map((c) => (c.key === key ? { ...c, ...patch } : c)) } : f));

  const save = async () => {
    if (!form) return;
    if (!form.code.trim() || !form.name.trim()) return ToasterService.error(tx("Enter the code and the name."));
    const codes = form.codes.filter((c) => c.id || c.code.trim() || c.name.trim() || c.budget);
    if (codes.some((c) => !c.code.trim() || !c.name.trim())) return ToasterService.error(tx("Enter the code and the name of each cost code."));
    setBusy(true);
    try {
      const customer = customers.find((c) => String(c.id) === form.customerId);
      const body = {
        code: form.code, name: form.name, customerId: form.customerId ? Number(form.customerId) : null,
        customerName: customer?.customerName ?? (form.customerName || null), manager: form.manager, site: form.site,
        startDate: form.startDate || null, endDate: form.endDate || null, contractValue: form.contractValue === "" ? null : Number(form.contractValue),
        status: form.status, notes: form.notes,
        costCodes: codes.map((c) => ({ id: c.id, code: c.code, name: c.name, category: c.category, budget: Number(c.budget) || 0, active: c.active })),
        // Not known to this user: left as they are
        warehouseIds: warehouses ? form.warehouseIds : null,
      };
      const { data } = await (form.id ? axios.put<Detail>(`${API_URL}/${form.id}`, body) : axios.post<Detail>(API_URL, body));
      ToasterService.success(tx("Project saved."));
      setForm(null);
      load();
      if (String(data.project.id) === shownId) {
        setLines(null);
        loadDetail();
      } else {
        open(data.project.id);
      }
    } catch (err) {
      ToasterService.error(apiError(err, tx("Could not save the project")));
    } finally {
      setBusy(false);
    }
  };

  const showLines = (title: string, costCodeId?: number) => {
    setLines({ title, rows: null, more: false });
    axios.get<{ lines: Line[]; more: boolean }>(`${API_URL}/${shownId}/lines`, { params: { ...(costCodeId ? { costCodeId } : {}), ...(to ? { to } : {}) } })
      .then((r) => setLines({ title, rows: r.data.lines, more: r.data.more }))
      .catch((err) => {
        setLines(null);
        ToasterService.error(apiError(err, tx("Could not load the ledger lines")));
      });
  };

  const formCard = form && (
    <div className={`${CARD} space-y-4 p-4`}>
      <h2 className={CARD_TITLE}>{form.id ? `${tx("Edit project")} ${form.code}` : tx("New project")}</h2>
      <div className="grid gap-3 md:grid-cols-4">
        <div>
          <label className={LABEL} htmlFor="p-code">{tx("Code")}</label>
          <input id="p-code" className={INPUT} value={form.code} maxLength={12} disabled={form.id !== null} title={tx("The code can't be changed later.")} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-name">{tx("Name")}</label>
          <input id="p-name" className={INPUT} value={form.name} maxLength={150} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-customer">{tx("Customer")}</label>
          <select id="p-customer" className={INPUT} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value, customerName: "" })}>
            <option value="">{tx("No customer")}</option>
            {form.customerId && !customers.some((c) => String(c.id) === form.customerId) && <option value={form.customerId}>{form.customerName || `#${form.customerId}`}</option>}
            {customers.map((c) => <option key={c.id} value={String(c.id)}>{c.customerCode ? `${c.customerName} (${c.customerCode})` : c.customerName}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="p-status">{tx("Status")}</label>
          <select id="p-status" className={INPUT} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{tx(s)}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="p-manager">{tx("Manager")}</label>
          <input id="p-manager" className={INPUT} value={form.manager} maxLength={100} onChange={(e) => setForm({ ...form, manager: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-site">{tx("Site")}</label>
          <input id="p-site" className={INPUT} value={form.site} maxLength={300} onChange={(e) => setForm({ ...form, site: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-start">{tx("Start")}</label>
          <input id="p-start" type="date" className={INPUT} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-end">{tx("End")}</label>
          <input id="p-end" type="date" className={INPUT} value={form.endDate} min={form.startDate || undefined} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
        </div>
        <div>
          <label className={LABEL} htmlFor="p-value">{tx("Contract value (before tax)")}</label>
          <input id="p-value" type="number" min="0" step="any" className={INPUT} value={form.contractValue} onChange={(e) => setForm({ ...form, contractValue: e.target.value })} />
        </div>
        <div className="md:col-span-3">
          <label className={LABEL} htmlFor="p-notes">{tx("Notes")}</label>
          <input id="p-notes" className={INPUT} value={form.notes} maxLength={1000} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </div>
      </div>
      <p className="text-xs text-slate-500 dark:text-gray-400">{tx("Closed and on-hold projects take no new costs.")}</p>

      <div>
        <h3 className={CARD_TITLE}>{tx("Cost codes")}</h3>
        <div className="mt-2 overflow-x-auto">
          <table className={TABLE}>
            <thead>
              <tr>
                <th className={TH}>{tx("Code")}</th>
                <th className={TH}>{tx("Name")}</th>
                <th className={TH}>{tx("Category")}</th>
                <th className={TH}>{tx("Budget")}</th>
                <th className={TH}>{tx("Active")}</th>
                <th className={TH} aria-label={tx("Actions")} />
              </tr>
            </thead>
            <tbody>
              {form.codes.map((c) => (
                <tr key={c.key}>
                  <td className="p-1"><input aria-label={tx("Code")} className={`${INPUT} min-w-24`} value={c.code} maxLength={17} disabled={c.id !== null} title={tx("The code can't be changed later.")} onChange={(e) => setCode(c.key, { code: e.target.value.toUpperCase() })} /></td>
                  <td className="p-1"><input aria-label={tx("Name")} className={`${INPUT} min-w-40`} value={c.name} maxLength={150} onChange={(e) => setCode(c.key, { name: e.target.value })} /></td>
                  <td className="p-1">
                    <select aria-label={tx("Category")} className={`${INPUT} min-w-32`} value={c.category} onChange={(e) => setCode(c.key, { category: e.target.value })}>
                      {CATEGORIES.map((x) => <option key={x} value={x}>{tx(x)}</option>)}
                    </select>
                  </td>
                  <td className="p-1"><input aria-label={tx("Budget")} type="number" min="0" step="any" className={`${INPUT} min-w-28 text-end`} value={c.budget} onChange={(e) => setCode(c.key, { budget: e.target.value })} /></td>
                  <td className="p-1 text-center"><input aria-label={tx("Active")} type="checkbox" checked={c.active} onChange={(e) => setCode(c.key, { active: e.target.checked })} /></td>
                  <td className="p-1 text-end">
                    {c.id === null && (
                      <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove")} aria-label={tx("Remove")} onClick={() => setForm({ ...form, codes: form.codes.filter((x) => x.key !== c.key) })}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm({ ...form, codes: [...form.codes, blankCode()] })}><Plus className="h-4 w-4" /> {tx("Add cost code")}</button>
          <span className="text-sm font-semibold text-slate-700 dark:text-gray-200">{tx("Total")}: {money(form.codes.reduce((sum, c) => sum + (Number(c.budget) || 0), 0))}</span>
        </div>
      </div>

      {warehouses && warehouses.length > 0 && (
        <div>
          <h3 className={CARD_TITLE}>{tx("Site stores")}</h3>
          <p className="mb-2 text-xs text-slate-500 dark:text-gray-400">{tx("Choose the warehouses kept on this site")}</p>
          <div className="flex max-h-40 flex-wrap gap-x-6 gap-y-2 overflow-y-auto">
            {warehouses.map((w) => (
              <label key={w.id} className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
                <input type="checkbox" checked={form.warehouseIds.includes(w.id)}
                  onChange={(e) => setForm({ ...form, warehouseIds: e.target.checked ? [...form.warehouseIds, w.id] : form.warehouseIds.filter((x) => x !== w.id) })} />
                {warehouseLabel(w, w.id)}
              </label>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{tx("Close")}</button>
        <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{tx("Save")}</button>
      </div>
    </div>
  );

  const list = (
    <div className={`${CARD} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <div className="flex items-center gap-3">
          <h2 className={CARD_TITLE}>{tx("Projects")}</h2>
          <select aria-label={tx("Status")} className={`${INPUT} w-auto`} value={everything ? "all" : "open"} onChange={(e) => setEverything(e.target.value === "all")}>
            <option value="open">{tx("Open and planned")}</option>
            <option value="all">{tx("All projects")}</option>
          </select>
        </div>
        {editable && <button type="button" className={PRIMARY_BUTTON} onClick={startNew}><Plus className="h-4 w-4" /> {tx("New project")}</button>}
      </div>
      <p className="px-4 pt-3 text-sm text-slate-600 dark:text-gray-300">
        {tx("Put costs on a project by choosing its cost code as the cost centre on bills, journals, recurring journals, spread costs and fixed assets.")}
      </p>
      <div className="overflow-x-auto">
        <table className={`${TABLE} mt-2`}>
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{tx("Project")}</th>
              <th className={TH}>{tx("Customer")}</th>
              <th className={TH}>{tx("Status")}</th>
              <th className={TH}>{tx("End")}</th>
              <th className={`${TH} text-end`}>{tx("Contract value")}</th>
              <th className={`${TH} text-end`}>{tx("Budget")}</th>
              <th className={`${TH} text-end`}>{tx("Cost so far")}</th>
              <th className={TH}>{tx("Used")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {projects === null ? <tr><td colSpan={8} className={EMPTY}>{tx("Loading...")}</td></tr>
              : listed.length === 0 ? <tr><td colSpan={8} className={EMPTY}>{tx("No projects yet.")}</td></tr>
                : listed.map((p) => (
                  <tr key={p.id}>
                    <td className={TD}>
                      <button type="button" className="text-start font-medium text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => open(p.id)}>{p.code} · {p.name}</button>
                      {p.overCodes > 0 && <span className="block text-xs text-red-600 dark:text-red-400">{tx("Cost codes over budget")}: {p.overCodes}</span>}
                    </td>
                    <td className={TD}>{p.customerName ?? "—"}</td>
                    <td className={TD}><Status value={p.status} /></td>
                    <td className={TD}>{p.endDate ? dateLabel(p.endDate) : "—"}</td>
                    <td className={`${TD} text-end`}>{money(p.contractValue)}</td>
                    <td className={`${TD} text-end`}>{money(p.budget)}</td>
                    <td className={`${TD} text-end`}>{money(p.cost)}</td>
                    <td className={TD}><Used used={p.used} over={p.over} /></td>
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const p = detail?.project;
  const rows: ExportRow[] = detail?.costCodes ?? [];
  const page = !detail || !p ? <div className={`${CARD} ${EMPTY}`}>{tx("Loading...")}</div> : (
    <>
      <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
        <div className="flex items-center gap-3">
          <button type="button" className={ROW_ICON_BUTTON} title={tx("Back")} aria-label={tx("Back")} onClick={() => open(null)}><ArrowLeft className="h-4 w-4 rtl:rotate-180" /></button>
          <div>
            <h2 className={CARD_TITLE}>{p.code} · {p.name} <Status value={p.status} /></h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
              {[p.customerName, p.manager && `${tx("Manager")}: ${p.manager}`, p.site,
                (p.startDate || p.endDate) && `${p.startDate ? dateLabel(p.startDate) : "…"} – ${p.endDate ? dateLabel(p.endDate) : "…"}`].filter(Boolean).join(" · ")}
            </p>
            {p.notes && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{p.notes}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 whitespace-nowrap text-xs font-semibold text-slate-600 dark:text-gray-300">
            {tx("Up to")}
            <input type="date" className={`${INPUT} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          {canExport && (
            <ExportButtons modules={MODULES} disabled={rows.length === 0} report={{
              title: `${tx("Budget against cost")} ${p.code}`, period: { preset: "all", from: "", to }, columns: COLUMNS.map((c) => ({ ...c, label: tx(c.label) })), rows,
              totals: {
                code: "", name: tx("Total"), category: "", budget: p.budget, cost: p.cost, left: num(p.budget) - num(p.cost), used: p.used, income: p.income,
              },
              details: [{ label: tx("Project"), value: `${p.code} · ${p.name}` }],
            }} />
          )}
          {editable && <button type="button" className={PRIMARY_BUTTON} onClick={() => startEdit(detail)}><Pencil className="h-4 w-4" /> {tx("Edit")}</button>}
        </div>
      </div>

      <CustomFieldsPanel record="PROJECT" id={p.id} />

      {tabs([["", "Costs"], ["hours", "Hours"], ["subcontracts", "Subcontracts"], ["billing", "Billing"], ["profit", "Profit"]])}

      {tab === "billing" ? <ProjectBilling key={p.id} projectId={p.id} code={p.code} costCodes={detail.costCodes} onChanged={refresh} />
        : tab === "hours" ? <ProjectLabour key={p.id} projectId={p.id} code={p.code} costCodes={detail.costCodes} onChanged={refresh} />
        : tab === "subcontracts" ? <ProjectSubcontracts key={p.id} projectId={p.id} costCodes={detail.costCodes} onChanged={refresh} />
        : tab === "profit" ? <ProjectProfit key={p.id} projectId={p.id} code={p.code} to={to} /> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <TotalCard label={tx("Contract value")} value={money(p.contractValue)} hint={num(p.variations) ? `${money(p.variations)} ${tx("approved variations")}` : undefined} />
        <TotalCard label={tx("Budget")} value={money(p.budget)} tone="cyan" />
        <TotalCard label={tx("Cost so far")} value={money(p.cost)} hint={percent(p.used)} tone={p.over ? "red" : "slate"} />
        <TotalCard label={tx("Income less cost")} value={money(detail.profit)} hint={`${tx("Income")} ${money(p.income)}`} tone={num(detail.profit) < 0 ? "red" : "green"} />
        <TotalCard label={tx("Expected profit")} value={money(detail.expectedProfit)} hint={tx("Contract value less budget")} tone={num(detail.expectedProfit) < 0 ? "red" : "slate"} />
      </div>

      <CostAtCompletion key={`cac${p.id}`} projectId={p.id} />
      <ProjectCashCurve key={`cash${p.id}`} projectId={p.id} />

      <div className={`${CARD} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tx("Cost codes")}</h2>
          {rows.length > 0 && <button type="button" className={SECONDARY_BUTTON} onClick={() => showLines(tx("All ledger lines"))}><List className="h-4 w-4" /> {tx("All ledger lines")}</button>}
        </div>
        <div className="overflow-x-auto">
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr>
                <th className={TH}>{tx("Cost code")}</th>
                <th className={TH}>{tx("Category")}</th>
                <th className={TH}>{tx("Cost centre")}</th>
                <th className={`${TH} text-end`}>{tx("Budget")}</th>
                <th className={`${TH} text-end`}>{tx("Cost")}</th>
                <th className={`${TH} text-end`}>{tx("Left")}</th>
                <th className={TH}>{tx("Used")}</th>
                <th className={`${TH} text-end`}>{tx("Income")}</th>
                <th className={TH} aria-label={tx("Actions")} />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {detail.costCodes.length === 0 ? <tr><td colSpan={9} className={EMPTY}>{tx("No cost codes yet. Edit the project to add them.")}</td></tr>
                : detail.costCodes.map((c) => (
                  <Fragment key={c.id}>
                    <tr>
                      <td className={`${TD} font-medium`}>
                        <span className="inline-flex items-center gap-1">
                          {c.accounts.length > 0 ? (
                            <button type="button" className={ROW_ICON_BUTTON} aria-expanded={openCodes.has(c.id)} aria-label={tx("Account")}
                              onClick={() => setOpenCodes((s) => {
                                const next = new Set(s);
                                if (!next.delete(c.id)) next.add(c.id);
                                return next;
                              })}>
                              {openCodes.has(c.id) ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}
                            </button>
                          ) : <span className="inline-block w-7" />}
                          {c.code} · {c.name}
                          {!c.active && <span className="text-xs font-normal text-slate-400">({tx("inactive")})</span>}
                        </span>
                      </td>
                      <td className={TD}>{tx(c.category)}</td>
                      <td className={TD}>{c.costCentreCode}</td>
                      <td className={`${TD} text-end`}>{money(c.budget)}</td>
                      <td className={`${TD} text-end`}>{money(c.cost)}</td>
                      <td className={`${CELL} text-end ${num(c.left) < 0 ? "text-red-600 dark:text-red-400" : PLAIN}`}>{money(c.left)}</td>
                      <td className={TD}><Used used={c.used} over={c.over} /></td>
                      <td className={`${TD} text-end`}>{money(c.income)}</td>
                      <td className={`${TD} text-end`}>
                        <button type="button" className={ROW_ICON_BUTTON} title={tx("Ledger lines")} aria-label={tx("Ledger lines")} onClick={() => showLines(`${c.code} · ${c.name}`, c.id)}><List className="h-4 w-4" /></button>
                      </td>
                    </tr>
                    {openCodes.has(c.id) && c.accounts.map((a) => (
                      <tr key={a.accountId} className="bg-slate-50/60 dark:bg-[#202020]">
                        <td className={`${TD} ps-12 text-xs`} colSpan={4}>{a.accountCode} · {a.accountName}</td>
                        <td className={`${TD} text-end text-xs`}>{a.accountType === "INCOME" ? "" : money(a.amount)}</td>
                        <td colSpan={2} />
                        <td className={`${TD} text-end text-xs`}>{a.accountType === "INCOME" ? money(a.amount) : ""}</td>
                        <td />
                      </tr>
                    ))}
                  </Fragment>
                ))}
            </tbody>
            {detail.costCodes.length > 0 && (
              <tfoot className="border-t border-slate-200 font-semibold dark:border-gray-700">
                <tr>
                  <td className={TD} colSpan={3}>{tx("Total")}</td>
                  <td className={`${TD} text-end`}>{money(p.budget)}</td>
                  <td className={`${TD} text-end`}>{money(p.cost)}</td>
                  <td className={`${TD} text-end`}>{money(num(p.budget) - num(p.cost))}</td>
                  <td className={TD}>{percent(p.used)}</td>
                  <td className={`${TD} text-end`}>{money(p.income)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {lines && (
        <div className={`${CARD} overflow-hidden`}>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
            <h2 className={CARD_TITLE}>{tx("Ledger lines")}: {lines.title}</h2>
            <div className="flex items-center gap-3">
              <Link to="/journalEntries" className="text-sm text-cyan-700 hover:underline dark:text-cyan-400">{tx("Journal Entries")}</Link>
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setLines(null)}>{tx("Close")}</button>
            </div>
          </div>
          {lines.more && <p className="px-4 pt-3 text-xs text-slate-500">{tx("Only the latest 500 lines are shown.")}</p>}
          <div className="max-h-96 overflow-auto">
            <table className={TABLE}>
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{tx("Date")}</th>
                  <th className={TH}>{tx("Entry")}</th>
                  <th className={TH}>{tx("Cost code")}</th>
                  <th className={TH}>{tx("Account")}</th>
                  <th className={TH}>{tx("Description")}</th>
                  <th className={`${TH} text-end`}>{tx("Amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {lines.rows === null ? <tr><td colSpan={6} className={EMPTY}>{tx("Loading...")}</td></tr>
                  : lines.rows.length === 0 ? <tr><td colSpan={6} className={EMPTY}>{tx("Nothing posted yet.")}</td></tr>
                    : lines.rows.map((l, i) => (
                      <tr key={`${l.journalEntryId}-${i}`}>
                        <td className={`${TD} whitespace-nowrap`}>{dateLabel(l.date)}</td>
                        <td className={TD}>{l.entryNumber}</td>
                        <td className={TD}>{l.costCode}</td>
                        <td className={TD}>{l.accountCode} · {l.accountName}{l.accountType === "INCOME" && <span className="text-xs text-green-600 dark:text-green-400"> ({tx("Income")})</span>}</td>
                        <td className={TD}>{[l.description, l.narration].filter(Boolean).join(" · ") || "—"}</td>
                        <td className={`${TD} text-end`}>{money(l.amount)}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`${CARD} overflow-hidden`}>
          <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{tx("By category")}</h2>
          <table className={TABLE}>
            <thead className="bg-slate-50 dark:bg-[#222222]">
              <tr><th className={TH}>{tx("Category")}</th><th className={`${TH} text-end`}>{tx("Budget")}</th><th className={`${TH} text-end`}>{tx("Cost")}</th><th className={`${TH} text-end`}>{tx("Left")}</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {detail.categories.map((c) => (
                <tr key={c.category}>
                  <td className={TD}>{tx(c.category)}</td>
                  <td className={`${TD} text-end`}>{money(c.budget)}</td>
                  <td className={`${TD} text-end`}>{money(c.cost)}</td>
                  <td className={`${CELL} text-end ${num(c.budget) < num(c.cost) ? "text-red-600 dark:text-red-400" : PLAIN}`}>{money(num(c.budget) - num(c.cost))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className={`${CARD} overflow-hidden`}>
          <h2 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{tx("Site stores")}</h2>
          {stores.length === 0 ? <p className={EMPTY}>{tx("No site stores.")}</p> : (
            <>
              <table className={TABLE}>
                <thead className="bg-slate-50 dark:bg-[#222222]">
                  <tr><th className={TH}>{tx("Warehouse")}</th><th className={`${TH} text-end`}>{tx("Products")}</th><th className={`${TH} text-end`}>{tx("Stock value")}</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                  {stores.map((s) => (
                    <tr key={s.id}>
                      <td className={TD}>{s.label}</td>
                      <td className={`${TD} text-end`}>{valuation ? s.products : "—"}{s.uncosted > 0 && <span className="text-xs text-amber-600"> ({s.uncosted} {tx("without a cost")})</span>}</td>
                      <td className={`${TD} text-end`}>{valuation ? money(s.value) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="px-4 py-3 text-xs text-slate-500 dark:text-gray-400">
                {tx(valuation ? "Stock on site is not yet a cost of the project; issue it to a cost code on Stock Movements." : "The stock could not be read; it needs the Inventory View right.")}
              </p>
            </>
          )}
        </div>
      </div>
      </>}
    </>
  );

  return (
    <>
      <PageMeta title={tx("Projects")} description="Project budgets, costs and site stores" />
      <PageBreadcrumb pageTitle={tx("Projects")} />
      <div className={`${PAGE_BODY} space-y-4`}>{form ? formCard : shownId ? page : (
        <>
          {tabs([["", "All projects"], ["wip", "Profit and WIP"]])}
          {tab === "wip" ? <ProjectWip onOpen={open} /> : list}
        </>
      )}</div>
    </>
  );
}
