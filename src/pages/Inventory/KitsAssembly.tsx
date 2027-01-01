// Making products from components and taking them apart, by recipe (INV-4 step 1, backlog 9.3.7).
import { RowAction } from "../../components/common/RowAction";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { CalculatorIcon, WrenchScrewdriverIcon, ArrowUturnLeftIcon, EyeIcon, PencilSquareIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import PaginatedPopup from "../../components/common/unpopup";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDate, formatMoney } from "../../company/format";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import { DialogFooter } from "../Invoice/invoiceUi";
import ProductionReport from "./ProductionReport";
import ProductionOrders from "./ProductionOrders";
import { Assembly, CostNode, Kind, KitAvailable, PRODUCTION_API, Plan, Recipe, ta } from "./assemblyShared";

interface Named { id: number; name?: string; productName?: string; productCode?: string; active?: boolean; isActive?: boolean; stockItem?: boolean; consignmentType?: string | null }
interface ComponentForm { productId: string; quantity: string; wastePercent: string }
interface RecipeForm { id: number | null; productId: string; productName: string; quantityMade: string; labourCost: string; otherCost: string; notes: string; soldAsKit: boolean; components: ComponentForm[] }
interface MakeForm {
  kind: Kind; recipeId: string; warehouseId: string; quantity: string; date: string; labourCost: string; otherCost: string; batchNumber: string; expiryDate: string; serials: string; notes: string;
  used: Record<number, string>; componentSerials: Record<number, string>; clientReference: string;
}

const text = "text-sm text-slate-700 dark:text-gray-200";
const muted = "text-xs text-slate-500 dark:text-gray-400";
const right = { headerClassName: "text-right", className: "text-right" };
const iconButton = "rounded-lg p-1.5 text-slate-400 hover:bg-cyan-50 hover:text-cyan-600";
const field = "h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const area = "w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-700 dark:border-gray-700 dark:bg-[#191919] dark:text-gray-200";
const th = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v, { currency: companyCurrency() }));
const asArray = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: T[] })?.content) ? (data as { content: T[] }).content : []);
const numbers = (s: string | undefined) => (s ?? "").split(/[\n,]/).map((x) => x.trim()).filter(Boolean);
const productLabel = (p: Named) => `${p.productCode ?? ""} ${p.productName ?? p.name ?? p.id}`.trim();
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const reference = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

