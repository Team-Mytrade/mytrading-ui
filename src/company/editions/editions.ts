import axios from "axios";
import { language, t } from "../../i18n/i18n";

/**
 * Industry editions (LEAD-16). An edition is a pack the company's administrator applies: product categories,
 * product attributes (custom fields), price lists, charge items, saved reports and a dashboard. It is added through
 * the pages' own APIs as the signed-in administrator, so their rights apply and nothing new opens on the server; it
 * only adds, skips what is already there (by code or name) and can be run again. user-service keeps the company's
 * industry and which editions were applied (with an audit line).
 */
export type Industry = "BUILDING_MATERIALS" | "ELECTRICAL" | "FMCG";

export interface IndustryView {
  industry: Industry | null;
  editions: Industry[];
  available: Industry[];
}

const INDUSTRY_API = "/v1/api/user/company/industry";
export const industryApi = {
  get: () => axios.get<IndustryView>(INDUSTRY_API, { skipSessionExpiredHandling: true } as object).then((r) => r.data),
  choose: (industry: Industry | null) => axios.put<IndustryView>(INDUSTRY_API, { industry: industry ?? "GENERAL" }).then((r) => r.data),
  applied: (edition: Industry, added: Record<string, number>) =>
    axios.post<IndustryView>(`${INDUSTRY_API}/applied`, { edition, added }).then((r) => r.data),
};

// ── what a pack holds ──

export interface PackCategory { code: string; shortCode: string; name: string; description: string }
/** A custom field; on products unless recordType says otherwise (e.g. SALES_ORDER). */
export interface PackField {
  label: string; labelAr: string; type: "TEXT" | "LONG_TEXT" | "NUMBER" | "CHOICE"; choices?: string[]; helpText?: string;
  recordType?: "PRODUCT" | "QUOTATION" | "SALES_ORDER";
}
const recordOf = (f: PackField) => f.recordType ?? "PRODUCT";
export const RECORD_NAMES: Record<string, string> = { PRODUCT: "Products", QUOTATION: "Quotations", SALES_ORDER: "Sales orders" };
export interface PackPriceList { name: string; notes: string }
export interface PackCharge { name: string; category: string; uom: "PIECES" | "METER" | "KILOGRAM"; description: string }
/** A unit offered on a product's Units tab when its base unit is `base` (factor = how many base units). */
export interface PackUnit { unit: string; base: string; factor: number; note: string }
/** A saved report; "{field:Label}" in a key is the id of that attribute once made. */
export interface PackReport {
  name: string;
  design: Record<string, unknown>;
  show: "number" | "bars" | "table";
}
/** Something to set by hand on its own page (no back door): shown after applying. */
export interface PackSuggestion { text: string; route: string; action: string }

export interface Edition {
  industry: Industry;
  title: string;
  summary: string;
  categories: PackCategory[];
  fields: PackField[];
  priceLists: PackPriceList[];
  charges: PackCharge[];
  units: PackUnit[];
  reports: PackReport[];
  dashboard: string;
  suggestions: PackSuggestion[];
}

