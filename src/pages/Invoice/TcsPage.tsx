// India's income tax collected on sales of scrap and the like (TAX-6 step 3, backlog 9.2.4): register, deposits, 27EQ, set-up.
import React, { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { t } from "../../i18n/i18n";
import { apiError, dateLabel, money, todayInput } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import TdsDeposits from "./TdsDeposits";
import TdsReturn from "./TdsReturn";
import { TCS_API, tt } from "./tdsShared";

interface Rule { id: number; code: string; name: string; rate: number; rateNoPan: number; unitAbove?: number | null; active?: boolean | null }
interface TcsProduct { id: number; productId: number; productName?: string | null; rule: Rule }
interface Buyer { id: number; customerId: number; customerName?: string | null; pan?: string | null; declarationNo?: string | null; declarationTo?: string | null }
interface Row { date: string; customerName?: string | null; pan?: string | null; code: string; reference?: string | null; base: number; rate: number; tax: number; deposited: boolean }
interface Named { id: number; name?: string; productName?: string; customerName?: string }

const VIEWS = [["register", "Register"], ["deposits", "Deposits"], ["return", "27EQ"], ["products", "Products"], ["buyers", "Customers"], ["rules", "Goods and rates"]] as const;
type View = (typeof VIEWS)[number][0];
const right = { headerClassName: "text-right", className: "text-right" };
const text = "text-sm text-slate-700 dark:text-gray-200";
const iconButton = "rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600";
const dateInput = "h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const nameOf = (n: Named) => n.name ?? n.productName ?? n.customerName ?? String(n.id);
const listOf = (data: unknown): Named[] => (Array.isArray(data) ? data : []);

const TcsPage: React.FC = () => {
  const { access } = useContext(AuthContext);
  const canAdmin = hasPermission(access, "INVOICE:ADMIN");
  const [view, setView] = useState<View>("register");
  const [from, setFrom] = useState(() => `${todayInput().slice(0, 7)}-01`);
  const [to, setTo] = useState(todayInput);
  const [listError, setListError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [register, setRegister] = useState<{ rows: Row[]; base: number; tax: number } | null>(null);
  const [rules, setRules] = useState<Rule[]>([]);
  const [tcsProductsError, setTcsProductsError] = useState<unknown>(null);
  const [tcsProducts, setTcsProducts] = useState<TcsProduct[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [products, setProducts] = useState<Named[]>([]);
  const [customers, setCustomers] = useState<Named[]>([]);
  const [busy, setBusy] = useState(false);
  const [productForm, setProductForm] = useState<{ productId: string; ruleId: string; editing: string | null } | null>(null);
  const [buyerForm, setBuyerForm] = useState<{ customerId: string; editing: string | null; pan: string; declarationNo: string; declarationTo: string } | null>(null);
  const [ruleForm, setRuleForm] = useState<{ id: number | null; code: string; name: string; rate: string; rateNoPan: string; unitAbove: string; active: boolean } | null>(null);
  const [removing, setRemoving] = useState<{ url: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setTcsProductsError(null);
    try {
      const [ruleRes, productRes, buyerRes] = await Promise.all([axios.get<Rule[]>(`${TCS_API}/rules`), axios.get<TcsProduct[]>(`${TCS_API}/products`), axios.get<Buyer[]>(`${TCS_API}/buyers`)]);
      setRules(Array.isArray(ruleRes.data) ? ruleRes.data : []);
      setTcsProducts(Array.isArray(productRes.data) ? productRes.data : []);
      setBuyers(Array.isArray(buyerRes.data) ? buyerRes.data : []);
    } catch (err) {
      setTcsProductsError(err);
      ToasterService.error(apiError(err, tt("Could not load")));
    }
  }, []);
  useEffect(() => {
    void load();
    if (!canAdmin) return;
    const quiet = { skipSessionExpiredHandling: true } as object;
    axios.get("/v1/api/common/products", quiet).then((r) => setProducts(listOf(r.data))).catch(() => setProducts([]));
    axios.get("/v1/api/common/customers", quiet).then((r) => setCustomers(listOf(r.data))).catch(() => setCustomers([]));
  }, [load, canAdmin]);
  useEffect(() => {
    setListError(null);
    if (!from || !to) return;
    let stale = false;
    axios.get<{ rows: Row[]; base: number; tax: number }>(`${TCS_API}/register`, { params: { from, to } })
      .then((res) => { if (!stale) setRegister(Array.isArray(res.data?.rows) ? res.data : null); })
      .catch((err) => { if (!stale) { setListError(err); setRegister(null); ToasterService.error(apiError(err, tt("Could not load"))); } });
    return () => { stale = true; };
  }, [from, to, retry]);

  const send = async (request: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    try {
      await request();
      ToasterService.success(tt("Saved"));
      done();
      await load();
    } catch (err) {
      ToasterService.error(apiError(err, tt("Could not save")));
    } finally {
      setBusy(false);
    }
  };
  const saveProduct = (event: React.FormEvent) => {
    event.preventDefault();
    if (!productForm) return;
    if (!productForm.productId) return ToasterService.error(tt("Choose the product"));
    if (!productForm.ruleId) return ToasterService.error(tt("Choose what the goods are"));
    const productName = productForm.editing ?? nameOf(products.find((p) => String(p.id) === productForm.productId) ?? { id: Number(productForm.productId) });
    return send(() => axios.put(`${TCS_API}/products/${productForm.productId}`, { ruleId: Number(productForm.ruleId), productName }), () => setProductForm(null));
  };
  const saveBuyer = (event: React.FormEvent) => {
    event.preventDefault();
    if (!buyerForm) return;
    if (!buyerForm.customerId) return ToasterService.error(tt("Choose the customer"));
    const customerName = buyerForm.editing ?? nameOf(customers.find((c) => String(c.id) === buyerForm.customerId) ?? { id: Number(buyerForm.customerId) });
    return send(() => axios.put(`${TCS_API}/buyers/${buyerForm.customerId}`, {
      customerName, pan: buyerForm.pan.trim() || null, declarationNo: buyerForm.declarationNo.trim() || null, declarationTo: buyerForm.declarationTo || null,
    }), () => setBuyerForm(null));
  };
  const saveRule = (event: React.FormEvent) => {
    event.preventDefault();
    if (!ruleForm) return;
    const body = {
      code: ruleForm.code, name: ruleForm.name, rate: Number(ruleForm.rate), rateNoPan: Number(ruleForm.rateNoPan), unitAbove: ruleForm.unitAbove ? Number(ruleForm.unitAbove) : null,
      active: ruleForm.active,
    };
    void send(() => (ruleForm.id ? axios.put(`${TCS_API}/rules/${ruleForm.id}`, body) : axios.post(`${TCS_API}/rules`, body)), () => setRuleForm(null));
  };

  const actions = <T,>(edit: (row: T) => void, remove?: (row: T) => void): ColumnDef<T>[] => (canAdmin ? [{
    key: "actions", label: t("Actions"), ...right,
    render: (row: T) => (
      <div className="flex justify-end gap-0.5">
        <button type="button" className={iconButton} title={t("Edit")} aria-label={t("Edit")} onClick={() => edit(row)}><PencilSquareIcon className="h-4 w-4" /></button>
        {remove && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={t("Remove")} aria-label={t("Remove")} onClick={() => remove(row)}><TrashIcon className="h-4 w-4" /></button>}
      </div>
    ),
  } as ColumnDef<T>] : []);

  const rows = (register?.rows ?? []).map((r, id) => ({ ...r, id }));
  type R = (typeof rows)[number];
  const registerColumns: ColumnDef<R>[] = [
    { key: "date", label: t("Date"), sortable: true, render: (r) => <span className={text}>{dateLabel(r.date)}</span> },
    { key: "customerName", label: t("Customer"), sortable: true, render: (r) => <span className={text}>{r.customerName ?? "—"}<span className={`block text-xs ${r.pan ? "text-slate-500" : "text-amber-700"}`} dir="ltr">{r.pan ?? tt("No PAN")}</span></span> },
    { key: "reference", label: t("Invoice"), render: (r) => <span className={text}>{r.reference ?? "—"}</span> },
    { key: "code", label: tt("Goods"), sortable: true, render: (r) => <span className={text}>{r.code}</span> },
    { key: "base", label: tt("Amount with GST"), ...right, render: (r) => <span className={text}>{money(r.base, "INR")}</span> },
    { key: "rate", label: tt("Rate"), ...right, render: (r) => <span className={text}>{Number(r.rate)}%</span> },
    { key: "tax", label: tt("Tax"), ...right, render: (r) => <span className={`${text} font-semibold`}>{money(r.tax, "INR")}<span className="block text-xs font-normal text-slate-500">{tt(r.deposited ? "Deposited" : "Not deposited")}</span></span> },
  ];
  const productColumns: ColumnDef<TcsProduct>[] = [
    { key: "productName", label: t("Product"), sortable: true, render: (r) => <span className={`${text} font-medium`}>{r.productName ?? r.productId}</span> },
    { key: "rule", label: tt("Goods"), filterValueGetter: (r) => r.rule.code, render: (r) => <span className={text}>{r.rule.code} · {tt(r.rule.name)} · {Number(r.rule.rate)}%</span> },
    ...actions<TcsProduct>((r) => setProductForm({ productId: String(r.productId), ruleId: String(r.rule.id), editing: r.productName ?? String(r.productId) }),
      (r) => setRemoving({ url: `${TCS_API}/products/${r.productId}`, name: r.productName ?? String(r.productId) })),
  ];
  const buyerColumns: ColumnDef<Buyer>[] = [
    { key: "customerName", label: t("Customer"), sortable: true, render: (r) => <span className={`${text} font-medium`}>{r.customerName ?? r.customerId}</span> },
    { key: "pan", label: "PAN", render: (r) => <span className={text} dir="ltr">{r.pan ?? "—"}</span> },
    { key: "declarationNo", label: tt("Declaration (27C)"), render: (r) => <span className={text}>{r.declarationNo ? `${r.declarationNo} · ${dateLabel(r.declarationTo ?? undefined)}` : "—"}</span> },
    ...actions<Buyer>((r) => setBuyerForm({ customerId: String(r.customerId), editing: r.customerName ?? String(r.customerId), pan: r.pan ?? "", declarationNo: r.declarationNo ?? "", declarationTo: r.declarationTo ?? "" }),
      (r) => setRemoving({ url: `${TCS_API}/buyers/${r.customerId}`, name: r.customerName ?? String(r.customerId) })),
  ];
  const ruleColumns: ColumnDef<Rule>[] = [
    { key: "code", label: tt("Goods"), sortable: true, render: (r) => <span className={`${text} font-medium`}>{r.code}<span className="block text-xs font-normal text-slate-500">{tt(r.name)}{r.active === false ? ` · ${tt("Not in use")}` : ""}</span></span> },
    { key: "rate", label: tt("Rate %"), ...right, render: (r) => <span className={text}>{Number(r.rate)}</span> },
    { key: "rateNoPan", label: tt("Without PAN %"), ...right, render: (r) => <span className={text}>{Number(r.rateNoPan)}</span> },
    { key: "unitAbove", label: tt("Only when one costs more than"), ...right, render: (r) => <span className={text}>{r.unitAbove == null ? "—" : money(r.unitAbove, "INR")}</span> },
    ...actions<Rule>((r) => setRuleForm({ id: r.id, code: r.code, name: r.name, rate: String(r.rate), rateNoPan: String(r.rateNoPan), unitAbove: r.unitAbove == null ? "" : String(r.unitAbove), active: r.active !== false })),
  ];
  const add = !canAdmin ? undefined : view === "products" ? <AddButton onClick={() => setProductForm({ productId: "", ruleId: "", editing: null })} label={tt("Add product")} />
    : view === "buyers" ? <AddButton onClick={() => setBuyerForm({ customerId: "", editing: null, pan: "", declarationNo: "", declarationTo: "" })} label={tt("Add customer")} />
    : view === "rules" ? <AddButton onClick={() => setRuleForm({ id: null, code: "", name: "", rate: "", rateNoPan: "5", unitAbove: "", active: true })} label={tt("Add goods")} /> : undefined;
  const empty = (label: string) => <p className="py-8 text-center text-sm text-gray-500">{tt(label)}</p>;

  return (
    <>
      <PageMeta title={tt("TCS on sales")} description="India's tax collected on sales" />
      <PageBreadcrumb pageTitle={tt("TCS on sales")} actions={view === "register" ? (
        <div className="flex flex-wrap items-center gap-2">
          <input type="date" aria-label={tt("From")} className={dateInput} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label={tt("To")} className={dateInput} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      ) : add} />
      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${view === key ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
              {tt(label)}
            </button>
          ))}
        </div>
        {view === "register" && (
          <>
            <section className="flex justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm font-semibold text-slate-700 dark:border-gray-800 dark:bg-[#191919] dark:text-gray-200">
              <span>{tt("Tax collected")}</span><span>{money(register?.tax ?? 0, "INR")}</span>
            </section>
            <ReusableTable key="register" data={rows} loadError={listError} onRetry={() => setRetry((n) => n + 1)} columns={registerColumns} pageSize={10} searchable searchFields={["customerName", "pan", "reference"]} emptyState={empty("Nothing was collected in this period.")} />
          </>
        )}
        {view === "deposits" && <TdsDeposits collected />}
        {view === "return" && <TdsReturn collected />}
        {view === "products" && (
          <>
            <p className="text-xs text-slate-500">{tt("When an invoice with one of these products is issued, a second document (TCS debit note) asks the customer for the tax. Sales, GST and e-invoices don't change.")}</p>
            <ReusableTable key="products" data={tcsProducts} loadError={tcsProductsError} onRetry={load} columns={productColumns} pageSize={10} searchable searchFields={["productName"]} emptyState={empty("Tax is collected on no product.")} />
          </>
        )}
        {view === "buyers" && (
          <>
            <p className="text-xs text-slate-500">{tt("The PAN is read from the GSTIN. Add customers without one, or with a declaration that the goods are used to make things: then no tax is collected.")}</p>
            <ReusableTable key="buyers" data={buyers} loadError={tcsProductsError} onRetry={load} columns={buyerColumns} pageSize={10} searchable searchFields={["customerName", "pan"]} emptyState={empty("No customer is added.")} />
          </>
        )}
        {view === "rules" && (
          <>
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{tt("Check these with your accountant: they are the usual rates, and the law changes them.")}</p>
            <ReusableTable key="rules" data={rules} loadError={tcsProductsError} onRetry={load} columns={ruleColumns} pageSize={10} />
          </>
        )}
      </div>

      <PaginatedPopup isOpen={Boolean(productForm)} title={tt("Tax on a product")} onClose={() => setProductForm(null)} maxWidthClassName="max-w-lg" content={productForm && (
        <form onSubmit={saveProduct} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:px-5">
            {productForm.editing !== null
              ? <FloatingInput label={t("Product")} name="tcsProductName" disabled value={productForm.editing} onChange={() => undefined} />
              : <FloatingSelect1 label={t("Product")} name="tcsProductId" required value={productForm.productId}
                options={products.filter((p) => !tcsProducts.some((x) => x.productId === p.id)).map((p) => ({ id: String(p.id), name: nameOf(p) }))} onChange={(e) => setProductForm({ ...productForm, productId: e.target.value })} />}
            <FloatingSelect1 label={tt("Goods")} name="ruleId" required value={productForm.ruleId}
              options={rules.filter((r) => r.active !== false || String(r.id) === productForm.ruleId).map((r) => ({ id: String(r.id), name: `${r.code} · ${tt(r.name)} · ${Number(r.rate)}%` }))}
              onChange={(e) => setProductForm({ ...productForm, ruleId: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setProductForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />
      <PaginatedPopup isOpen={Boolean(buyerForm)} title={t("Customer")} onClose={() => setBuyerForm(null)} maxWidthClassName="max-w-2xl" content={buyerForm && (
        <form onSubmit={saveBuyer} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            {buyerForm.editing !== null
              ? <FloatingInput label={t("Customer")} name="tcsBuyerName" disabled value={buyerForm.editing} onChange={() => undefined} />
              : <FloatingSelect1 label={t("Customer")} name="tcsCustomerId" required value={buyerForm.customerId}
                options={customers.filter((c) => !buyers.some((x) => x.customerId === c.id)).map((c) => ({ id: String(c.id), name: nameOf(c) }))} onChange={(e) => setBuyerForm({ ...buyerForm, customerId: e.target.value })} />}
            <FloatingInput label="PAN" name="pan" value={buyerForm.pan} onChange={(e) => setBuyerForm({ ...buyerForm, pan: e.target.value.toUpperCase() })} />
            <FloatingInput label={tt("Declaration (27C)")} name="declarationNo" value={buyerForm.declarationNo} onChange={(e) => setBuyerForm({ ...buyerForm, declarationNo: e.target.value })} />
            <FloatingInput label={tt("Declaration to")} name="declarationTo" type="date" value={buyerForm.declarationTo} onChange={(e) => setBuyerForm({ ...buyerForm, declarationTo: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setBuyerForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />
      <PaginatedPopup isOpen={Boolean(ruleForm)} title={tt("Goods")} onClose={() => setRuleForm(null)} maxWidthClassName="max-w-2xl" content={ruleForm && (
        <form onSubmit={saveRule} className="flex flex-col">
          <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
            <FloatingInput label={tt("Collection code")} name="code" required value={ruleForm.code} onChange={(e) => setRuleForm({ ...ruleForm, code: e.target.value })} />
            <FloatingInput label={tt("Goods")} name="name" required value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
            <FloatingInput label={tt("Rate %")} name="rate" type="number" required value={ruleForm.rate} onChange={(e) => setRuleForm({ ...ruleForm, rate: e.target.value })} />
            <FloatingInput label={tt("Without PAN %")} name="rateNoPan" type="number" required value={ruleForm.rateNoPan} onChange={(e) => setRuleForm({ ...ruleForm, rateNoPan: e.target.value })} />
            <FloatingInput label={tt("Only when one costs more than")} name="unitAbove" type="number" value={ruleForm.unitAbove} onChange={(e) => setRuleForm({ ...ruleForm, unitAbove: e.target.value })} />
            <label className={`flex items-center gap-2 ${text}`}><input type="checkbox" checked={ruleForm.active} onChange={(e) => setRuleForm({ ...ruleForm, active: e.target.checked })} />{tt("In use")}</label>
          </div>
          <DialogFooter onCancel={() => setRuleForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />
      <ConfirmDialog isOpen={Boolean(removing)} title={t("Remove")} message={`${removing?.name ?? ""}. ${tt("What was collected stays.")}`} confirmLabel={t("Remove")} variant="danger"
        onCancel={() => setRemoving(null)} onConfirm={() => { if (removing) void send(() => axios.delete(removing.url), () => setRemoving(null)); }} />
    </>
  );
};

export default TcsPage;