const KitsAssembly: React.FC = () => {
  const { canCreate, canUpdate, canDelete } = usePermissions("INVENTORY");
  const [view, setView] = useState<"assemblies" | "orders" | "recipes" | "report">("assemblies");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [listError, setListError] = useState<unknown>(null);
  const [assemblies, setAssemblies] = useState<Assembly[]>([]);
  const [products, setProducts] = useState<Named[]>([]);
  const [warehouses, setWarehouses] = useState<Named[]>([]);
  const [busy, setBusy] = useState(false);
  const [recipeForm, setRecipeForm] = useState<RecipeForm | null>(null);
  const [makeForm, setMakeForm] = useState<MakeForm | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [planError, setPlanError] = useState("");
  const [open, setOpen] = useState<Assembly | null>(null);
  const [undoing, setUndoing] = useState<{ assembly: Assembly; reason: string } | null>(null);
  const [removing, setRemoving] = useState<Recipe | null>(null);
  const [kits, setKits] = useState<KitAvailable[]>([]);
  const [cost, setCost] = useState<CostNode | null>(null);

  const load = useCallback(async () => {
    setListError(null);
    try {
      const [r, a] = await Promise.all([axios.get(`${PRODUCTION_API}/recipes`), axios.get(`${PRODUCTION_API}/assemblies`)]);
      setRecipes(asArray<Recipe>(r.data));
      setAssemblies(asArray<Assembly>(a.data));
      const k = asArray<Recipe>(r.data).some((x) => x.soldAsKit) ? await axios.get("/v1/api/inventory/stock-levels/kits").catch(() => null) : null;
      setKits(asArray<KitAvailable>(k?.data));
    } catch (err) {
      setListError(err);
      ToasterService.error(ta("Could not load"), apiError(err, ""));
    }
  }, []);
  useEffect(() => {
    void load();
    axios.get("/v1/api/common/products").then((r) => setProducts(asArray<Named>(r.data))).catch(() => setProducts([]));
    axios.get("/v1/api/inventory/warehouses").then((r) => setWarehouses(asArray<Named>(r.data))).catch(() => setWarehouses([]));
  }, [load]);

  const makeable = useMemo(() => recipes.filter((r) => !r.soldAsKit), [recipes]);
  const stockProducts = useMemo(() => products.filter((p) => p.active !== false && p.stockItem !== false), [products]);
  const own = useMemo(() => warehouses.filter((w) => !w.consignmentType && w.active !== false && w.isActive !== false), [warehouses]);

  // What it needs and costs, as the choice changes
  const { kind, recipeId, warehouseId, quantity } = makeForm ?? { kind: "MAKE" as Kind, recipeId: "", warehouseId: "", quantity: "" };
  useEffect(() => {
    setPlan(null);
    setPlanError("");
    if (!recipeId || !warehouseId || !(Number(quantity) > 0) || !Number.isInteger(Number(quantity))) return;
    let stale = false;
    const timer = setTimeout(() => {
      axios.get<Plan>(`${PRODUCTION_API}/recipes/${recipeId}/plan`, { params: { warehouseId, quantity, kind } })
        .then((res) => { if (!stale && Array.isArray(res.data?.lines)) setPlan(res.data); })
        .catch((err) => { if (!stale) setPlanError(apiError(err, ta("Could not load"))); });
    }, 300);
    return () => { stale = true; clearTimeout(timer); };
  }, [kind, recipeId, warehouseId, quantity]);

  const send = async (request: () => Promise<unknown>, done: () => void, message: string) => {
    setBusy(true);
    try {
      await request();
      ToasterService.success(ta(message));
      done();
      await load();
    } catch (err) {
      ToasterService.error(ta("Could not save"), apiError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const editRecipe = (r: Recipe) => setRecipeForm({
    id: r.id, productId: String(r.productId), productName: r.productName, quantityMade: String(r.quantityMade), labourCost: String(r.labourCost), otherCost: String(r.otherCost), notes: r.notes ?? "", soldAsKit: r.soldAsKit,
    components: r.components.map((c) => ({ productId: String(c.productId), quantity: String(Number(c.quantity)), wastePercent: String(Number(c.wastePercent)) })),
  });
  const saveRecipe = (event: React.FormEvent) => {
    event.preventDefault();
    if (!recipeForm) return;
    if (!recipeForm.productId) return ToasterService.error(ta("Choose the product"));
    const body = {
      productId: Number(recipeForm.productId), quantityMade: Number(recipeForm.quantityMade), labourCost: Number(recipeForm.labourCost || 0), otherCost: Number(recipeForm.otherCost || 0),
      notes: recipeForm.notes.trim() || null, soldAsKit: recipeForm.soldAsKit,
      components: recipeForm.components.filter((c) => c.productId).map((c) => ({ productId: Number(c.productId), quantity: Number(c.quantity), wastePercent: Number(c.wastePercent || 0) })),
    };
    void send(() => (recipeForm.id ? axios.put(`${PRODUCTION_API}/recipes/${recipeForm.id}`, body) : axios.post(`${PRODUCTION_API}/recipes`, body)), () => setRecipeForm(null), "Saved");
  };
  const setComponent = (index: number, change: Partial<ComponentForm>) =>
    setRecipeForm((f) => f && ({ ...f, components: f.components.map((c, i) => (i === index ? { ...c, ...change } : c)) }));

  const showCost = async (r: Recipe) => {
    try {
      setCost((await axios.get<CostNode>(`${PRODUCTION_API}/recipes/${r.id}/cost`)).data);
    } catch (err) {
      ToasterService.error(ta("Could not load"), apiError(err, ""));
    }
  };
  const costRows = (node: CostNode, depth: number, quantity: number, key: string): React.ReactNode[] => [
    <tr key={key} className="border-t border-slate-100 dark:border-gray-800">
      <td className={`p-2 ${text} ${depth === 0 ? "font-semibold" : ""}`} style={{ paddingInlineStart: `${0.5 + depth * 1.25}rem` }}>{node.productName}</td>
      <td className={`p-2 text-end ${text}`}>{Number(quantity.toFixed(4))}</td>
      <td className={`p-2 text-end ${text}`}>{money(node.stockCost)}</td>
      <td className={`p-2 text-end ${text}`}>{node.hasRecipe ? money(node.labourAndOther) : "—"}</td>
      <td className={`p-2 text-end ${text}`}>{money(node.recipeCost)}</td>
      <td className={`p-2 text-end ${text} font-semibold`}>{node.recipeCost == null ? "—" : money(node.recipeCost * quantity)}</td>
    </tr>,
    ...node.components.flatMap((c, i) => costRows(c, depth + 1, quantity * Number(c.quantity), `${key}-${i}`)),
  ];

  const startMaking = (recipe?: Recipe) => setMakeForm({
    kind: "MAKE", recipeId: recipe ? String(recipe.id) : "", warehouseId: own.length === 1 ? String(own[0].id) : "", quantity: "1", date: today(), labourCost: "", otherCost: "", batchNumber: "",
    expiryDate: "", serials: "", notes: "", used: {}, componentSerials: {}, clientReference: reference(),
  });
  const post = (event: React.FormEvent) => {
    event.preventDefault();
    if (!makeForm) return;
    if (!makeForm.recipeId || !makeForm.warehouseId) return ToasterService.error(ta("Choose the recipe and the warehouse"));
    if (!plan) return ToasterService.error(planError || ta("Enter the quantity"));
    const apart = makeForm.kind === "TAKE_APART";
    const lines = plan.lines.map((l) => ({ productId: l.productId, quantity: makeForm.used[l.productId] ? Number(makeForm.used[l.productId]) : null, serialNumbers: numbers(makeForm.componentSerials[l.productId]) }));
    void send(() => axios.post(`${PRODUCTION_API}/assemblies`, {
      kind: makeForm.kind, recipeId: Number(makeForm.recipeId), warehouseId: Number(makeForm.warehouseId), quantity: Number(makeForm.quantity), date: makeForm.date || null,
      labourCost: !apart && makeForm.labourCost !== "" ? Number(makeForm.labourCost) : null, otherCost: !apart && makeForm.otherCost !== "" ? Number(makeForm.otherCost) : null,
      batchNumber: makeForm.batchNumber.trim() || null, expiryDate: makeForm.expiryDate || null, serialNumbers: numbers(makeForm.serials), lines, notes: makeForm.notes.trim() || null,
      clientReference: makeForm.clientReference,
    }), () => setMakeForm(null), "Posted");
  };

  const status = (a: Assembly) => (a.undoneOn ? "Undone" : a.kind === "MAKE" ? "Made" : "Taken apart");
  const assemblyColumns: ColumnDef<Assembly>[] = [
    { key: "number", label: ta("Number"), sortable: true, render: (a) => <span className={`${text} font-medium`}>{a.number}<span className={`block ${muted}`}>{formatDate(a.date)}</span></span> },
    { key: "productName", label: ta("Product"), sortable: true, render: (a) => <span className={text}>{a.productName}{a.batchNumber ? <span className={`block ${muted}`}>{a.batchNumber}</span> : null}</span> },
    { key: "warehouseName", label: ta("Warehouse"), sortable: true, render: (a) => <span className={text}>{a.warehouseName}</span> },
    { key: "quantity", label: ta("Quantity"), ...right, render: (a) => <span className={text}>{a.quantity}</span> },
    { key: "unitCost", label: ta("Cost of one"), ...right, render: (a) => <span className={text}>{money(a.unitCost)}</span> },
    { key: "totalCost", label: ta("Total cost"), ...right, render: (a) => <span className={`${text} font-semibold`}>{money(a.totalCost)}</span> },
    { key: "kind", label: t("Status"), filterValueGetter: (a) => ta(status(a)), render: (a) => <span className={a.undoneOn ? "text-sm text-amber-700" : text}>{ta(status(a))}</span> },
    { key: "actions", label: t("Actions"), ...right, render: (a) => (
      <div className="flex justify-end gap-0.5">
        <button type="button" className={iconButton} title={ta("Details")} aria-label={ta("Details")} onClick={() => setOpen(a)}><EyeIcon className="h-4 w-4" /></button>
        {canDelete && !a.undoneOn && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={ta("Undo")} aria-label={ta("Undo")} onClick={() => setUndoing({ assembly: a, reason: "" })}><ArrowUturnLeftIcon className="h-4 w-4" /></button>}
      </div>
    ) },
  ];
  const recipeColumns: ColumnDef<Recipe>[] = [
    { key: "productName", label: ta("Product"), sortable: true, render: (r) => <span className={`${text} font-medium`}>{r.productName}<span className={`block ${muted}`}>{ta("Version")} {r.version}{r.soldAsKit ? ` · ${ta("Sold as a kit")}` : ""}</span></span> },
    { key: "quantityMade", label: ta("Recipe makes"), ...right, render: (r) => <span className={text}>{r.quantityMade}</span> },
    { key: "components", label: ta("Components"), filterValueGetter: (r) => r.components.map((c) => c.productName ?? "").join(" "),
      render: (r) => <span className={text}>{r.components.map((c) => `${Number(c.quantity)} × ${c.productName ?? c.productId}`).join(", ")}</span> },
    { key: "available", label: ta("Kits free"), filterValueGetter: () => "", render: (r) => <span className={text}>{!r.soldAsKit ? "—" : kits.filter((x) => x.productId === r.productId).map((x) => `${x.warehouse.name}: ${x.available}`).join(", ") || "0"}</span> },
    { key: "labourCost", label: ta("Labour and other cost"), ...right, render: (r) => <span className={text}>{money(Number(r.labourCost) + Number(r.otherCost))}</span> },
    { key: "actions", label: t("Actions"), ...right, render: (r) => (
      <div className="flex justify-end gap-0.5">
        <RowAction icon={CalculatorIcon} label={ta("Cost")} onClick={() => void showCost(r)} />
        {canCreate && !r.soldAsKit && <RowAction icon={WrenchScrewdriverIcon} tone="next" label={ta("Make")} onClick={() => startMaking(r)} />}
        {canUpdate && <button type="button" className={iconButton} title={t("Edit")} aria-label={t("Edit")} onClick={() => editRecipe(r)}><PencilSquareIcon className="h-4 w-4" /></button>}
        {canDelete && <button type="button" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" title={t("Remove")} aria-label={t("Remove")} onClick={() => setRemoving(r)}><TrashIcon className="h-4 w-4" /></button>}
      </div>
    ) },
  ];
  const apart = kind === "TAKE_APART";
  const empty = (label: string) => <p className="py-8 text-center text-sm text-gray-500">{ta(label)}</p>;
  const figure = (label: string, value: React.ReactNode) => <div><p className={muted}>{ta(label)}</p><p className={`${text} font-semibold`}>{value}</p></div>;

  return (
    <>
      <PageMeta title={ta("Kits & Assembly")} description="Making products from components" />
      <PageBreadcrumb pageTitle={ta("Kits & Assembly")} actions={!canCreate || view === "orders" || view === "report" ? undefined : view === "recipes"
        ? <AddButton label={ta("Add recipe")} onClick={() => setRecipeForm({ id: null, productId: "", productName: "", quantityMade: "1", labourCost: "0", otherCost: "0", notes: "", soldAsKit: false, components: [{ productId: "", quantity: "1", wastePercent: "0" }] })} />
        : makeable.length > 0 ? <AddButton short={false} label={ta("Make or take apart")} onClick={() => startMaking()} /> : undefined} />
      <div className="w-full max-w-none space-y-4 py-4">
        <div className="flex flex-wrap items-center gap-2">
          {([["assemblies", "Assemblies"], ["orders", "Production orders"], ["recipes", "Recipes"], ["report", "Report"]] as const).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => setView(key)}
              className={`filter-button h-9 rounded-lg border px-3 text-sm font-medium ${view === key ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>{ta(label)}</button>
          ))}
        </div>
        {view === "report" ? <ProductionReport /> : view === "orders" ? <ProductionOrders recipes={makeable} warehouses={own} /> : view === "assemblies"
          ? <ReusableTable key="assemblies" data={assemblies} loadError={listError} onRetry={load} columns={assemblyColumns} pageSize={10} searchable searchFields={["number", "productName", "batchNumber"]}
              emptyState={empty(recipes.length ? "Nothing has been made yet." : "No recipes yet. Add one to make a product from its components.")} />
          : <ReusableTable key="recipes" data={recipes} loadError={listError} onRetry={load} columns={recipeColumns} pageSize={10} searchable searchFields={["productName"]} emptyState={empty("No recipes yet. Add one to make a product from its components.")} />}
      </div>

      <PaginatedPopup isOpen={Boolean(recipeForm)} title={ta(recipeForm?.id ? "Change recipe" : "Recipe")} onClose={() => setRecipeForm(null)} maxWidthClassName="max-w-3xl" content={recipeForm && (
        <form onSubmit={saveRecipe} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {recipeForm.id
                ? <FloatingInput label={ta("Product")} name="recipeProduct" disabled value={recipeForm.productName} onChange={() => undefined} />
                : <FloatingSelect1 label={ta("Product")} name="recipeProduct" required value={recipeForm.productId} options={stockProducts.filter((p) => !recipes.some((r) => r.productId === p.id)).map((p) => ({ id: String(p.id), name: productLabel(p) }))}
                  onChange={(e) => setRecipeForm({ ...recipeForm, productId: e.target.value })} />}
              <FloatingInput label={ta("Recipe makes")} name="quantityMade" type="number" required value={recipeForm.quantityMade} onChange={(e) => setRecipeForm({ ...recipeForm, quantityMade: e.target.value })} />
              <FloatingInput label={`${ta("Labour cost")} (${ta("For the whole recipe")})`} name="labourCost" type="number" value={recipeForm.labourCost} onChange={(e) => setRecipeForm({ ...recipeForm, labourCost: e.target.value })} />
              <FloatingInput label={`${ta("Other cost")} (${ta("For the whole recipe")})`} name="otherCost" type="number" value={recipeForm.otherCost} onChange={(e) => setRecipeForm({ ...recipeForm, otherCost: e.target.value })} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr><th className={th}>{ta("Component")}</th><th className={`${th} w-28`}>{ta("Quantity")}</th><th className={`${th} w-24`}>{ta("Waste %")}</th><th className="w-8" /></tr></thead>
                <tbody>
                  {recipeForm.components.map((c, i) => (
                    <tr key={i}>
                      <td className="p-1">
                        <select aria-label={ta("Component")} className={field} value={c.productId} onChange={(e) => setComponent(i, { productId: e.target.value })}>
                          <option value="">{t("Select")}</option>
                          {stockProducts.filter((p) => String(p.id) !== recipeForm.productId && (String(p.id) === c.productId || !recipeForm.components.some((x) => x.productId === String(p.id)))).map((p) => <option key={p.id} value={p.id}>{productLabel(p)}</option>)}
                        </select>
                      </td>
                      <td className="p-1"><input aria-label={ta("Quantity")} type="number" min="0" step="any" className={field} value={c.quantity} onChange={(e) => setComponent(i, { quantity: e.target.value })} /></td>
                      <td className="p-1"><input aria-label={ta("Waste %")} type="number" min="0" max="100" step="any" className={field} value={c.wastePercent} onChange={(e) => setComponent(i, { wastePercent: e.target.value })} /></td>
                      <td className="p-1"><button type="button" aria-label={t("Remove")} className={iconButton} onClick={() => setRecipeForm({ ...recipeForm, components: recipeForm.components.filter((_, x) => x !== i) })}><TrashIcon className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button type="button" className="mt-1 text-sm font-medium text-cyan-700 hover:underline" onClick={() => setRecipeForm({ ...recipeForm, components: [...recipeForm.components, { productId: "", quantity: "1", wastePercent: "0" }] })}>+ {ta("Add component")}</button>
            </div>
            <FloatingInput label={ta("Notes")} name="notes" value={recipeForm.notes} onChange={(e) => setRecipeForm({ ...recipeForm, notes: e.target.value })} />
            <label className={`flex items-center gap-2 ${text}`}><input type="checkbox" checked={recipeForm.soldAsKit} onChange={(e) => setRecipeForm({ ...recipeForm, soldAsKit: e.target.checked })} />{ta("Sold as a kit: one line, its components are reserved and dispatched")}</label>
            {recipeForm.soldAsKit && <p className={muted}>{ta("The kit has no stock of its own and is not made. Its price is the product's own price. Products with serial numbers can't be in it.")}</p>}
            <p className={muted}>{ta("Once something was made with a recipe, a change becomes its next version.")}</p>
          </div>
          <DialogFooter onCancel={() => setRecipeForm(null)} submitLabel={t("Save")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(makeForm)} title={ta("Make or take apart")} onClose={() => setMakeForm(null)} maxWidthClassName="max-w-4xl" content={makeForm && (
        <form onSubmit={post} className="flex flex-col">
          <div className="space-y-4 px-4 py-4 sm:px-5">
            <div className="flex gap-2">
              {(["MAKE", "TAKE_APART"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={makeForm.kind === k} onClick={() => setMakeForm({ ...makeForm, kind: k, used: {}, componentSerials: {} })}
                  className={`h-9 rounded-lg border px-3 text-sm font-medium ${makeForm.kind === k ? "border-cyan-500 bg-cyan-50 text-cyan-700" : "border-slate-300 bg-white text-slate-600"}`}>{ta(k === "MAKE" ? "Make" : "Take apart")}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FloatingSelect1 label={ta("Product")} name="recipeId" required value={makeForm.recipeId} options={makeable.map((r) => ({ id: String(r.id), name: r.productName }))}
                onChange={(e) => setMakeForm({ ...makeForm, recipeId: e.target.value, used: {}, componentSerials: {} })} />
              <FloatingSelect1 label={ta("Warehouse")} name="warehouseId" required value={makeForm.warehouseId} options={own.map((w) => ({ id: String(w.id), name: w.name ?? String(w.id) }))}
                onChange={(e) => setMakeForm({ ...makeForm, warehouseId: e.target.value })} />
              <FloatingInput label={ta("Quantity")} name="quantity" type="number" required value={makeForm.quantity} onChange={(e) => setMakeForm({ ...makeForm, quantity: e.target.value, used: {} })} />
              <FloatingInput label={ta("Date")} name="date" type="date" required value={makeForm.date} onChange={(e) => setMakeForm({ ...makeForm, date: e.target.value })} />
            </div>
            {planError && <p role="alert" className="text-sm text-red-600">{planError}</p>}
            {plan && (
              <>
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 p-3 sm:grid-cols-3 lg:grid-cols-6 dark:border-gray-800">
                  {figure("In stock", plan.onHand)}
                  {!apart && figure("Can make", plan.canMake)}
                  {figure("Material cost", money(plan.materialCost))}
                  {!apart && figure("Labour and other cost", money(Number(makeForm.labourCost === "" ? plan.labourCost : makeForm.labourCost) + Number(makeForm.otherCost === "" ? plan.otherCost : makeForm.otherCost)))}
                  {figure("Cost of one", money(plan.unitCost))}
                </div>
                {!apart && plan.lines.some((l) => l.shortBy > 0) && <p role="alert" className="text-sm text-amber-700">{ta("Not enough components in this warehouse.")}</p>}
                {!apart && plan.lines.some((l) => l.needed > 0 && l.unitCost == null && l.available > 0) && <p role="alert" className="text-sm text-amber-700">{ta("A component has no cost yet, so it can't be used.")}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead><tr><th className={th}>{ta("Component")}</th><th className={th}>{ta("By recipe")}</th><th className={th}>{ta("Free")}</th>{!apart && <th className={th}>{ta("Short by")}</th>}
                      <th className={`${th} w-28`}>{ta(apart ? "Comes back" : "Used")}</th></tr></thead>
                    <tbody>
                      {plan.lines.map((l) => (
                        <tr key={l.productId} className="border-t border-slate-100 align-top dark:border-gray-800">
                          <td className={`p-2 ${text}`}>{l.productName}
                            {l.serialTracked && <textarea aria-label={ta("Serial numbers, one a line")} placeholder={ta("Serial numbers, one a line")} rows={2} className={`mt-1 ${area}`} value={makeForm.componentSerials[l.productId] ?? ""}
                              onChange={(e) => setMakeForm({ ...makeForm, componentSerials: { ...makeForm.componentSerials, [l.productId]: e.target.value } })} />}
                          </td>
                          <td className={`p-2 ${text}`}>{l.needed}</td>
                          <td className={`p-2 ${text}`}>{l.available}</td>
                          {!apart && <td className={`p-2 text-sm ${l.shortBy > 0 ? "font-semibold text-red-600" : "text-slate-400"}`}>{l.shortBy || "—"}</td>}
                          <td className="p-1"><input aria-label={ta(apart ? "Comes back" : "Used")} type="number" min="0" className={field} placeholder={String(l.needed)} value={makeForm.used[l.productId] ?? ""}
                            onChange={(e) => setMakeForm({ ...makeForm, used: { ...makeForm.used, [l.productId]: e.target.value } })} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!apart && plan.lines.some((l) => l.batchTracked) && <p className={`mt-1 ${muted}`}>{ta("Batch components are used first-expiring first.")}</p>}
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {!apart && <FloatingInput label={ta("Labour cost")} name="makeLabour" type="number" value={makeForm.labourCost === "" ? String(plan.labourCost) : makeForm.labourCost} onChange={(e) => setMakeForm({ ...makeForm, labourCost: e.target.value })} />}
                  {!apart && <FloatingInput label={ta("Other cost")} name="makeOther" type="number" value={makeForm.otherCost === "" ? String(plan.otherCost) : makeForm.otherCost} onChange={(e) => setMakeForm({ ...makeForm, otherCost: e.target.value })} />}
                  {!apart && plan.batchTracked && <FloatingInput label={`${ta("Batch number")} (${ta("Empty = the assembly number")})`} name="batchNumber" value={makeForm.batchNumber} onChange={(e) => setMakeForm({ ...makeForm, batchNumber: e.target.value })} />}
                  {!apart && plan.batchTracked && <FloatingInput label={ta("Expiry date")} name="expiryDate" type="date" required={plan.expiryTracked} value={makeForm.expiryDate} onChange={(e) => setMakeForm({ ...makeForm, expiryDate: e.target.value })} />}
                </div>
                {plan.serialTracked && (
                  <label className="block">
                    <span className={muted}>{ta(apart ? "Serial numbers of what is taken apart" : "Serial numbers of what is made")}</span>
                    <textarea rows={3} className={area} placeholder={ta("Serial numbers, one a line")} value={makeForm.serials} onChange={(e) => setMakeForm({ ...makeForm, serials: e.target.value })} />
                  </label>
                )}
                <FloatingInput label={ta("Notes")} name="makeNotes" value={makeForm.notes} onChange={(e) => setMakeForm({ ...makeForm, notes: e.target.value })} />
              </>
            )}
          </div>
          <DialogFooter onCancel={() => setMakeForm(null)} submitLabel={ta("Post")} busy={busy} />
        </form>
      )} />

      <PaginatedPopup isOpen={Boolean(open)} title={open ? `${open.number} · ${ta(status(open))}` : ""} onClose={() => setOpen(null)} maxWidthClassName="max-w-3xl" content={open && (
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {figure("Product", open.productName)}
            {figure("Quantity", open.quantity)}
            {figure("Warehouse", open.warehouseName)}
            {figure("Material cost", money(open.materialCost))}
            {figure("Labour and other cost", money(open.labourCost + open.otherCost))}
            {figure("Total cost", money(open.totalCost))}
            {open.batchNumber && figure("Batch number", open.batchNumber)}
          </div>
          {open.serialNumbers.length > 0 && <p className={muted}>{open.serialNumbers.join(", ")}</p>}
          <table className="w-full">
            <thead><tr><th className={th}>{ta("Component")}</th><th className={th}>{ta("By recipe")}</th><th className={th}>{ta(open.kind === "MAKE" ? "Used" : "Comes back")}</th><th className={th}>{ta("Total cost")}</th></tr></thead>
            <tbody>{open.lines.map((l) => (
              <tr key={l.productId} className="border-t border-slate-100 dark:border-gray-800">
                <td className={`p-2 ${text}`}>{l.productName}{l.serialNumbers.length > 0 && <span className={`block ${muted}`}>{l.serialNumbers.join(", ")}</span>}</td>
                <td className={`p-2 ${text}`}>{l.recipeQuantity}</td>
                <td className={`p-2 text-sm ${l.quantity !== l.recipeQuantity ? "font-semibold text-amber-700" : "text-slate-700 dark:text-gray-200"}`}>{l.quantity}</td>
                <td className={`p-2 ${text}`}>{money(l.totalCost)}</td>
              </tr>
            ))}</tbody>
          </table>
          {open.notes && <p className={text}>{open.notes}</p>}
          {open.undoneOn && <p className="text-sm text-amber-700">{ta("Undone")} · {formatDate(open.undoneOn)} · {open.undoneBy} · {open.undoReason}</p>}
        </div>
      )} />

      <PaginatedPopup isOpen={Boolean(cost)} title={cost ? `${ta("Cost")} · ${cost.productName}` : ""} onClose={() => setCost(null)} maxWidthClassName="max-w-4xl" content={cost && (
        <div className="space-y-2 overflow-x-auto px-4 py-4 sm:px-5">
          <table className="w-full">
            <thead><tr><th className={th}>{ta("Product")}</th><th className={`${th} text-end`}>{ta("Quantity")}</th><th className={`${th} text-end`}>{ta("Average cost in stock")}</th><th className={`${th} text-end`}>{ta("Labour and other cost")}</th>
              <th className={`${th} text-end`}>{ta("Cost of one by recipe")}</th><th className={`${th} text-end`}>{ta("Total cost")}</th></tr></thead>
            <tbody>{costRows(cost, 0, 1, "r")}</tbody>
          </table>
          <p className={muted}>{ta("For one unit, waste included, from the lowest level up. What has no recipe counts at its average cost in stock.")}</p>
        </div>
      )} />

      <PaginatedPopup isOpen={Boolean(undoing)} title={undoing ? `${ta("Undo")} ${undoing.assembly.number}` : ""} onClose={() => setUndoing(null)} maxWidthClassName="max-w-lg" content={undoing && (
        <form className="flex flex-col" onSubmit={(e) => { e.preventDefault(); void send(() => axios.post(`${PRODUCTION_API}/assemblies/${undoing.assembly.id}/undo`, { reason: undoing.reason }), () => setUndoing(null), "Saved"); }}>
          <div className="space-y-3 px-4 py-4 sm:px-5">
            <p className={text}>{ta(undoing.assembly.kind === "MAKE" ? "The components go back into stock and what was made leaves it, at today's date." : "The product goes back into stock and its components leave it, at today's date.")}</p>
            <FloatingInput label={ta("Why is it undone?")} name="reason" required value={undoing.reason} onChange={(e) => setUndoing({ ...undoing, reason: e.target.value })} />
          </div>
          <DialogFooter onCancel={() => setUndoing(null)} submitLabel={ta("Undo")} busy={busy} />
        </form>
      )} />
      <ConfirmDialog isOpen={Boolean(removing)} title={ta("Remove the recipe?")} message={`${removing?.productName ?? ""}. ${ta("What was made with it stays.")}`} confirmLabel={t("Remove")} variant="danger"
        onCancel={() => setRemoving(null)} onConfirm={() => { if (removing) void send(() => axios.delete(`${PRODUCTION_API}/recipes/${removing.id}`), () => setRemoving(null), "Saved"); }} />
    </>
  );
};

export default KitsAssembly;