export const BUILDING_MATERIALS: Edition = {
  industry: "BUILDING_MATERIALS",
  title: "Building materials",
  summary: "For traders of steel, cement, blocks, aggregates, tiles, plumbing, paint and timber who sell to contractors on credit and deliver to site.",
  categories: [
    { code: "BMSTEEL", shortCode: "STL", name: "Steel and rebar", description: "Rebar, mesh, binding wire, structural sections" },
    { code: "BMCEMENT", shortCode: "CEM", name: "Cement and blocks", description: "Cement, ready mix, blocks, bricks" },
    { code: "BMAGGR", shortCode: "AGG", name: "Sand and aggregates", description: "Sand, gravel, aggregates" },
    { code: "BMTILES", shortCode: "TIL", name: "Tiles", description: "Floor and wall tiles, adhesives, grout" },
    { code: "BMPLUMB", shortCode: "PLB", name: "Plumbing", description: "Pipes, fittings, valves, tanks" },
    { code: "BMPAINT", shortCode: "PNT", name: "Paint", description: "Paint, primers, waterproofing" },
    { code: "BMTIMBER", shortCode: "TMB", name: "Timber", description: "Plywood, timber, formwork" },
    { code: "BMTOOLS", shortCode: "TLS", name: "Tools", description: "Hand and power tools, safety gear" },
    { code: "BMCHARGES", shortCode: "CHG", name: "Charges and services", description: "Delivery, cutting and bending" },
  ],
  fields: [
    { label: "Grade", labelAr: "الدرجة", type: "CHOICE", choices: ["B500B", "B500C", "Fe500", "Fe500D", "Grade 60", "OPC 42.5", "OPC 52.5", "SRC"],
      helpText: "Steel or cement grade" },
    { label: "Size / diameter", labelAr: "المقاس / القطر", type: "TEXT", helpText: "e.g. 12 mm, 20 x 20 cm" },
    { label: "Length", labelAr: "الطول", type: "TEXT", helpText: "e.g. 12 m" },
    { label: "Thickness", labelAr: "السماكة", type: "TEXT", helpText: "e.g. 18 mm, 200 mm block" },
  ],
  priceLists: [
    { name: "Contractor", notes: "Prices for contractors on account (building materials edition)" },
    { name: "Retail", notes: "Walk-in and cash prices (building materials edition)" },
  ],
  charges: [
    { name: "Delivery charge", category: "BMCHARGES", uom: "PIECES", description: "Delivery to site, per trip" },
    { name: "Cutting and bending", category: "BMCHARGES", uom: "KILOGRAM", description: "Cutting and bending of rebar, per kg" },
  ],
  units: [
    { unit: "TON", base: "KILOGRAM", factor: 1000, note: "1 ton = 1,000 kg" },
    { unit: "BAG", base: "KILOGRAM", factor: 50, note: "Cement bag of 50 kg" },
    { unit: "BUNDLE", base: "PIECES", factor: 10, note: "Bundle of bars (set the bars per bundle)" },
    { unit: "SHEET", base: "PIECES", factor: 1, note: "Plywood or mesh sheet" },
    { unit: "PALLET", base: "PIECES", factor: 100, note: "Pallet of blocks (set the blocks per pallet)" },
    { unit: "CUM", base: "KILOGRAM", factor: 1600, note: "Cubic metre of sand ≈ 1,600 kg" },
    { unit: "BOX", base: "PIECES", factor: 10, note: "Box of tiles (set the tiles per box)" },
  ],
  reports: [
    { name: "Top 10 contractors this year", show: "bars",
      design: { source: "sales-documents", columns: ["customerName", "total"], filters: [], groupBy: "customerName",
        measures: [{ key: "total", fn: "sum" }], sort: { key: "total", desc: true }, period: "this-year", chart: true, limit: 10 } },
    { name: "Unpaid sales orders by customer", show: "bars",
      design: { source: "sales-orders", columns: ["customerName", "balanceAmount"], filters: [{ key: "balanceAmount", op: "gt", value: "0" }],
        groupBy: "customerName", measures: [{ key: "balanceAmount", fn: "sum" }], sort: { key: "balanceAmount", desc: true }, period: "all", chart: true, limit: 10 } },
    { name: "Quotations by status this month", show: "table",
      design: { source: "quotations", columns: ["status", "grandTotal"], filters: [], groupBy: "status",
        measures: [{ key: "quoteNumber", fn: "count" }, { key: "grandTotal", fn: "sum" }], sort: null, period: "this-month", chart: false, limit: null } },
    { name: "Contractors' credit and outstanding", show: "table",
      design: { source: "customers", columns: ["customerName", "paymentTerms", "creditLimit", "outstandingBalance"], filters: [], groupBy: null,
        measures: [], sort: { key: "outstandingBalance", desc: true }, period: "all", chart: false, limit: 20 } },
    { name: "Products by grade", show: "bars",
      design: { source: "products", columns: ["{field:Grade}"], filters: [{ key: "{field:Grade}", op: "filled" }], groupBy: "{field:Grade}",
        measures: [{ key: "productCode", fn: "count" }], sort: null, period: "all", chart: true, limit: null } },
  ],
  dashboard: "Building materials",
  suggestions: [
    { text: "Give each contractor a credit limit and payment terms (30 days is usual); orders over the limit go on credit hold until finance releases them.", route: "/customer-management", action: "Open customers" },
    { text: "Set who approves purchase orders and vendor payments above which amount.", route: "/purchase-service/approval-limits", action: "Open approval limits" },
    { text: "Add the trucks and drivers you deliver with, so deliveries, proof of delivery and late deliveries show.", route: "/vehicle", action: "Open vehicles" },
    { text: "On each product's Units tab, add the units you buy and sell in (ton, bag, bundle); the suggestions for your industry are offered there.", route: "/common/products", action: "Open products" },
  ],
};

export const ELECTRICAL: Edition = {
  industry: "ELECTRICAL",
  title: "Electrical and cable",
  summary: "For traders of cables, switchgear, lighting and wiring accessories who sell from coils and drums to contractors and projects.",
  categories: [
    { code: "ELCABLE", shortCode: "CBL", name: "Cables and wires", description: "Power, control, flexible and armoured cables, building wire" },
    { code: "ELSWITCH", shortCode: "SWG", name: "Switchgear", description: "Breakers, distribution boards, isolators, contactors" },
    { code: "ELLIGHT", shortCode: "LGT", name: "Lighting", description: "Lamps, fittings, floodlights, emergency lights" },
    { code: "ELCONDUIT", shortCode: "CND", name: "Conduits and trays", description: "PVC and GI conduit, trunking, cable trays and ladders" },
    { code: "ELACC", shortCode: "EAC", name: "Wiring accessories", description: "Switches, sockets, glands, lugs, terminals" },
    { code: "ELTOOLS", shortCode: "ETL", name: "Electrical tools", description: "Crimpers, testers, cable pullers" },
    { code: "ELCHARGES", shortCode: "ECH", name: "Cable charges and services", description: "Cutting, delivery, drum deposits" },
  ],
  fields: [
    { label: "Cross-section (mm²)", labelAr: "المقطع (مم²)", type: "CHOICE",
      choices: ["0.75", "1", "1.5", "2.5", "4", "6", "10", "16", "25", "35", "50", "70", "95", "120", "150", "185", "240", "300"], helpText: "Conductor size" },
    { label: "Cores", labelAr: "عدد الأسلاك", type: "CHOICE", choices: ["1", "2", "3", "3.5", "4", "5", "7", "12"] },
    { label: "Voltage", labelAr: "الجهد", type: "CHOICE", choices: ["300/500 V", "450/750 V", "0.6/1 kV", "1.9/3.3 kV", "6.35/11 kV"] },
    { label: "Insulation", labelAr: "العزل", type: "CHOICE", choices: ["PVC", "XLPE", "LSZH", "Rubber", "XLPE/SWA/PVC"] },
    { label: "Colour", labelAr: "اللون", type: "TEXT", helpText: "e.g. red, yellow-green" },
    { label: "Cut lengths", labelAr: "أطوال القص", type: "LONG_TEXT", recordType: "QUOTATION", helpText: "e.g. 3 × 45 m from one drum" },
    { label: "Cut lengths", labelAr: "أطوال القص", type: "LONG_TEXT", recordType: "SALES_ORDER", helpText: "e.g. 3 × 45 m from drum D-112" },
  ],
  priceLists: [
    { name: "Project", notes: "Prices for project and contractor customers (electrical edition)" },
    { name: "Retail", notes: "Counter and cash prices (electrical edition)" },
  ],
  charges: [
    { name: "Cable cutting", category: "ELCHARGES", uom: "PIECES", description: "Per cut from a drum or coil" },
    { name: "Delivery charge", category: "ELCHARGES", uom: "PIECES", description: "Delivery to site, per trip" },
  ],
  units: [
    { unit: "COIL", base: "METER", factor: 100, note: "Coil of 100 m (building wire)" },
    { unit: "DRUM", base: "METER", factor: 500, note: "Drum (set the metres on this item's drum)" },
    { unit: "ROLL", base: "METER", factor: 50, note: "Roll of 50 m (flexible cable)" },
    { unit: "BOX", base: "PIECES", factor: 10, note: "Box of switches or sockets (set the pieces per box)" },
    { unit: "CARTON", base: "PIECES", factor: 20, note: "Carton of lamps (set the lamps per carton)" },
    { unit: "LENGTH", base: "PIECES", factor: 1, note: "3 m length of conduit or tray" },
  ],
  reports: [
    { name: "Top 10 project customers this year", show: "bars",
      design: { source: "sales-documents", columns: ["customerName", "total"], filters: [], groupBy: "customerName",
        measures: [{ key: "total", fn: "sum" }], sort: { key: "total", desc: true }, period: "this-year", chart: true, limit: 10 } },
    { name: "Unpaid sales orders by customer", show: "bars",
      design: { source: "sales-orders", columns: ["customerName", "balanceAmount"], filters: [{ key: "balanceAmount", op: "gt", value: "0" }],
        groupBy: "customerName", measures: [{ key: "balanceAmount", fn: "sum" }], sort: { key: "balanceAmount", desc: true }, period: "all", chart: true, limit: 10 } },
    { name: "Quotations by status this month", show: "table",
      design: { source: "quotations", columns: ["status", "grandTotal"], filters: [], groupBy: "status",
        measures: [{ key: "quoteNumber", fn: "count" }, { key: "grandTotal", fn: "sum" }], sort: null, period: "this-month", chart: false, limit: null } },
    { name: "Cables by cross-section", show: "bars",
      design: { source: "products", columns: ["{field:Cross-section (mm²)}"], filters: [{ key: "{field:Cross-section (mm²)}", op: "filled" }],
        groupBy: "{field:Cross-section (mm²)}", measures: [{ key: "productCode", fn: "count" }], sort: null, period: "all", chart: true, limit: null } },
    { name: "Products by brand", show: "table",
      design: { source: "products", columns: ["brand"], filters: [{ key: "brand", op: "filled" }], groupBy: "brand",
        measures: [{ key: "productCode", fn: "count" }], sort: null, period: "all", chart: false, limit: null } },
  ],
  dashboard: "Electrical and cable",
  suggestions: [
    { text: "Give each project customer a credit limit and payment terms; orders over the limit go on credit hold until finance releases them.", route: "/customer-management", action: "Open customers" },
    { text: "Keep cables in METER with COIL and DRUM units on each cable's Units tab, so you buy in drums and sell in metres; write the cut lengths on the quotation or order.", route: "/common/products", action: "Open products" },
    { text: "Add your project prices to the Project price list and put your contractors on it.", route: "/sales-price-lists", action: "Open price lists" },
    { text: "Set who approves purchase orders and vendor payments above which amount.", route: "/purchase-service/approval-limits", action: "Open approval limits" },
  ],
};

export const FMCG: Edition = {
  industry: "FMCG",
  title: "FMCG and food",
  summary: "For food and consumer goods distributors who sell by the case to supermarkets, groceries and modern trade, with batches, expiry dates and van routes.",
  categories: [
    { code: "FMBEV", shortCode: "BEV", name: "Beverages", description: "Water, juices, soft drinks, tea and coffee" },
    { code: "FMDAIRY", shortCode: "DAI", name: "Dairy and chilled", description: "Milk, laban, cheese, yoghurt, chilled desserts" },
    { code: "FMFROZEN", shortCode: "FRZ", name: "Frozen", description: "Frozen meat, poultry, vegetables, ready meals" },
    { code: "FMDRY", shortCode: "DRY", name: "Dry food", description: "Rice, flour, oil, sugar, canned food, spices" },
    { code: "FMSNACK", shortCode: "SNK", name: "Snacks and confectionery", description: "Chips, biscuits, chocolate, nuts" },
    { code: "FMHOUSE", shortCode: "HSH", name: "Household", description: "Detergents, cleaners, tissue, foil" },
    { code: "FMCARE", shortCode: "PCR", name: "Personal care", description: "Shampoo, soap, oral care, baby care" },
    { code: "FMCHARGES", shortCode: "FCH", name: "Trade charges and services", description: "Listing fees, delivery" },
  ],
  fields: [
    { label: "Pack size", labelAr: "حجم العبوة", type: "TEXT", helpText: "e.g. 500 ml, 1.5 kg, 24 × 330 ml" },
    { label: "Flavour / variant", labelAr: "النكهة / النوع", type: "TEXT", helpText: "e.g. orange, low fat" },
    { label: "Shelf life (days)", labelAr: "مدة الصلاحية (أيام)", type: "NUMBER", helpText: "From production to expiry" },
    { label: "Storage", labelAr: "التخزين", type: "CHOICE", choices: ["Ambient", "Chilled (0–5 °C)", "Frozen (−18 °C)"] },
    { label: "Country of origin", labelAr: "بلد المنشأ", type: "TEXT" },
  ],
  priceLists: [
    { name: "Wholesale", notes: "Groceries and wholesalers (FMCG edition)" },
    { name: "Retail", notes: "Cash and small shops (FMCG edition)" },
    { name: "Modern trade", notes: "Supermarket and hypermarket chains (FMCG edition)" },
  ],
  charges: [
    { name: "Listing fee", category: "FMCHARGES", uom: "PIECES", description: "Charged by a chain for a new item" },
    { name: "Delivery charge", category: "FMCHARGES", uom: "PIECES", description: "Delivery to an outlet, per drop" },
  ],
  units: [
    { unit: "PACK", base: "PIECES", factor: 6, note: "Shrink pack (set the pieces per pack)" },
    { unit: "CARTON", base: "PIECES", factor: 24, note: "Carton of 24 (set the pieces per carton)" },
    { unit: "CASE", base: "PIECES", factor: 12, note: "Case of 12 (set the pieces per case)" },
    { unit: "PALLET", base: "PIECES", factor: 1200, note: "Pallet (set the pieces per pallet)" },
    { unit: "OUTER", base: "PACK", factor: 4, note: "Outer of 4 packs" },
    { unit: "SACK", base: "KILOGRAM", factor: 25, note: "Sack of 25 kg (rice, flour, sugar)" },
  ],
  reports: [
    { name: "Top 10 outlets this year", show: "bars",
      design: { source: "sales-documents", columns: ["customerName", "total"], filters: [], groupBy: "customerName",
        measures: [{ key: "total", fn: "sum" }], sort: { key: "total", desc: true }, period: "this-year", chart: true, limit: 10 } },
    { name: "Unpaid sales orders by customer", show: "bars",
      design: { source: "sales-orders", columns: ["customerName", "balanceAmount"], filters: [{ key: "balanceAmount", op: "gt", value: "0" }],
        groupBy: "customerName", measures: [{ key: "balanceAmount", fn: "sum" }], sort: { key: "balanceAmount", desc: true }, period: "all", chart: true, limit: 10 } },
    { name: "Sales by month", show: "bars",
      design: { source: "sales-documents", columns: ["date", "total"], filters: [], groupBy: "date", dateUnit: "month",
        measures: [{ key: "total", fn: "sum" }], sort: null, period: "this-year", chart: true, limit: null } },
    { name: "Products by storage", show: "bars",
      design: { source: "products", columns: ["{field:Storage}"], filters: [{ key: "{field:Storage}", op: "filled" }],
        groupBy: "{field:Storage}", measures: [{ key: "productCode", fn: "count" }], sort: null, period: "all", chart: true, limit: null } },
    { name: "Products by brand", show: "table",
      design: { source: "products", columns: ["brand"], filters: [{ key: "brand", op: "filled" }], groupBy: "brand",
        measures: [{ key: "productCode", fn: "count" }], sort: null, period: "all", chart: false, limit: null } },
  ],
  dashboard: "FMCG and food",
  suggestions: [
    { text: "Turn on batch and expiry tracking on food products; dispatch then takes the first-expiring batch (FEFO) and refuses expired ones.", route: "/common/products", action: "Open products" },
    { text: "Give chains that ask for it a minimum shelf life (e.g. 60 days) on the customer; dispatch then only picks batches that last that long.", route: "/customer-management", action: "Open customers" },
    { text: "Check stock expiring in the next 30 days every week, and sell it first or return it.", route: "/reports/near-expiry", action: "Open near-expiry" },
    { text: "Add your trade schemes (buy 10 get 1, volume rebates for chains) under Price lists → Trade schemes.", route: "/sales-price-lists", action: "Open price lists" },
    { text: "Plan van routes and the outlets each van visits.", route: "/route", action: "Open routes" },
  ],
};

export const EDITIONS: Partial<Record<Industry, Edition>> = { BUILDING_MATERIALS, ELECTRICAL, FMCG };

export const INDUSTRY_NAMES: Record<Industry, string> = {
  BUILDING_MATERIALS: "Building materials",
  ELECTRICAL: "Electrical and cable",
  FMCG: "FMCG and food",
};

// ── planning: what is new, what is already there ──

type Row = Record<string, unknown>;
const rows = (data: unknown): Row[] => {
  if (Array.isArray(data)) return data as Row[];
  const d = data as { content?: unknown; data?: unknown; items?: unknown } | null;
  for (const v of [d?.content, d?.data, d?.items]) if (Array.isArray(v)) return v as Row[];
  return [];
};
const same = (a: unknown, b: string) => String(a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

export interface Existing {
  categories: Row[];
  fields: Row[];
  priceLists: Row[];
  products: Row[];
  designs: Row[];
  currency: string;
}

export interface PlanItem {
  kind: "category" | "field" | "priceList" | "charge" | "report" | "dashboard";
  name: string;
  detail: string;
  exists: boolean;
  // For an attribute: the records it is on
  record?: string;
  // Couldn't be checked (no right or service away): left out
  blocked?: boolean;
}

/** Reads what is already there; a list that can't be read marks its items blocked. */
export const readExisting = async (): Promise<{ existing: Existing; blocked: Set<PlanItem["kind"]> }> => {
  const blocked = new Set<PlanItem["kind"]>();
  const quiet = { skipSessionExpiredHandling: true } as object;
  const read = async (url: string, kinds: PlanItem["kind"][]) => {
    try { return rows((await axios.get(url, quiet)).data); } catch { kinds.forEach((k) => blocked.add(k)); return []; }
  };
  const [categories, fields, priceLists, products, designs] = await Promise.all([
    read("/v1/api/common/product-categories", ["category", "charge"]),
    read("/v1/api/user/custom-fields", ["field"]),
    read("/v1/api/sales/price-lists", ["priceList"]),
    read("/v1/api/common/products", ["charge"]),
    read("/v1/api/user/custom-reports", ["report", "dashboard"]),
  ]);
  let currency = "";
  try { currency = String((await axios.get("/v1/api/user/company", quiet)).data?.currency ?? ""); } catch { blocked.add("priceList"); }
  return { existing: { categories, fields, priceLists, products, designs, currency }, blocked };
};

export const plan = (edition: Edition, existing: Existing, blocked: Set<PlanItem["kind"]>): PlanItem[] => [
  ...edition.categories.map((c) => ({ kind: "category" as const, name: c.name, detail: c.description, blocked: blocked.has("category"),
    exists: existing.categories.some((x) => same(x.categoryCode, c.code) || same(x.categoryName, c.name)) })),
  ...edition.fields.map((f) => ({ kind: "field" as const, name: f.label, record: recordOf(f),
    detail: f.choices ? f.choices.join(", ") : (f.helpText ?? ""), blocked: blocked.has("field"),
    exists: existing.fields.some((x) => x.recordType === recordOf(f) && same(x.label, f.label)) })),
  ...edition.priceLists.map((p) => ({ kind: "priceList" as const, name: p.name, detail: p.notes, blocked: blocked.has("priceList"),
    exists: existing.priceLists.some((x) => same(x.name, p.name)) })),
  ...edition.charges.map((c) => ({ kind: "charge" as const, name: c.name, detail: c.description, blocked: blocked.has("charge"),
    exists: existing.products.some((x) => same(x.productName, c.name)) })),
  ...edition.reports.map((r) => ({ kind: "report" as const, name: r.name, detail: "", blocked: blocked.has("report"),
    exists: existing.designs.some((x) => x.kind === "REPORT" && same(x.name, r.name)) })),
  { kind: "dashboard" as const, name: edition.dashboard, detail: "", blocked: blocked.has("dashboard"),
    exists: existing.designs.some((x) => x.kind === "DASHBOARD" && same(x.name, edition.dashboard)) },
];

// ── applying ──

export interface ApplyResult {
  added: Record<PlanItem["kind"], number>;
  failed: { name: string; reason: string }[];
}

const reason = (e: unknown) => {
  const data = (e as { response?: { data?: { message?: string; error?: string } | string; status?: number } })?.response;
  const d = data?.data;
  return (typeof d === "string" ? d : d?.message || d?.error) || (data?.status === 403 ? "You don't have the right to add this" : "Could not be added");
};

/** Swaps "{field:Label}" for "cf:<id>" through a design. */
export const withFieldIds = (value: unknown, ids: Record<string, number>): unknown => {
  if (typeof value === "string") {
    const m = /^\{field:(.+)\}$/.exec(value);
    if (!m) return value;
    return ids[m[1].toLowerCase()] ? `cf:${ids[m[1].toLowerCase()]}` : null;
  }
  if (Array.isArray(value)) return value.map((v) => withFieldIds(v, ids));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withFieldIds(v, ids)]));
  return value;
};
const usesMissingField = (value: unknown): boolean =>
  value === null || (Array.isArray(value) ? value.some(usesMissingField)
    : !!value && typeof value === "object" && Object.values(value).some(usesMissingField));

/** Adds what is new, one item at a time, so one refusal doesn't stop the rest. */
export const apply = async (edition: Edition, existing: Existing, onStep?: (done: number, total: number) => void): Promise<ApplyResult> => {
  const added: ApplyResult["added"] = { category: 0, field: 0, priceList: 0, charge: 0, report: 0, dashboard: 0 };
  const failed: ApplyResult["failed"] = [];
  const total = edition.categories.length + edition.fields.length + edition.priceLists.length + edition.charges.length + edition.reports.length + 1;
  let done = 0;
  const step = () => onStep?.(++done, total);

  // Categories (charges need theirs)
  const categoryIds: Record<string, number> = {};
  for (const c of edition.categories) {
    const found = existing.categories.find((x) => same(x.categoryCode, c.code) || same(x.categoryName, c.name));
    if (found) categoryIds[c.code] = Number(found.id);
    else {
      try {
        const r = await axios.post("/v1/api/common/product-categories", { categoryCode: c.code, shortCode: c.shortCode, categoryName: c.name, description: c.description, active: true });
        categoryIds[c.code] = Number(r.data?.id);
        added.category++;
      } catch (e) { failed.push({ name: c.name, reason: reason(e) }); }
    }
    step();
  }

  // Product attributes
  const fieldIds: Record<string, number> = {};
  for (const f of edition.fields) {
    const found = existing.fields.find((x) => x.recordType === recordOf(f) && same(x.label, f.label));
    if (found) { if (recordOf(f) === "PRODUCT") fieldIds[f.label.toLowerCase()] = Number(found.id); }
    else {
      try {
        const r = await axios.post("/v1/api/user/custom-fields", { recordType: recordOf(f), label: f.label, labelAr: f.labelAr, type: f.type,
          choices: f.choices ?? [], helpText: f.helpText ?? null, required: false, active: true });
        if (recordOf(f) === "PRODUCT") fieldIds[f.label.toLowerCase()] = Number(r.data?.id);
        added.field++;
      } catch (e) { failed.push({ name: f.label, reason: reason(e) }); }
    }
    step();
  }

  // Price lists (empty: prices are added on the list)
  for (const p of edition.priceLists) {
    if (!existing.priceLists.some((x) => same(x.name, p.name))) {
      try {
        await axios.post("/v1/api/sales/price-lists", { name: p.name, currencyCode: existing.currency || null, active: true, defaultList: false, notes: p.notes, items: [], customerIds: [] });
        added.priceList++;
      } catch (e) { failed.push({ name: p.name, reason: reason(e) }); }
    }
    step();
  }

  // Charge items (services, no stock; price set later)
  for (const c of edition.charges) {
    if (!existing.products.some((x) => same(x.productName, c.name))) {
      const categoryId = categoryIds[c.category];
      if (!categoryId) failed.push({ name: c.name, reason: "Its category could not be added" });
      else {
        try {
          await axios.post("/v1/api/common/products", { productName: c.name, description: c.description, categoryId, uom: c.uom,
            stockItem: false, serviceItem: true, sellingPrice: 0, active: true });
          added.charge++;
        } catch (e) { failed.push({ name: c.name, reason: reason(e) }); }
      }
    }
    step();
  }

  // Saved reports, shared with the company, then the dashboard of them
  const reportIds: { id: number; show: PackReport["show"] }[] = [];
  for (const r of edition.reports) {
    const found = existing.designs.find((x) => x.kind === "REPORT" && same(x.name, r.name));
    if (found) reportIds.push({ id: Number(found.id), show: r.show });
    else {
      const design = withFieldIds(r.design, fieldIds);
      if (usesMissingField(design)) failed.push({ name: r.name, reason: "The attribute it groups by could not be added" });
      else {
        try {
          const res = await axios.post("/v1/api/user/custom-reports", { kind: "REPORT", name: r.name, design, shared: true });
          reportIds.push({ id: Number(res.data?.id), show: r.show });
          added.report++;
        } catch (e) { failed.push({ name: r.name, reason: reason(e) }); }
      }
    }
    step();
  }
  if (!existing.designs.some((x) => x.kind === "DASHBOARD" && same(x.name, edition.dashboard)) && reportIds.length > 0) {
    try {
      await axios.post("/v1/api/user/custom-reports", { kind: "DASHBOARD", name: edition.dashboard,
        design: { tiles: reportIds.map((r) => ({ reportId: r.id, show: r.show })) }, shared: true });
      added.dashboard++;
    } catch (e) { failed.push({ name: edition.dashboard, reason: reason(e) }); }
  }
  step();
  return { added, failed };
};

/** For the audit line in user-service. */
export const addedForAudit = (added: ApplyResult["added"]): Record<string, number> => ({
  categories: added.category, "product attributes": added.field, "price lists": added.priceList,
  "charge items": added.charge, reports: added.report, dashboards: added.dashboard,
});

// The editions' own words in Arabic (the shared dictionary is edited by other work at the same time)
const EDITION_AR: Record<string, string> = {
  "Building materials": "مواد البناء",
  "Electrical and cable": "الكهرباء والكابلات",
  "FMCG and food": "السلع الاستهلاكية والأغذية",
  "For traders of steel, cement, blocks, aggregates, tiles, plumbing, paint and timber who sell to contractors on credit and deliver to site.":
    "لتجار الحديد والإسمنت والطوب والركام والبلاط والسباكة والدهانات والأخشاب الذين يبيعون للمقاولين بالآجل ويوصلون إلى المواقع.",
  "Steel and rebar": "الحديد وحديد التسليح", "Cement and blocks": "الإسمنت والطوب", "Sand and aggregates": "الرمل والركام",
  "Tiles": "البلاط", "Plumbing": "السباكة", "Paint": "الدهانات", "Timber": "الأخشاب", "Tools": "العدد والأدوات",
  "Charges and services": "الرسوم والخدمات",
  "Rebar, mesh, binding wire, structural sections": "حديد التسليح، الشبك، سلك الربط، المقاطع الإنشائية",
  "Cement, ready mix, blocks, bricks": "الإسمنت، الخرسانة الجاهزة، الطوب، الطابوق",
  "Sand, gravel, aggregates": "الرمل، الحصى، الركام",
  "Floor and wall tiles, adhesives, grout": "بلاط الأرضيات والجدران، اللواصق، الترويب",
  "Pipes, fittings, valves, tanks": "الأنابيب، الوصلات، المحابس، الخزانات",
  "Paint, primers, waterproofing": "الدهانات، البرايمر، العزل المائي",
  "Plywood, timber, formwork": "الأبلكاش، الأخشاب، القوالب",
  "Hand and power tools, safety gear": "العدد اليدوية والكهربائية، معدات السلامة",
  "Delivery, cutting and bending": "التوصيل، القص والثني",
  "Grade": "الدرجة", "Size / diameter": "المقاس / القطر", "Length": "الطول", "Thickness": "السماكة",
  "e.g. 12 mm, 20 x 20 cm": "مثل 12 مم، 20 × 20 سم", "e.g. 12 m": "مثل 12 م", "e.g. 18 mm, 200 mm block": "مثل 18 مم، طوب 200 مم",
  "Contractor": "المقاولون", "Retail": "التجزئة",
  "Prices for contractors on account (building materials edition)": "أسعار المقاولين بالآجل (إصدار مواد البناء)",
  "Walk-in and cash prices (building materials edition)": "أسعار العملاء النقديين (إصدار مواد البناء)",
  "Delivery charge": "رسوم التوصيل", "Cutting and bending": "القص والثني",
  "Delivery to site, per trip": "التوصيل إلى الموقع، لكل رحلة", "Cutting and bending of rebar, per kg": "قص وثني حديد التسليح، لكل كغ",
  "1 ton = 1,000 kg": "1 طن = 1,000 كغ", "Cement bag of 50 kg": "كيس إسمنت 50 كغ",
  "Bundle of bars (set the bars per bundle)": "حزمة قضبان (حدد عدد القضبان في الحزمة)", "Plywood or mesh sheet": "لوح أبلكاش أو شبك",
  "Pallet of blocks (set the blocks per pallet)": "منصة طوب (حدد عدد الطوب في المنصة)", "Cubic metre of sand ≈ 1,600 kg": "متر مكعب رمل ≈ 1,600 كغ",
  "Box of tiles (set the tiles per box)": "كرتون بلاط (حدد عدد البلاط في الكرتون)",
  "Top 10 contractors this year": "أكبر 10 مقاولين هذا العام", "Unpaid sales orders by customer": "أوامر البيع غير المدفوعة حسب العميل",
  "Quotations by status this month": "عروض الأسعار حسب الحالة هذا الشهر", "Contractors' credit and outstanding": "ائتمان المقاولين والمستحق عليهم",
  "Products by grade": "المنتجات حسب الدرجة",
  "Give each contractor a credit limit and payment terms (30 days is usual); orders over the limit go on credit hold until finance releases them.":
    "حدد لكل مقاول حدًا ائتمانيًا وشروط دفع (30 يومًا هي المعتاد)؛ الطلبات التي تتجاوز الحد تُوقف ائتمانيًا حتى تفرج عنها المالية.",
  "Set who approves purchase orders and vendor payments above which amount.": "حدد من يعتمد أوامر الشراء ومدفوعات الموردين فوق أي مبلغ.",
  "Add the trucks and drivers you deliver with, so deliveries, proof of delivery and late deliveries show.":
    "أضف الشاحنات والسائقين الذين توصل بهم، لتظهر التوصيلات وإثبات التسليم والتوصيلات المتأخرة.",
  "On each product's Units tab, add the units you buy and sell in (ton, bag, bundle); the suggestions for your industry are offered there.":
    "في تبويب الوحدات لكل منتج، أضف الوحدات التي تشتري وتبيع بها (طن، كيس، حزمة)؛ تظهر هناك اقتراحات قطاعك.",
  "Open customers": "فتح العملاء", "Open approval limits": "فتح حدود الاعتماد", "Open vehicles": "فتح المركبات", "Open products": "فتح المنتجات",
  // Electrical and cable
  "For traders of cables, switchgear, lighting and wiring accessories who sell from coils and drums to contractors and projects.":
    "لتجار الكابلات والمفاتيح الكهربائية والإنارة وملحقات التمديدات الذين يبيعون من اللفات والبكرات للمقاولين والمشاريع.",
  "Cables and wires": "الكابلات والأسلاك", "Switchgear": "المفاتيح ولوحات التوزيع", "Lighting": "الإنارة", "Conduits and trays": "المواسير والحوامل",
  "Wiring accessories": "ملحقات التمديدات", "Electrical tools": "العدد الكهربائية", "Cable charges and services": "رسوم وخدمات الكابلات",
  "Power, control, flexible and armoured cables, building wire": "كابلات القوى والتحكم والمرنة والمسلحة وأسلاك المباني",
  "Breakers, distribution boards, isolators, contactors": "القواطع ولوحات التوزيع والعوازل والكونتاكتورات",
  "Lamps, fittings, floodlights, emergency lights": "المصابيح والوحدات والكشافات وإنارة الطوارئ",
  "PVC and GI conduit, trunking, cable trays and ladders": "مواسير PVC والمجلفنة والمجاري وحوامل وسلالم الكابلات",
  "Switches, sockets, glands, lugs, terminals": "المفاتيح والمقابس والجلندات والكوابس والأطراف",
  "Crimpers, testers, cable pullers": "أدوات الكبس وأجهزة الفحص وساحبات الكابلات",
  "Cutting, delivery, drum deposits": "القص والتوصيل وتأمين البكرات",
  "Cross-section (mm²)": "المقطع (مم²)", "Cores": "عدد الأسلاك", "Voltage": "الجهد", "Insulation": "العزل", "Colour": "اللون", "Cut lengths": "أطوال القص",
  "Conductor size": "مقاس الموصل", "e.g. red, yellow-green": "مثل أحمر، أصفر-أخضر",
  "e.g. 3 × 45 m from one drum": "مثل 3 × 45 م من بكرة واحدة", "e.g. 3 × 45 m from drum D-112": "مثل 3 × 45 م من البكرة D-112",
  "Project": "المشاريع",
  "Prices for project and contractor customers (electrical edition)": "أسعار عملاء المشاريع والمقاولين (إصدار الكهرباء)",
  "Counter and cash prices (electrical edition)": "أسعار البيع النقدي (إصدار الكهرباء)",
  "Cable cutting": "قص الكابلات", "Per cut from a drum or coil": "لكل قصة من بكرة أو لفة",
  "Coil of 100 m (building wire)": "لفة 100 م (أسلاك المباني)", "Drum (set the metres on this item's drum)": "بكرة (حدد عدد الأمتار في بكرة هذا الصنف)",
  "Roll of 50 m (flexible cable)": "لفة 50 م (كابل مرن)", "Box of switches or sockets (set the pieces per box)": "علبة مفاتيح أو مقابس (حدد عدد القطع في العلبة)",
  "Carton of lamps (set the lamps per carton)": "كرتون مصابيح (حدد عدد المصابيح في الكرتون)", "3 m length of conduit or tray": "طول 3 م من الماسورة أو الحامل",
  "Top 10 project customers this year": "أكبر 10 عملاء مشاريع هذا العام", "Cables by cross-section": "الكابلات حسب المقطع", "Products by brand": "المنتجات حسب العلامة التجارية",
  "Give each project customer a credit limit and payment terms; orders over the limit go on credit hold until finance releases them.":
    "حدد لكل عميل مشاريع حدًا ائتمانيًا وشروط دفع؛ الطلبات التي تتجاوز الحد تُوقف ائتمانيًا حتى تفرج عنها المالية.",
  "Keep cables in METER with COIL and DRUM units on each cable's Units tab, so you buy in drums and sell in metres; write the cut lengths on the quotation or order.":
    "احفظ الكابلات بوحدة METER مع وحدتي COIL وDRUM في تبويب الوحدات لكل كابل، فتشتري بالبكرات وتبيع بالأمتار؛ واكتب أطوال القص على عرض السعر أو الطلب.",
  "Add your project prices to the Project price list and put your contractors on it.": "أضف أسعار المشاريع إلى قائمة أسعار «المشاريع» وضع مقاوليك عليها.",
  "Open price lists": "فتح قوائم الأسعار",
  "Products": "المنتجات", "Quotations": "عروض الأسعار", "Sales orders": "أوامر البيع",
  // FMCG and food
  "For food and consumer goods distributors who sell by the case to supermarkets, groceries and modern trade, with batches, expiry dates and van routes.":
    "لموزعي الأغذية والسلع الاستهلاكية الذين يبيعون بالكرتون للسوبرماركت والبقالات والتجارة الحديثة، مع الدفعات وتواريخ الانتهاء ومسارات المندوبين.",
  "Beverages": "المشروبات", "Dairy and chilled": "الألبان والمبردات", "Frozen": "المجمدات", "Dry food": "المواد الغذائية الجافة",
  "Snacks and confectionery": "الوجبات الخفيفة والحلويات", "Household": "المنظفات المنزلية", "Personal care": "العناية الشخصية",
  "Trade charges and services": "رسوم وخدمات تجارية",
  "Water, juices, soft drinks, tea and coffee": "المياه والعصائر والمشروبات الغازية والشاي والقهوة",
  "Milk, laban, cheese, yoghurt, chilled desserts": "الحليب واللبن والجبن والزبادي والحلويات المبردة",
  "Frozen meat, poultry, vegetables, ready meals": "اللحوم والدواجن والخضار المجمدة والوجبات الجاهزة",
  "Rice, flour, oil, sugar, canned food, spices": "الأرز والطحين والزيت والسكر والمعلبات والبهارات",
  "Chips, biscuits, chocolate, nuts": "الشيبس والبسكويت والشوكولاتة والمكسرات",
  "Detergents, cleaners, tissue, foil": "المنظفات ومواد التنظيف والمناديل والقصدير",
  "Shampoo, soap, oral care, baby care": "الشامبو والصابون والعناية بالفم والأطفال",
  "Listing fees, delivery": "رسوم الإدراج والتوصيل",
  "Pack size": "حجم العبوة", "Flavour / variant": "النكهة / النوع", "Shelf life (days)": "مدة الصلاحية (أيام)", "Storage": "التخزين", "Country of origin": "بلد المنشأ",
  "e.g. 500 ml, 1.5 kg, 24 × 330 ml": "مثل 500 مل، 1.5 كغ، 24 × 330 مل", "e.g. orange, low fat": "مثل برتقال، قليل الدسم", "From production to expiry": "من الإنتاج حتى الانتهاء",
  "Wholesale": "الجملة", "Modern trade": "التجارة الحديثة",
  "Groceries and wholesalers (FMCG edition)": "البقالات وتجار الجملة (إصدار السلع الاستهلاكية)",
  "Cash and small shops (FMCG edition)": "البيع النقدي والمحلات الصغيرة (إصدار السلع الاستهلاكية)",
  "Supermarket and hypermarket chains (FMCG edition)": "سلاسل السوبرماركت والهايبرماركت (إصدار السلع الاستهلاكية)",
  "Listing fee": "رسوم الإدراج", "Charged by a chain for a new item": "تفرضها السلسلة على الصنف الجديد", "Delivery to an outlet, per drop": "التوصيل إلى منفذ البيع، لكل توصيلة",
  "Shrink pack (set the pieces per pack)": "عبوة مغلفة (حدد عدد القطع في العبوة)", "Carton of 24 (set the pieces per carton)": "كرتون 24 (حدد عدد القطع في الكرتون)",
  "Case of 12 (set the pieces per case)": "صندوق 12 (حدد عدد القطع في الصندوق)", "Pallet (set the pieces per pallet)": "منصة (حدد عدد القطع في المنصة)",
  "Outer of 4 packs": "عبوة خارجية من 4 عبوات", "Sack of 25 kg (rice, flour, sugar)": "كيس 25 كغ (أرز، طحين، سكر)",
  "Top 10 outlets this year": "أكبر 10 منافذ بيع هذا العام", "Sales by month": "المبيعات حسب الشهر", "Products by storage": "المنتجات حسب التخزين",
  "Turn on batch and expiry tracking on food products; dispatch then takes the first-expiring batch (FEFO) and refuses expired ones.":
    "فعّل تتبع الدفعات والانتهاء على المنتجات الغذائية؛ فيأخذ الصرف الدفعة الأقرب انتهاءً أولًا (FEFO) ويرفض المنتهية.",
  "Give chains that ask for it a minimum shelf life (e.g. 60 days) on the customer; dispatch then only picks batches that last that long.":
    "حدد للسلاسل التي تطلب ذلك حدًا أدنى لمدة الصلاحية (مثل 60 يومًا) على العميل؛ فلا يختار الصرف إلا دفعات تدوم تلك المدة.",
  "Check stock expiring in the next 30 days every week, and sell it first or return it.": "راجع أسبوعيًا المخزون الذي ينتهي خلال 30 يومًا، وبِعه أولًا أو أرجعه.",
  "Add your trade schemes (buy 10 get 1, volume rebates for chains) under Price lists → Trade schemes.":
    "أضف عروضك التجارية (اشترِ 10 واحصل على 1، خصومات الكميات للسلاسل) في قوائم الأسعار ← العروض التجارية.",
  "Plan van routes and the outlets each van visits.": "خطط مسارات المندوبين ومنافذ البيع التي يزورها كل مندوب.",
  "Open near-expiry": "فتح قرب الانتهاء", "Open routes": "فتح المسارات",
  "Choose your industry": "اختر قطاعك",
  "Add your industry's product categories, attributes, price lists, charge items and a ready dashboard. Nothing you have is changed.":
    "أضف فئات منتجات قطاعك وخصائصها وقوائم الأسعار وبنود الرسوم ولوحة جاهزة. لا يتغير شيء مما لديك.",
  "Open industry edition": "فتح إصدار القطاع",
  "You don't have the right to add this": "ليست لديك صلاحية إضافة هذا", "Could not be added": "تعذرت الإضافة",
  "Its category could not be added": "تعذرت إضافة فئته", "The attribute it groups by could not be added": "تعذرت إضافة الخاصية التي يُجمِّع بها",
};

/** An edition's words in the person's language. */
export const et = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? EDITION_AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

/** Units to offer on a product's Units tab for this base unit. */
export const unitSuggestions = (industry: Industry | null | undefined, base: string): PackUnit[] => {
  const edition = industry ? EDITIONS[industry] : undefined;
  return edition ? edition.units.filter((u) => u.base === base) : [];
};
