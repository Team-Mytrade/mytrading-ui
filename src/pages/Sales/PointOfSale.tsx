import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { Minus, Plus, Printer, RotateCw, Settings, Trash2, Undo2 } from "lucide-react";
import ReusableTable from "../../components/common/Table";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyAddressArabic, companyAddressLines, companyNameArabic, loadCompany } from "../../company/companyApi";
import { getSelectedTenant, hasPermission } from "../../access/access";
import { AuthContext } from "../../context/AuthContext";
import { noAnswer, offlineOwner } from "../../offline/store";
import { queueSale, readPosPack, savePosPack, sendQueuedSales, useQueuedSales } from "../../offline/posQueue";
import { usePwa } from "../../pwa/pwa";
import { ConnectedPayment } from "./pos/CardTerminalPay";
import CardTerminalSetup from "./pos/CardTerminalSetup";
import DiscountBand, { bandHint, bandNoConnection, discountBandLabel, needsSupervisor, readBand } from "./pos/DiscountBand";
import { QueuedSales, SalesToCheck } from "./pos/OfflineSales";
import { posMessage, tp } from "./pos/posText";
import { CardPayment, Terminal, terminalsApi } from "./pos/terminalsApi";
import { companyCurrency, formatDate, formatDateTime, formatMoney, todayIso } from "../../company/format";
import { currencies } from "../../company/regional";
import { pricingApi } from "../../sales/pricingApi";
import { batchApi, tb } from "../../sales/batchSuggestApi";
import { taxRateFromCode } from "../Purchase/LineItemsEditor";
import { tu } from "../product-catalogue/productUnits";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../Payroll/hrmsUi";

import { t } from "../../i18n/i18n";
import { apiError, apiFieldErrors } from "../../utils/apiError";
import { vanMessage } from "../../sales/vanText";
import { useTextMatch } from "../../names/arabicNames";
import BasketHints from "../../smartchecks/BasketHints";
import { askText } from "../../Services/dialogs";
import UsualOrder from "../../smartchecks/UsualOrder";

const POS = "/v1/api/sales/pos";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const CELL = "rounded border border-slate-200 bg-white px-2 py-1 text-end text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const QUICK_PAYMENT = "inline-flex items-center justify-center rounded-full border border-cyan-600 bg-cyan-50 px-3 py-2 text-sm font-semibold text-cyan-800 shadow-sm hover:bg-cyan-100 active:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-cyan-950 dark:text-cyan-200 dark:hover:bg-cyan-900";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 align-top text-sm text-slate-700 dark:text-gray-200";
const TILL_KEY = "pos.till";
const PACK_MINUTES = 30;
const TRY_AGAIN_MS = 30 * 1000;

// returnApprovalLimit: returns a cashier makes alone up to this amount; above it (or always, when empty) a supervisor approves
interface Till { id: number; code: string; name: string; warehouseId: number; walkInCustomerId: number; currencyCode: string; cashAccountId: number | null; cardAccountId: number | null; active: boolean; pricesIncludeTax?: boolean | null; returnApprovalLimit?: number | null; offlineSales?: boolean | null }
interface Shift {
  id: number; tillId: number; status: string; openedAt: string; openedBy: string | null; openingCash: number; closedAt: string | null; expectedCash: number;
  countedCash: number | null; cashDifference: number | null; saleCount: number; invoicesPending: number; cashSales: number; cardSales: number; taxTotal: number; salesTotal: number;
  cashRefunds: number; cardRefunds: number; returnsPending: number; differencePosted?: boolean | null; differenceError?: string | null;
  // Exchange credit used by sales / given by returns (no cash moved); returns waiting for a supervisor
  creditSales?: number; exchangeCredits?: number; returnsAwaitingApproval?: number;
  // A van (8.7.2): cash collected on customers' invoices, sold on account
  cashCollected?: number; accountSales?: number;
}
interface ReturnableLine {
  saleLineId: number; productCode: string | null; productName: string | null; quantity: number; lineTotal: number; returnable: number;
  taxRate?: number | null; taxAmount?: number | null; batchNumber?: string | null; serialNumbers?: string[];
  /** COM-2: the unit it was sold in (CARTON); quantities are in it. */
  unitCode?: string | null;
}
interface ReturnableSale {
  id: number; saleNumber: string; invoiceNumber: string | null; soldAt: string; customerName: string | null; currencyCode: string; status: string;
  lines: ReturnableLine[]; cashRefundable?: number; cardRefundable?: number;
}
type RefundMethod = "CASH" | "CARD" | "EXCHANGE";
// India: the invoice's or credit note's tax by kind
interface SlipGst { stateTax: string; cgst: number; sgst: number; igst: number }
const gstOf = (gst: SlipGst | null | undefined, regime: string | undefined, tax: number): [string, number][] =>
  regime !== "GST" || !gst ? [[regime === "GST" ? "GST" : "VAT", tax]]
    : Number(gst.igst) !== 0 ? [["IGST", Number(gst.igst)]] : [["CGST", Number(gst.cgst)], [gst.stateTax || "SGST", Number(gst.sgst)]];

interface PosReturn {
  gst?: SlipGst | null;
  id: number; returnNumber: string; saleNumber: string; returnedAt: string; returnedBy: string | null; reason: string | null; restock: boolean; refundMethod: string; refundAmount: number;
  currencyCode: string; creditNoteNumber: string | null; status: string; errorMessage: string | null; taxAmount?: number | null;
  approvedBy?: string | null; rejectedReason?: string | null; creditId?: number | null; exchangeSaleId?: number | null; exchangeSaleNumber?: string | null;
  lines: { productId?: number | null; productCode: string | null; productName: string | null; quantity: number; amount: number; taxAmount?: number | null; taxRate?: number | null; batchNumber?: string | null; serialNumbers?: string | null }[];
}
type ReturnForm = { number: string; sale: ReturnableSale | null; quantities: Record<number, string>; serials: Record<number, string[]>; reason: string; restock: boolean; method: RefundMethod; reference: string };
const blankReturn = (number = ""): ReturnForm => ({ number, sale: null, quantities: {}, serials: {}, reason: "", restock: true, method: "CASH", reference: newReference() });
// A carton of 24 has 24 serial numbers
const serialsPerUnit = (line?: ReturnableLine) => (line && line.returnable > 0 ? Math.max(1, Math.round((line.serialNumbers?.length ?? 0) / line.returnable)) : 1);
const methodLabel = (method: string) => (method === "CASH" ? "Cash" : method === "CARD" ? "Card" : "Exchange");
interface SaleLine { productId?: number | null; productCode: string | null; productName: string | null; quantity: number; unitCode?: string | null; unitPrice: number; discountAmount: number | null; taxRate: number | null; taxAmount: number | null; lineTotal: number }
interface Sale {
  id: number; saleNumber: string; soldAt: string; soldBy: string | null; customerName: string | null; currencyCode: string; invoiceNumber: string | null; status: string; invoiceError: string | null;
  subTotal: number; taxAmount: number; grandTotal: number; cashAmount: number; cardAmount: number; cashTendered: number; changeGiven: number; cardReference: string | null; lines: SaleLine[];
  // An exchange: what the returned goods' credit paid, and that return
  creditAmount?: number | null; exchangeReturnNumber?: string | null;
  // A van's sale left owing on the customer's account (8.7.2)
  accountAmount?: number | null;
  // Sold without a connection: the number on the receipt (9.3.8); the card machine it was paid on
  offlineNumber?: string | null; cardTerminalName?: string | null;
  // The tax invoice QR (PNG data URI) for the receipt; none outside VAT
  receiptQr?: string | null;
  gst?: SlipGst | null;
}
// COM-2: the product's other units (CARTON of 24, own barcode and price); uom is the base unit
interface ProductUnit { unitCode: string; factor: number; barcode?: string | null; sellingPrice?: number | null }
interface Product { id: number; productCode?: string; productName?: string; nameArabic?: string | null; barcode?: string | null; uom?: string | null; units?: ProductUnit[] | null; sellingPrice?: number | null; taxCode?: string | null; stockItem?: boolean; active?: boolean; batchTracking?: boolean; serialTracking?: boolean; expiryTracking?: boolean }
interface Named { id: number; name?: string; accountName?: string; customerName?: string; customerCode?: string; active?: boolean }
// listPrice: the price the till filled in (the customer's, price list's or catalogue's); below it, or a discount, needs a supervisor
// unitCode: the unit sold (null = the base unit); quantity and price are per it
type CartLine = { key: string; product: Product; unitCode: string | null; quantity: string; unitPrice: string; listPrice: string; discount: string; batchNumber: string; serials: string;
  /** I1: the only batch in the till's warehouse, used without asking; gone once the cashier changes it. */
  onlyBatch?: { number: string; available: number } };
type TillForm = { id: number | null; code: string; name: string; warehouseId: string; walkInCustomerId: string; currencyCode: string; cashAccountId: string; cardAccountId: string; active: boolean; pricesIncludeTax: boolean; returnApprovalLimit: string; offlineSales: boolean };

let seq = 0;
const asArray = <T,>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: T[] })?.content) ? (data as { content: T[] }).content : [];
const newReference = () => (crypto.randomUUID ? crypto.randomUUID() : `pos-${Date.now()}-${seq++}`);
const decimalsOf = (currency: string) => {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
};
/** COM-2: the product's unit by code (null for its base unit or a code it hasn't). */
const unitOf = (product: Product, unitCode: string | null) =>
  unitCode ? (product.units ?? []).find((u) => u.unitCode.toUpperCase() === unitCode.toUpperCase()) ?? null : null;
/** The catalogue's net price of one of the unit: its own price, else the product's × its size. */
const catalogueNet = (product: Product, unit: ProductUnit | null): number | null =>
  unit?.sellingPrice != null ? Number(unit.sellingPrice) : product.sellingPrice != null ? Number(product.sellingPrice) * (unit ? Number(unit.factor) : 1) : null;
/** Base pieces in one of the line's unit. */
const sizeOf = (line: CartLine) => Number(unitOf(line.product, line.unitCode)?.factor ?? 1);
const escapeHtml = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The sales counter: open a shift on a till, sell, take cash or card, print the receipt, count the cash at the end. */
export default function PointOfSale() {
  const currencyList = useMemo(() => currencies(), []);
  const { canCreate, canUpdate, canApprove } = usePermissions("SALES");
  const [returns, setReturns] = useState<PosReturn[]>([]);
  const [returning, setReturning] = useState<ReturnForm | null>(null);
  const [tills, setTills] = useState<Till[] | null>(null);
  const [tillId, setTillId] = useState<number | null>(() => {
    try { return Number(localStorage.getItem(TILL_KEY)) || null; } catch { return null; }
  });
  const [shift, setShift] = useState<Shift | null>(null);
  const [shiftLoaded, setShiftLoaded] = useState(false);
  const [sales, setSales] = useState<Sale[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Named[]>([]);
  const [warehouses, setWarehouses] = useState<Named[]>([]);
  const [banks, setBanks] = useState<Named[]>([]);
  const [tillForm, setTillForm] = useState<TillForm | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fieldProps = (key: string) => ({
    className: INPUT,
    "aria-invalid": !!errors[key],
    "aria-describedby": errors[key] ? "pos-error-" + key : undefined,
    onChangeCapture: () => { if (errors[key]) setErrors((prev) => ({ ...prev, [key]: "" })); },
  });
  const fieldError = (key: string) => errors[key] && (
    <p id={"pos-error-" + key} role="alert" className="mt-1 text-xs text-rose-600">{tp(errors[key])}</p>
  );
  const showFormError = (err: unknown, title: string, fields: string[]) => {
    const entries = Object.entries(apiFieldErrors(err)).filter(([key, message]) => fields.includes(key) && typeof message === "string" && message);
    if (entries.length) setErrors(Object.fromEntries(entries));
    else ToasterService.error(title, apiError(err, "Please try again."));
  };
  const [openingCash, setOpeningCash] = useState("");
  const [closing, setClosing] = useState<{ counted: string; notes: string } | null>(null);
  // A closed shift whose cash difference finance couldn't take yet
  const [unposted, setUnposted] = useState<Shift | null>(null);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [cash, setCash] = useState("");
  const [card, setCard] = useState("");
  const [cardReference, setCardReference] = useState("");
  // A van's till (8.7.2): part of a named customer's sale may go on their account
  const [vanTills, setVanTills] = useState<{ id: number; tillId: number; active: boolean }[]>([]);
  const [account, setAccount] = useState("");
  const [reference, setReference] = useState(newReference);
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  // An exchange return whose credit pays for this sale
  const [exchange, setExchange] = useState<PosReturn | null>(null);
  const [lastReturn, setLastReturn] = useState<PosReturn | null>(null);
  // Exchange credits no sale has used, from any till or shift
  const [openCredits, setOpenCredits] = useState<PosReturn[]>([]);
  // A supervisor approving at this till with their PIN: a return, paying a credit out (payOut: how), or (no item) the sale's prices
  const [pinAsk, setPinAsk] = useState<{ item: PosReturn | null; payOut: "CASH" | "CARD" | null; supervisorId: string; pin: string } | null>(null);
  const [supervisors, setSupervisors] = useState<{ userId: string; username: string | null }[]>([]);
  const [myPin, setMyPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  // Without a connection (9.3.8): selling from what this till kept then; null = connected
  const { access, user } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const owner = offlineOwner(tenant, String(user?.userId || user?.id || ""));
  const { offline } = usePwa();
  const queued = useQueuedSales(tenant ? owner : null);
  const [offlineFrom, setOfflineFrom] = useState<number | null>(null);
  const [packAt, setPackAt] = useState<number | null>(null);
  const packCompany = useRef<unknown>(null);
  // Card terminals: those of every till, the one in use, the payment on it, and payments that have no sale
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [terminalId, setTerminalId] = useState<number | null>(null);
  const [cardPayment, setCardPayment] = useState<CardPayment | null>(null);
  const [openPayments, setOpenPayments] = useState<CardPayment[]>([]);
  const [settingUp, setSettingUp] = useState(false);
  // Short path POS1: how far under the price (%) a cashier may try without the PIN; null = the rule isn't on
  const [band, setBand] = useState<number | null>(null);
  const [bandOpen, setBandOpen] = useState(false);

  // No answer from the server: on with what this till kept, when it may sell without a connection
  const goOffline = useCallback(async (): Promise<boolean> => {
    const pack = tenant && tillId ? await readPosPack<Till, Shift, Product, Terminal>(owner, tillId) : null;
    if (!pack?.data.till.offlineSales) return false;
    setTills([pack.data.till]);
    setShift(pack.data.shift);
    setShiftLoaded(true);
    setProducts(pack.data.products);
    setTerminals(pack.data.terminals);
    packCompany.current = pack.data.company;
    setReturning(null);
    setClosing(null);
    setOfflineFrom(pack.at);
    return true;
  }, [owner, tenant, tillId]);

  const loadTills = useCallback(() => {
    axios.get<Till[]>(`${POS}/tills`).then((r) => { setTills(asArray<Till>(r.data)); setOfflineFrom(null); }).catch(async (err) => {
      if (noAnswer(err) && (await goOffline())) return;
      setTills((known) => known ?? []);
      ToasterService.error("The tills could not be loaded", apiError(err, "Is the sales service running?"));
    });
  }, [goOffline]);
  // Once: the till chosen later has its own loading
  const loadTillsNow = useRef(loadTills);
  loadTillsNow.current = loadTills;

  useEffect(() => {
    if (offlineFrom != null) return;
    loadTillsNow.current();
    terminalsApi.list().then(setTerminals).catch(() => undefined);
    void readBand().then(setBand);
    axios.get("/v1/api/common/products").then((r) => setProducts(asArray<Product>(r.data).filter((p) => p.active !== false))).catch(() => undefined);
    axios.get("/v1/api/common/customers").then((r) => setCustomers(asArray<Named>(r.data))).catch(() => setCustomers([]));
    axios.get("/v1/api/inventory/warehouses").then((r) => setWarehouses(asArray<Named>(r.data))).catch(() => setWarehouses([]));
    axios.get("/v1/api/sales/vans").then((r) => setVanTills(asArray<{ id: number; tillId: number; active: boolean }>(r.data))).catch(() => setVanTills([]));
    // Finance's accounts are optional here: a cashier without finance access just uses the company's defaults
    axios.get("/v1/api/invoice/bank-accounts").then((r) => setBanks(asArray<Named>(r.data))).catch(() => setBanks([]));
  }, [offlineFrom]);

  const loadShift = useCallback(async () => {
    if (!tillId) return;
    try {
      const { data, status } = await axios.get<Shift>(`${POS}/shifts/current`, { params: { tillId } });
      const current = status === 204 || !data ? null : data;
      setShift(current);
      setSales(current ? asArray<Sale>((await axios.get(`${POS}/sales`, { params: { shiftId: current.id } })).data) : []);
      setReturns(current ? asArray<PosReturn>((await axios.get(`${POS}/returns`, { params: { shiftId: current.id } })).data) : []);
    } catch (err) {
      if (noAnswer(err) && (await goOffline())) return;
      ToasterService.error("The shift could not be loaded", apiError(err, "Please try again."));
    } finally {
      setShiftLoaded(true);
    }
  }, [tillId, goOffline]);

  const till = tills?.find((x) => x.id === tillId) ?? null;
  const currency = till?.currencyCode ?? companyCurrency();
  const van = vanTills.find((v) => v.active && v.tillId === tillId) ?? null;

  // What the till needs without a connection, kept while it has one; again every half hour
  useEffect(() => {
    if (!tenant || !till?.offlineSales || !shift || products.length === 0 || offlineFrom != null) {
      setPackAt(null);
      return;
    }
    let live = true;
    const keep = async () => {
      const had = await readPosPack<Till, Shift, Product, Terminal>(owner, till.id);
      if (had && had.data.shift.id === shift.id && JSON.stringify(had.data.till) === JSON.stringify(till) && had.data.products.length === products.length
        && Date.now() - had.at < PACK_MINUTES * 60 * 1000) {
        if (live) setPackAt(had.at);
        return;
      }
      // Each product and each of its units at the walk-in customer's price
      const wanted = products.flatMap((p) => [{ productId: p.id, quantity: 1, unitCode: null as string | null }, ...(p.units ?? []).map((x) => ({ productId: p.id, quantity: 1, unitCode: x.unitCode as string | null }))]);
      const prices: (number | null)[] = [];
      for (let i = 0; i < wanted.length; i += 300) {
        const answer = await pricingApi.prices(till.walkInCustomerId, till.currencyCode, todayIso(), wanted.slice(i, i + 300));
        prices.push(...answer.map((a) => a.unitPrice));
      }
      if (!live) return;
      let next = 0;
      const priced = products.map((p): Product => {
        const own = prices[next++];
        return {
          id: p.id, productCode: p.productCode, productName: p.productName, nameArabic: p.nameArabic, barcode: p.barcode, uom: p.uom, taxCode: p.taxCode, stockItem: p.stockItem,
          batchTracking: p.batchTracking, serialTracking: p.serialTracking, expiryTracking: p.expiryTracking, sellingPrice: own ?? p.sellingPrice ?? null,
          units: (p.units ?? []).map((x) => ({ unitCode: x.unitCode, factor: x.factor, barcode: x.barcode, sellingPrice: prices[next++] ?? x.sellingPrice ?? null })),
        };
      });
      const company = await loadCompany().catch(() => null);
      const pack = await savePosPack(owner, till.id, { till, shift, products: priced, terminals, company });
      if (live) setPackAt(pack.at);
    };
    const now = () => void keep().catch((err) => {
      if (live && !noAnswer(err) && !axios.isAxiosError(err)) ToasterService.error(tp("This device couldn't keep what's needed to sell without a connection (a private window, or no space left)."));
    });
    now();
    const timer = window.setInterval(now, PACK_MINUTES * 60 * 1000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
    // The shift's totals change with every sale; only another shift needs keeping
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant, owner, till, shift?.id, products, terminals, offlineFrom]);

  // Back in reach? Asked quietly; the till then loads as usual
  useEffect(() => {
    if (offlineFrom == null) return;
    const ask = () => void axios.get(`${POS}/tills`, { quiet: true } as object).then(() => setOfflineFrom(null)).catch(() => undefined);
    if (!offline) ask();
    const timer = window.setInterval(ask, TRY_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [offlineFrom, offline]);
  const wasOffline = useRef(false);
  useEffect(() => {
    if (wasOffline.current && offlineFrom == null) void loadShift();
    wasOffline.current = offlineFrom != null;
  }, [offlineFrom, loadShift]);

  // What waits is sent as soon as there is a connection
  const waiting = queued.some((x) => !x.refused);
  const sendSales = useCallback(async () => {
    const count = await sendQueuedSales(owner);
    if (count > 0) {
      ToasterService.success(tp("{count} sale(s) sent.", { count }));
      void loadShift();
    }
  }, [owner, loadShift]);
  useEffect(() => {
    if (!tenant || !waiting || offline || offlineFrom != null) return;
    void sendSales();
    const timer = window.setInterval(() => void sendSales(), TRY_AGAIN_MS);
    return () => window.clearInterval(timer);
  }, [tenant, waiting, offline, offlineFrom, sendSales]);

  // Payments on this shift's terminals that have no sale
  useEffect(() => {
    if (!shift || offlineFrom != null || !terminals.some((x) => x.connected)) {
      setOpenPayments([]);
      return;
    }
    let live = true;
    terminalsApi.open(shift.id).then((list) => live && setOpenPayments(list)).catch(() => undefined);
    return () => { live = false; };
  }, [shift, terminals, offlineFrom, cardPayment?.id, cardPayment?.status]);

  const decimals = decimalsOf(currency);
  const round = useCallback((value: number) => Math.round(value * 10 ** decimals) / 10 ** decimals, [decimals]);
  const money = useCallback((value: number | null | undefined) => (value == null ? "—" : formatMoney(value, { currency })), [currency]);

  // Again with each load of the shift, so a credit just given, used or paid out shows as it is
  useEffect(() => {
    if (!shift || offlineFrom != null) {
      setOpenCredits([]);
      return;
    }
    axios.get(`${POS}/returns/open-credits`, { params: { currency } }).then((r) => setOpenCredits(asArray<PosReturn>(r.data))).catch(() => setOpenCredits([]));
  }, [shift, currency, offlineFrom]);

  useEffect(() => {
    setErrors({});
    setShiftLoaded(false);
    void loadShift();
    try {
      if (tillId) localStorage.setItem(TILL_KEY, String(tillId));
    } catch { /* only a convenience */ }
  }, [tillId, loadShift]);

  // A remembered till that's gone: choose again; a single till needs no choosing
  useEffect(() => {
    if (!tills) return;
    const usable = tills.filter((x) => x.active);
    if (offlineFrom != null) return;
    if (tillId && !usable.some((x) => x.id === tillId)) setTillId(usable.length === 1 ? usable[0].id : null);
    else if (!tillId && usable.length === 1) setTillId(usable[0].id);
  }, [tills, tillId, offlineFrom]);

  const wanted = useTextMatch(search);
  const matches = useMemo(() => {
    if (!search.trim()) return [];
    return products.filter((p) => wanted(p.productCode, p.productName, p.barcode, ...(p.units ?? []).map((u) => u.barcode))).slice(0, 8);
  }, [search, wanted, products]);

  const addProduct = async (product: Product, unitCode: string | null = null, quantity = 1) => {
    setSearch("");
    searchRef.current?.focus();
    const unit = unitOf(product, unitCode);
    const existing = cart.find((l) => l.product.id === product.id && l.unitCode === (unit?.unitCode ?? null));
    if (existing && !product.serialTracking) {
      setCart((c) => c.map((l) => (l.key === existing.key ? { ...l, quantity: String(Number(l.quantity) + quantity) } : l)));
      return;
    }
    if (existing) {
      ToasterService.error("This item is already on the sale; add its serial numbers there.");
      return;
    }
    const key = `c${seq++}`;
    // Prices are kept net; a tax-inclusive till shows and takes them with the tax in
    const shown = (net: number) => String(till?.pricesIncludeTax ? round(net * (1 + (taxRateFromCode(product.taxCode) ?? 0) / 100)) : net);
    const catalogue = catalogueNet(product, unit);
    const price = catalogue != null ? shown(catalogue) : "";
    setCart((c) => [...c, { key, product, unitCode: unit?.unitCode ?? null, quantity: String(quantity), unitPrice: price, listPrice: price, discount: "", batchNumber: "", serials: "" }]);
    // Without a connection the pack's prices are the till's, and batches are typed
    if (offlineFrom != null) return;
    // INV-3: a batch-tracked product starts on its first-expiring batch in the till's warehouse (the cashier can change it)
    if ((product.batchTracking || product.expiryTracking) && till?.warehouseId) {
      void batchApi.first(till.warehouseId, product.id, Number(unit?.factor ?? 1), Number(customerId) || null)
        .then((batch) => {
          if (batch) setCart((c) => c.map((l) => (l.key === key && !l.batchNumber
            ? { ...l, batchNumber: batch.number, onlyBatch: batch.only ? { number: batch.number, available: batch.available } : undefined } : l)));
        });
    }
    // The customer's or price list's price, when there is one
    const customer = Number(customerId) || till?.walkInCustomerId || null;
    try {
      const [line] = await pricingApi.prices(customer, currency, todayIso(), [{ productId: product.id, quantity, unitCode: unit?.unitCode ?? null }]);
      if (line?.unitPrice != null) {
        const listed = shown(Number(line.unitPrice));
        setCart((c) => c.map((l) => (l.key === key ? { ...l, unitPrice: listed, listPrice: listed } : l)));
      }
    } catch { /* the catalogue price stays */ }
  };

  // A barcode scanner types the code and presses Enter
  const onSearchKey = (event: React.KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const q = search.trim().toLowerCase();
    const exact = products.find((p) => [p.barcode, p.productCode].some((v) => String(v ?? "").toLowerCase() === q));
    // A unit's own barcode (the carton's) adds one of that unit
    const byUnit = exact ? null : products.find((p) => (p.units ?? []).some((u) => String(u.barcode ?? "").toLowerCase() === q));
    if (exact) void addProduct(exact);
    else if (byUnit) void addProduct(byUnit, (byUnit.units ?? []).find((u) => String(u.barcode ?? "").toLowerCase() === q)?.unitCode ?? null);
    else if (matches.length === 1) void addProduct(matches[0]);
    else if (q) ToasterService.error("No product with that barcode or code.");
  };

  const setLine = (key: string, patch: Partial<CartLine>) => setCart((c) => c.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  // Another unit on a line: priced again for it (the customer's, list's or catalogue's price per that unit)
  const changeUnit = async (line: CartLine, unitCode: string | null) => {
    const unit = unitOf(line.product, unitCode);
    const shown = (net: number) => String(till?.pricesIncludeTax ? round(net * (1 + (taxRateFromCode(line.product.taxCode) ?? 0) / 100)) : net);
    const catalogue = catalogueNet(line.product, unit);
    const fallback = catalogue != null ? shown(catalogue) : "";
    setLine(line.key, { unitCode: unit?.unitCode ?? null, unitPrice: fallback, listPrice: fallback });
    if (offlineFrom != null) return;
    const customer = Number(customerId) || till?.walkInCustomerId || null;
    try {
      const [price] = await pricingApi.prices(customer, currency, todayIso(), [{ productId: line.product.id, quantity: Number(line.quantity) || 1, unitCode: unit?.unitCode ?? null }]);
      if (price?.unitPrice != null) {
        const listed = shown(Number(price.unitPrice));
        setLine(line.key, { unitPrice: listed, listPrice: listed });
      }
    } catch { /* the catalogue price stays */ }
  };

  const inclusive = !!till?.pricesIncludeTax;
  const lineAmounts = useCallback((line: CartLine) => {
    const gross = round((Number(line.quantity) || 0) * (Number(line.unitPrice) || 0));
    const rate = taxRateFromCode(line.product.taxCode) ?? 0;
    if (inclusive) {
      // The price already holds the tax: the line's total is what the customer pays
      const total = Math.max(0, round(gross - (Number(line.discount) || 0)));
      const taxable = round(total / (1 + rate / 100));
      return { taxable, rate, tax: round(total - taxable), total };
    }
    const taxable = Math.max(0, round(gross - (Number(line.discount) || 0)));
    const tax = round((taxable * rate) / 100);
    return { taxable, rate, tax, total: round(taxable + tax) };
  }, [round, inclusive]);

  const totals = useMemo(() => {
    const rows = cart.map(lineAmounts);
    const subTotal = round(rows.reduce((s, r) => s + r.taxable, 0));
    const tax = round(rows.reduce((s, r) => s + r.tax, 0));
    return { subTotal, tax, total: round(subTotal + tax) };
  }, [cart, lineAmounts, round]);

  const cardAmount = Number(card) || 0;
  const terminalsHere = terminals.filter((x) => x.active && x.tillId === tillId);
  const terminal = terminalsHere.find((x) => x.id === terminalId) ?? (terminalsHere.length === 1 ? terminalsHere[0] : null);
  const onTerminal = cardPayment?.status === "WAITING" || cardPayment?.status === "APPROVED";
  const showApprovalRequired = cardAmount > 0 && !!terminal && !onTerminal;
  const takePayment = useCallback((payment: CardPayment | null) => {
    setCardPayment(payment);
    if (payment?.status === "APPROVED") {
      setTerminalId(payment.terminalId);
      setCard(String(payment.amount));
      setCardReference(payment.approvalCode ?? "");
    }
  }, []);
  const credit = exchange ? Number(exchange.refundAmount) : 0;
  // The new items must be worth at least the exchange credit
  const creditTooBig = credit > 0 && cart.length > 0 && totals.total < credit;
  // On account: only a van, a named customer, with a connection and no exchange
  const accountAllowed = !!van && !!customerId && !exchange && offlineFrom == null;
  const accountAmount = accountAllowed ? Number(account) || 0 : 0;
  const cashDue = round(Math.max(0, totals.total - credit - cardAmount - accountAmount));
  const tendered = Number(cash) || 0;
  const change = round(Math.max(0, tendered - cashDue));
  const short = round(Math.max(0, cashDue - tendered));

  useEffect(() => {
    setErrors((current) => current.cardAmount || current.cashTendered
      ? { ...current, cardAmount: "", cashTendered: "" } : current);
  }, [card, cash, account, totals.total]);

  const resetSale = () => {
    setCart([]);
    setCash("");
    setCard("");
    setCardReference("");
    setCardPayment(null);
    setCustomerId("");
    setAccount("");
    setExchange(null);
    setReference(newReference());
    searchRef.current?.focus();
  };

  // Lines below their price or with a discount: a supervisor's, or allowed with a supervisor's PIN
  const lowered = cart.filter((l) => (l.listPrice !== "" && Number(l.unitPrice) < Number(l.listPrice) - 0.005) || Number(l.discount) > 0);

  const complete = async (approval?: { supervisorId: string; pin: string }) => {
    if (!shift || cart.length === 0) return;
    if (cart.some((l) => !(Number(l.quantity) > 0) || l.unitPrice === "" || Number(l.unitPrice) < 0)) {
      ToasterService.error("Each item needs a quantity and a price.");
      return;
    }
    // One serial number per piece (a carton of 24 has 24)
    const noSerials = cart.find((l) => l.product.serialTracking && l.serials.split(/[\s,]+/).filter(Boolean).length !== Number(l.quantity) * sizeOf(l));
    if (noSerials) {
      ToasterService.error(t("{product}: enter one serial number per unit.", { product: noSerials.product.productCode ?? "" }));
      return;
    }
    const noBatch = cart.find((l) => (l.product.batchTracking || l.product.expiryTracking) && !l.batchNumber.trim());
    if (noBatch) {
      ToasterService.error(t("{product}: enter the batch number.", { product: noBatch.product.productCode ?? "" }));
      return;
    }
    if (creditTooBig) {
      ToasterService.error(t("The new items are worth less than the exchange credit of {amount}.", { amount: money(credit) }));
      return;
    }
    if (short > 0) {
      ToasterService.error(t("The payment is {amount} short.", { amount: money(short) }));
      return;
    }
    if (cardAmount > 0 && terminalsHere.length > 0 && !terminal) {
      ToasterService.error(tp("Choose the card terminal."));
      return;
    }
    if (cardPayment?.status === "WAITING" || (cardAmount > 0 && terminal && cardPayment?.status !== "APPROVED" && !cardReference.trim())) {
      ToasterService.error(cardPayment?.status === "WAITING" ? tp("Waiting for the customer to pay on {name}", { name: cardPayment.terminalName }) : tp("Enter the approval code from the terminal's slip."));
      return;
    }
    if (lowered.length > 0 && !canApprove && !approval) {
      if (offlineFrom != null) {
        ToasterService.error(tp("Without a connection only a supervisor can change it"));
        return;
      }
      // With the discount band on, the server says whether this sale needs the PIN
      if (band == null) {
        await askPin(null, null);
        return;
      }
    }
    const body = {
        approval: approval ?? null,
        cardTerminalId: cardAmount > 0 ? terminal?.id ?? null : null, cardPaymentId: cardPayment?.status === "APPROVED" ? cardPayment.id : null,
        clientReference: reference, shiftId: shift.id, customerId: exchange ? null : customerId ? Number(customerId) : null,
        exchangeReturnId: exchange?.id ?? null,
        cashTendered: tendered, cardAmount, cardReference: cardReference.trim() || null,
        onAccount: accountAmount > 0 ? accountAmount : null,
        lines: cart.map((l) => ({
          productId: l.product.id, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), discountAmount: Number(l.discount) || null,
          taxCode: l.product.taxCode ?? null, taxRate: lineAmounts(l).rate, batchNumber: l.batchNumber.trim() || null,
          serialNumbers: l.serials.split(/[\s,]+/).filter(Boolean), unitCode: l.unitCode,
        })),
    };
    setBusy(true);
    if (offlineFrom != null) {
      await keepSale(body);
      setBusy(false);
      return;
    }
    try {
      const { data } = await axios.post<Sale>(`${POS}/sales`, body);
      setLastSale(data);
      if (data.status === "COMPLETED") ToasterService.success(`${data.saleNumber}: ${t("sale complete")}.`);
      else ToasterService.error(t("The goods are sold but the invoice is pending. Retry it from the shift's sales."), data.invoiceError ? posMessage(data.invoiceError) : undefined);
      setPinAsk(null);
      resetSale();
      await loadShift();
    } catch (err) {
      setPinAsk((ask) => (ask ? { ...ask, pin: "" } : ask));
      // No answer: it may have been made. Kept under the same reference, it's sent again and never made twice
      if (noAnswer(err) && till?.offlineSales && tenant) {
        // A lower price nobody has allowed yet is never kept to be sent later
        if (lowered.length > 0 && !canApprove && !approval) {
          ToasterService.error(bandNoConnection());
          return;
        }
        if (approval || exchange) ToasterService.error(tp("There's no connection. With a supervisor's PIN or an exchange credit the sale has to wait; try again."));
        else if (await keepSale(body)) await goOffline();
        return;
      }
      const message = apiError(err, "Please try again.");
      if (!approval && !canApprove && needsSupervisor(message)) {
        await askPin(null, null);
        return;
      }
      const underpaid = /payment is less than the total of ([\d,]+(?:\.\d+)?)/i.exec(message);
      if (underpaid) {
        const total = money(Number(underpaid[1].replace(/,/g, "")));
        const cardOnly = cardAmount > 0 && !tendered && !credit && !accountAmount;
        setErrors(cardOnly
          ? { cardAmount: tp("The card amount {amount} is less than the total {total}.", { amount: money(cardAmount), total }) }
          : { cashTendered: tp("The payment is less than the total {total}.", { total }) });
      } else if (apiFieldErrors(err).pin && pinAsk) {
        showFormError(err, "Not approved", ["pin"]);
      } else {
        ToasterService.error("The sale could not be completed", vanMessage(posMessage(message, products)));
      }
    } finally {
      setBusy(false);
    }
  };

  // A sale made without a connection: on this device until it's sent. False when the device wouldn't keep it
  const keepSale = async (body: Record<string, unknown>): Promise<boolean> => {
    if (!till) return false;
    const at = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const number = `${till.code.slice(0, 18)}-${pad(at.getFullYear() % 100)}${pad(at.getMonth() + 1)}${pad(at.getDate())}-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}-${reference.replace(/[^a-z0-9]/gi, "").slice(0, 3).toUpperCase()}`;
    try {
      await queueSale({ reference, owner, number, tillId: till.id, currency, total: totals.total, at: at.getTime(), body: { ...body, approval: null, offline: { number, soldAt: at.toISOString() } } });
    } catch {
      ToasterService.error(tp("This device couldn't keep the sale (a private window, or no space left). Don't hand over the goods."));
      return false;
    }
    setLastSale({
      id: 0, saleNumber: number, offlineNumber: number, soldAt: at.toISOString(), soldBy: user?.fullName || user?.username || null, customerName: null, currencyCode: currency, invoiceNumber: null,
      status: "OFFLINE", invoiceError: null, subTotal: totals.subTotal, taxAmount: totals.tax, grandTotal: totals.total, cashAmount: cashDue, cardAmount, cashTendered: tendered, changeGiven: change,
      cardReference: cardReference.trim() || null,
      lines: cart.map((l) => {
        const a = lineAmounts(l);
        return { productId: l.product.id, productCode: l.product.productCode ?? null, productName: l.product.productName ?? null, quantity: Number(l.quantity), unitCode: l.unitCode, unitPrice: Number(l.unitPrice), discountAmount: Number(l.discount) || null, taxRate: a.rate, taxAmount: a.tax, lineTotal: a.total };
      }),
    });
    ToasterService.success(tp("{number}: kept on this device; it's sent when the connection is back.", { number }));
    setPinAsk(null);
    resetSale();
    return true;
  };

  const retry = async (sale: Sale) => {
    try {
      const { data } = await axios.post<Sale>(`${POS}/sales/${sale.id}/retry-invoice`);
      if (data.status === "COMPLETED") ToasterService.success(`${data.saleNumber}: ${data.invoiceNumber}`);
      else ToasterService.error("The invoice could not be made yet", data.invoiceError ? posMessage(data.invoiceError) : undefined);
      await loadShift();
    } catch (err) {
      ToasterService.error("The invoice could not be made yet", posMessage(apiError(err, "Please try again.")));
    }
  };

  const findSale = async (number: string) => {
    if (!number.trim()) return;
    try {
      const { data } = await axios.get<ReturnableSale>(`${POS}/sales/lookup`, { params: { number: number.trim() } });
      setErrors((current) => ({ ...current, reason: "" }));
      setReturning({ ...blankReturn(number.trim()), sale: data });
    } catch (err) {
      ToasterService.error("That receipt could not be found", apiError(err, "Check the number."));
    }
  };

  const returnValue = (form: ReturnForm) =>
    round((form.sale?.lines ?? []).reduce((sum, l) => sum + (l.lineTotal / l.quantity) * (Number(form.quantities[l.saleLineId]) || 0), 0));

  // Within the till's limit a cashier's return goes through; above it a supervisor approves (a supervisor's own goes through)
  const limit = till?.returnApprovalLimit == null ? null : Number(till.returnApprovalLimit);
  const needsApproval = (amount: number) => !canApprove && (limit == null || amount > limit);
  // What can still go back the way the sale was paid
  const refundableBy = (form: ReturnForm) =>
    form.method === "CASH" ? form.sale?.cashRefundable : form.method === "CARD" ? form.sale?.cardRefundable : undefined;

  const submitReturn = async () => {
    if (!shift || !returning?.sale) return;
    const sale = returning.sale;
    const lines = sale.lines.map((l) => ({
      saleLineId: l.saleLineId, quantity: Number(returning.quantities[l.saleLineId]) || 0,
      serialNumbers: (l.serialNumbers?.length ?? 0) > 0 ? returning.serials[l.saleLineId] ?? [] : undefined,
    })).filter((l) => l.quantity > 0);
    if (lines.length === 0) {
      ToasterService.error("Enter how many are coming back.");
      return;
    }
    if (lines.some((l) => !Number.isInteger(l.quantity))) {
      ToasterService.error("Returns are in whole units.");
      return;
    }
    const tooMany = sale.lines.find((l) => (Number(returning.quantities[l.saleLineId]) || 0) > l.returnable);
    if (tooMany) {
      ToasterService.error(t("Only {count} of {product} can still come back.", { count: tooMany.returnable, product: tooMany.productCode ?? "" }));
      return;
    }
    const serialsMissing = lines.find((l) => l.serialNumbers && l.serialNumbers.length !== l.quantity * serialsPerUnit(sale.lines.find((s) => s.saleLineId === l.saleLineId)));
    if (serialsMissing) {
      ToasterService.error("Tick one serial number for each unit coming back.");
      return;
    }
    if (!returning.reason.trim()) {
      setErrors({ reason: "Enter why the goods came back." });
      return;
    }
    const value = returnValue(returning);
    const allowed = refundableBy(returning);
    if (allowed != null && value > Number(allowed) + 0.005) {
      ToasterService.error(t("Only {amount} can go back this way: refund what was paid by card to the card, and cash in cash.", { amount: money(Number(allowed)) }));
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post<PosReturn>(`${POS}/returns`, {
        clientReference: returning.reference, saleId: sale.id, shiftId: shift.id, refundMethod: returning.method,
        reason: returning.reason.trim(), restock: returning.restock, lines,
      });
      returned(data);
      setReturning(null);
      await loadShift();
    } catch (err) {
      ToasterService.error("The return could not be made", apiError(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  // What the till does once a return is in: tell the cashier, offer the slip, and an exchange's credit goes onto the next sale
  const returned = (data: PosReturn) => {
    if (data.status === "AWAITING_APPROVAL") {
      ToasterService.success(t("{number} waits for a supervisor to approve it (over the till's limit).", { number: data.returnNumber }));
      return;
    }
    if (data.status !== "COMPLETED") {
      ToasterService.error("The return isn't finished. Retry it from the shift's returns.", data.errorMessage ?? undefined);
      return;
    }
    setLastReturn(data);
    if (data.refundMethod === "EXCHANGE") {
      setExchange(data);
      ToasterService.success(t("{number}: exchange credit {amount}. Ring up the new items.", { number: data.returnNumber, amount: money(data.refundAmount) }));
    } else {
      ToasterService.success(`${data.returnNumber}: ${t("refund")} ${money(data.refundAmount)}`);
    }
  };

  const decide = async (item: PosReturn, approve: boolean) => {
    let reason: string | null = null;
    if (!approve) {
      reason = await askText(t("Why is the return rejected?")) ?? null;
      if (reason === null) return;
    }
    setBusy(true);
    try {
      const { data } = approve
        ? await axios.post<PosReturn>(`${POS}/returns/${item.id}/approve`)
        : await axios.post<PosReturn>(`${POS}/returns/${item.id}/reject`, { reason });
      if (approve) returned(data);
      else ToasterService.success(t("{number} rejected; nothing was paid back.", { number: data.returnNumber }));
      await loadShift();
    } catch (err) {
      ToasterService.error(approve ? "The return could not be approved" : "The return could not be rejected", apiError(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const askPin = async (item: PosReturn | null, method: "CASH" | "CARD" | null) => {
    try {
      const { data } = await axios.get(`${POS}/supervisors`);
      const list = asArray<{ userId: string; username: string | null }>(data);
      if (list.length === 0) {
        ToasterService.error("No supervisor has a till PIN yet. They set it on this page with My till PIN.");
        return;
      }
      setSupervisors(list);
      setErrors({});
      setPinAsk({ item, payOut: method, supervisorId: list.length === 1 ? list[0].userId : "", pin: "" });
    } catch (err) {
      ToasterService.error("The supervisors could not be loaded", apiError(err, "Please try again."));
    }
  };

  const submitPin = async () => {
    if (!pinAsk || !shift) return;
    if (!pinAsk.supervisorId || !pinAsk.pin) {
      ToasterService.error("Choose the supervisor and enter their PIN.");
      return;
    }
    const approval = { supervisorId: pinAsk.supervisorId, pin: pinAsk.pin };
    if (!pinAsk.item) {
      await complete(approval);
      return;
    }
    setBusy(true);
    try {
      const { data } = pinAsk.payOut
        ? await axios.post<PosReturn>(`${POS}/returns/${pinAsk.item.id}/pay-out`, { shiftId: shift.id, refundMethod: pinAsk.payOut, approval })
        : await axios.post<PosReturn>(`${POS}/returns/${pinAsk.item.id}/approve-by-pin`, approval);
      if (pinAsk.payOut && exchange?.id === pinAsk.item.id) setExchange(null);
      setPinAsk(null);
      returned(data);
      await loadShift();
    } catch (err) {
      setPinAsk((ask) => (ask ? { ...ask, pin: "" } : ask));
      showFormError(err, "Not approved", ["pin"]);
    } finally {
      setBusy(false);
    }
  };

  const saveMyPin = async (remove: boolean) => {
    setBusy(true);
    try {
      await (remove ? axios.post(`${POS}/my-pin/remove`) : axios.post(`${POS}/my-pin`, { pin: myPin }));
      setMyPin(null);
      ToasterService.success(t(remove ? "Your till PIN is removed." : "Your till PIN is set."));
    } catch (err) {
      const { pin } = apiFieldErrors(err);
      if (typeof pin === "string") setErrors({ myPin: pin });
      else ToasterService.error("The PIN could not be saved", apiError(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  // An unused exchange credit: for the sale being rung up, or paid out (over the limit: with a supervisor's PIN)
  const creditActions = (r: PosReturn, printSlip?: React.ReactNode) => ReusableTable.renderRowActions(
    <>
      {exchange?.id !== r.id && <button type="button" className={SECONDARY_BUTTON} onClick={() => setExchange(r)}>{t("Use for a sale")}</button>}
      <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void payOut(r, "CASH")}>{t("Pay out in cash")}</button>
      <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void payOut(r, "CARD")}>{t("Pay out to card")}</button>
      {printSlip}
    </>
  );

  const payOut = async (item: PosReturn, method: "CASH" | "CARD") => {
    if (!shift) return;
    if (needsApproval(Number(item.refundAmount))) {
      await askPin(item, method);
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post<PosReturn>(`${POS}/returns/${item.id}/pay-out`, { shiftId: shift.id, refundMethod: method });
      if (exchange?.id === item.id) setExchange(null);
      returned(data);
      await loadShift();
    } catch (err) {
      ToasterService.error("The credit could not be paid out", apiError(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const retryReturn = async (item: PosReturn) => {
    try {
      const { data } = await axios.post<PosReturn>(`${POS}/returns/${item.id}/retry`);
      if (data.status === "COMPLETED") ToasterService.success(`${data.returnNumber}: ${t("finished")}`);
      else ToasterService.error("The return isn't finished. Retry it from the shift's returns.", data.errorMessage ?? undefined);
      await loadShift();
    } catch (err) {
      ToasterService.error("The return could not be made", apiError(err, "Please try again."));
    }
  };

  const openShift = async () => {
    if (!tillId) return;
    setBusy(true);
    try {
      await axios.post(`${POS}/shifts`, { tillId, openingCash: Number(openingCash) || 0 });
      setOpeningCash("");
      await loadShift();
    } catch (err) {
      showFormError(err, "The shift could not be opened", ["openingCash"]);
    } finally {
      setBusy(false);
    }
  };

  const closeShift = async () => {
    if (!shift || !closing) return;
    if (queued.some((x) => x.tillId === tillId)) {
      ToasterService.error(tp("Send the sales kept on this device before you close the shift."));
      return;
    }
    if (closing.counted === "") {
      setErrors({ countedCash: "Enter the cash counted in the till." });
      return;
    }
    setBusy(true);
    try {
      const { data } = await axios.post<Shift>(`${POS}/shifts/${shift.id}/close`, { countedCash: Number(closing.counted), notes: closing.notes || null });
      const difference = Number(data.cashDifference);
      ToasterService.success(difference === 0 ? t("Shift closed. The cash matches.")
        : t("Shift closed. Cash is {state} by {amount}.", { state: t(difference < 0 ? "short" : "over"), amount: money(Math.abs(difference)) }));
      // The difference goes to the ledger (Cash over and short); if finance couldn't take it, it can be sent again
      setUnposted(difference !== 0 && data.differencePosted === false ? data : null);
      setClosing(null);
      setLastSale(null);
      await loadShift();
    } catch (err) {
      if (Number(closing.counted) < 0 && apiFieldErrors(err).countedCash) setErrors({ countedCash: "Cash counted cannot be negative." });
      else showFormError(err, "The shift could not be closed", ["countedCash"]);
    } finally {
      setBusy(false);
    }
  };

  const postDifference = async (closed: Shift) => {
    setBusy(true);
    try {
      const { data } = await axios.post<Shift>(`${POS}/shifts/${closed.id}/post-difference`);
      if (data.differencePosted) {
        ToasterService.success(t("The cash difference is in the ledger."));
        setUnposted(null);
      } else {
        ToasterService.error(t("The cash difference could not be posted yet."), data.differenceError ?? undefined);
        setUnposted(data);
      }
    } catch (err) {
      ToasterService.error(t("The cash difference could not be posted yet."), apiError(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const saveTill = async () => {
    if (!tillForm) return;
    if (!tillForm.code.trim() || !tillForm.name.trim() || !tillForm.warehouseId || !tillForm.walkInCustomerId) {
      setErrors({
        code: tillForm.code.trim() ? "" : "Enter the till code.",
        name: tillForm.name.trim() ? "" : "Enter the till name.",
        warehouseId: tillForm.warehouseId ? "" : "Choose a warehouse.",
        walkInCustomerId: tillForm.walkInCustomerId ? "" : "Choose a walk-in customer.",
      });
      return;
    }
    setBusy(true);
    try {
      const body = {
        code: tillForm.code, name: tillForm.name, warehouseId: Number(tillForm.warehouseId), walkInCustomerId: Number(tillForm.walkInCustomerId), currencyCode: tillForm.currencyCode,
        cashAccountId: tillForm.cashAccountId ? Number(tillForm.cashAccountId) : null, cardAccountId: tillForm.cardAccountId ? Number(tillForm.cardAccountId) : null, active: tillForm.active,
        pricesIncludeTax: tillForm.pricesIncludeTax, offlineSales: tillForm.offlineSales,
        returnApprovalLimit: tillForm.returnApprovalLimit.trim() === "" ? null : Number(tillForm.returnApprovalLimit),
      };
      const { data } = await (tillForm.id ? axios.put<Till>(`${POS}/tills/${tillForm.id}`, body) : axios.post<Till>(`${POS}/tills`, body));
      setTillForm(null);
      setTillId(data.id);
      loadTills();
    } catch (err) {
      showFormError(err, "The till could not be saved", ["code", "name", "warehouseId", "walkInCustomerId", "returnApprovalLimit"]);
    } finally {
      setBusy(false);
    }
  };

  // COM-1: a line's product, with its name in Arabic under it (the till's own list, so also without a connection)
  const printedName = (l: { productId?: number | null; productCode: string | null; productName: string | null }) => {
    const arabic = (l.productId == null ? undefined : products.find((p) => p.id === l.productId))?.nameArabic?.trim();
    return escapeHtml(l.productName ?? l.productCode) + (arabic && arabic !== (l.productName ?? "").trim() ? `<div dir="rtl" lang="ar">${escapeHtml(arabic)}</div>` : "");
  };

  const printReceipt = async (sale: Sale) => {
    const company = (await loadCompany().catch(() => null)) ?? (packCompany.current as Awaited<ReturnType<typeof loadCompany>>);
    const unsent = sale.status === "OFFLINE";
    const line = (label: string, value: string, strong = false) => `<tr${strong ? ' class="b"' : ""}><td>${escapeHtml(label)}</td><td class="r">${escapeHtml(value)}</td></tr>`;
    const amount = (value: number | null) => formatMoney(value ?? 0, { currency: sale.currencyCode });
    const taxNumber = company?.taxRegime === "VAT" || company?.taxRegime === "TIN" ? company?.taxNumber : company?.gstin;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(sale.saleNumber)}</title><style>
      body{font:12px monospace;width:72mm;margin:0 auto;padding:4mm}h1{font-size:14px;text-align:center;margin:0}p{margin:2px 0;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:6px}td{padding:1px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}.b td{font-weight:bold;border-top:1px dashed #000}
      @media print{@page{margin:0;size:80mm auto}}</style></head><body>
      <h1>${escapeHtml(company?.legalName || company?.companyName || "")}</h1>
      ${companyNameArabic(company) ? `<h1 dir="rtl" lang="ar">${escapeHtml(companyNameArabic(company))}</h1>` : ""}
      <p>${escapeHtml(company ? companyAddressLines(company).join(", ") : "")}</p>
      ${companyAddressArabic(company) ? `<p dir="rtl" lang="ar">${escapeHtml(companyAddressArabic(company))}</p>` : ""}
      ${taxNumber ? `<p>${company?.taxRegime === "VAT" ? "TRN" : company?.taxRegime === "TIN" ? "TIN" : "GSTIN"}: ${escapeHtml(taxNumber)}</p>` : ""}
      <p><b>${company?.taxRegime === "VAT" && !unsent ? "SIMPLIFIED TAX INVOICE" : "RECEIPT"}</b></p>
      <p>${escapeHtml(sale.invoiceNumber ?? sale.saleNumber)} · ${escapeHtml(formatDateTime(sale.soldAt))}</p>
      ${unsent ? "<p>Sold offline. The tax invoice is issued when the till is connected again.</p>" : ""}
      ${sale.offlineNumber && !unsent ? `<p>${escapeHtml(sale.offlineNumber)}</p>` : ""}
      <p>${escapeHtml(unsent ? "" : sale.saleNumber)}${sale.soldBy ? ` · ${escapeHtml(sale.soldBy)}` : ""}</p>
      <table>${sale.lines.map((l) => `<tr><td colspan="2">${printedName(l)}</td></tr>
        <tr><td>${Number(l.quantity)}${l.unitCode ? ` ${escapeHtml(l.unitCode)}` : ""} x ${escapeHtml(amount(l.unitPrice))}${Number(l.discountAmount) ? ` - ${escapeHtml(amount(l.discountAmount))}` : ""}${l.taxRate != null ? ` (${Number(l.taxRate)}%)` : ""}</td><td class="r">${escapeHtml(amount(l.lineTotal))}</td></tr>`).join("")}</table>
      <table>${line("Subtotal", amount(sale.subTotal), true)}${gstOf(sale.gst, company?.taxRegime, sale.taxAmount).map(([label, value]) => line(label, amount(value))).join("")}${line("Total", amount(sale.grandTotal), true)}
      ${Number(sale.creditAmount) ? line(`Exchange credit ${sale.exchangeReturnNumber ?? ""}`, amount(sale.creditAmount ?? 0)) : ""}
      ${sale.cashAmount ? line("Cash", amount(sale.cashTendered)) : ""}${sale.cardAmount ? line(`Card${sale.cardReference ? ` ${sale.cardReference}` : ""}`, amount(sale.cardAmount)) : ""}${sale.changeGiven ? line("Change", amount(sale.changeGiven)) : ""}${Number(sale.accountAmount) ? line("On account", amount(sale.accountAmount ?? 0)) : ""}</table>
      ${sale.receiptQr && sale.receiptQr.startsWith("data:image/png;base64,") ? `<p style="margin-top:6px"><img src="${escapeHtml(sale.receiptQr)}" width="140" height="140" alt="QR"></p>` : ""}
      <p style="margin-top:8px">Thank you</p></body></html>`;
    const win = window.open("", "_blank", "width=340,height=600");
    if (!win) {
      ToasterService.error("Allow pop-ups to print the receipt.");
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  // The return slip: what came back, the credit note against the original tax invoice, the tax reversed and how it was paid back
  const printReturn = async (item: PosReturn) => {
    const company = await loadCompany().catch(() => null);
    const vat = company?.taxRegime === "VAT";
    const row = (label: string, value: string, strong = false) => `<tr${strong ? ' class="b"' : ""}><td>${escapeHtml(label)}</td><td class="r">${escapeHtml(value)}</td></tr>`;
    const amount = (value: number | null | undefined) => formatMoney(Number(value ?? 0), { currency: item.currencyCode });
    const sale = sales.find((s) => s.saleNumber === item.saleNumber);
    const tax = Number(item.taxAmount ?? 0);
    const paid = item.refundMethod === "EXCHANGE" ? `Exchange credit${item.exchangeSaleNumber ? ` (used on ${item.exchangeSaleNumber})` : ""}` : `Refund by ${item.refundMethod === "CASH" ? "cash" : "card"}`;
    const taxNumber = vat || company?.taxRegime === "TIN" ? company?.taxNumber : company?.gstin;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(item.returnNumber)}</title><style>
      body{font:12px monospace;width:72mm;margin:0 auto;padding:4mm}h1{font-size:14px;text-align:center;margin:0}p{margin:2px 0;text-align:center}
      table{width:100%;border-collapse:collapse;margin-top:6px}td{padding:1px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}.b td{font-weight:bold;border-top:1px dashed #000}
      @media print{@page{margin:0;size:80mm auto}}</style></head><body>
      <h1>${escapeHtml(company?.legalName || company?.companyName || "")}</h1>
      ${companyNameArabic(company) ? `<h1 dir="rtl" lang="ar">${escapeHtml(companyNameArabic(company))}</h1>` : ""}
      <p>${escapeHtml(company ? companyAddressLines(company).join(", ") : "")}</p>
      ${companyAddressArabic(company) ? `<p dir="rtl" lang="ar">${escapeHtml(companyAddressArabic(company))}</p>` : ""}
      ${taxNumber ? `<p>${vat ? "TRN" : company?.taxRegime === "TIN" ? "TIN" : "GSTIN"}: ${escapeHtml(taxNumber)}</p>` : ""}
      <p><b>${vat ? "CREDIT NOTE · إشعار دائن" : "RETURN SLIP"}</b></p>
      <p>${escapeHtml(item.creditNoteNumber ?? item.returnNumber)} · ${escapeHtml(formatDateTime(item.returnedAt))}</p>
      <p>${escapeHtml(item.returnNumber)}${item.returnedBy ? ` · ${escapeHtml(item.returnedBy)}` : ""}${item.approvedBy ? ` · approved ${escapeHtml(item.approvedBy)}` : ""}</p>
      <p>Original: ${escapeHtml(sale?.invoiceNumber ?? "")} ${escapeHtml(item.saleNumber)}</p>
      <table>${item.lines.map((l) => `<tr><td colspan="2">${printedName(l)}</td></tr>
        <tr><td>${Number(l.quantity)}${l.taxRate != null ? ` (${Number(l.taxRate)}%)` : ""}${l.batchNumber ? ` · ${escapeHtml(l.batchNumber)}` : ""}${l.serialNumbers ? ` · ${escapeHtml(l.serialNumbers)}` : ""}</td><td class="r">${escapeHtml(amount(l.amount))}</td></tr>`).join("")}</table>
      <table>${row("Net", amount(Number(item.refundAmount) - tax), true)}${gstOf(item.gst, company?.taxRegime, tax).map(([label, value]) => row(label, amount(value))).join("")}${row("Total", amount(item.refundAmount), true)}
      ${row(paid, amount(item.refundAmount))}</table>
      <p style="margin-top:6px">${escapeHtml(item.reason ?? "")}</p>
      <p style="margin-top:12px">Customer signature ____________</p></body></html>`;
    const win = window.open("", "_blank", "width=340,height=600");
    if (!win) {
      ToasterService.error("Allow pop-ups to print the receipt.");
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  const newTillForm = (): TillForm => ({
    id: null, code: "", name: "", warehouseId: "", walkInCustomerId: "", currencyCode: companyCurrency(), cashAccountId: "", cardAccountId: "", active: true, pricesIncludeTax: false,
    returnApprovalLimit: "", offlineSales: false,
  });
  const showingShift = !!till && shift?.tillId === till.id;
  const cashDifference = showingShift && closing?.counted && shift.expectedCash != null
    ? round(Number(closing.counted) - Number(shift.expectedCash)) : 0;
  const nameOf = (n: Named) => n.name ?? n.accountName ?? n.customerName ?? String(n.id);

  return (
    <>
      <PageMeta title={t("Point of Sale")} description="Sell at the counter" />
      <PageBreadcrumb pageTitle="Point of Sale" />
      <div className={`${PAGE_BODY} sales-pos space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-3`}>
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${INPUT} w-56`} aria-label={t("Till")} value={tillId ?? ""} onChange={(e) => setTillId(Number(e.target.value) || null)}>
              <option value="">{t("Choose a till")}</option>
              {(tills ?? []).filter((x) => x.active || x.id === tillId).map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
            </select>
            {canUpdate && till && offlineFrom == null && (
              <button type="button" className={ROW_ICON_BUTTON} title={t("Till settings")} aria-label={t("Till settings")}
                onClick={() => { setErrors({}); setTillForm({ id: till.id, code: till.code, name: till.name, warehouseId: String(till.warehouseId), walkInCustomerId: String(till.walkInCustomerId), currencyCode: till.currencyCode,
                  cashAccountId: till.cashAccountId ? String(till.cashAccountId) : "", cardAccountId: till.cardAccountId ? String(till.cardAccountId) : "", active: till.active,
                  pricesIncludeTax: !!till.pricesIncludeTax, returnApprovalLimit: till.returnApprovalLimit == null ? "" : String(till.returnApprovalLimit), offlineSales: !!till.offlineSales }); }}>
                <Settings className="h-4 w-4" />
              </button>
            )}
            {hasPermission(access, "SALES:ADMIN") && (tills?.length ?? 0) > 0 && offlineFrom == null && !settingUp && <button type="button" className={SECONDARY_BUTTON} onClick={() => setSettingUp(true)}>{tp("Card terminals")}</button>}
            {canCreate && offlineFrom == null && <button type="button" className={SECONDARY_BUTTON} onClick={() => { setErrors({}); setTillForm(newTillForm()); }}><Plus className="h-4 w-4" /> {t("New till")}</button>}
            {canApprove && offlineFrom == null && myPin === null && <button type="button" className={SECONDARY_BUTTON} onClick={() => { setErrors({}); setMyPin(""); }}>{t("My till PIN")}</button>}
            {canApprove && offlineFrom == null && <button type="button" className={SECONDARY_BUTTON} onClick={() => setBandOpen(true)}>{discountBandLabel()}</button>}
          </div>
          {showingShift && (
            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-600 dark:text-gray-300">
              {shift.openedAt && formatDate(shift.openedAt) !== formatDate(todayIso()) && (
                <span className="font-semibold text-amber-700 dark:text-amber-300">{tp("This shift has been open since {date}.", { date: formatDate(shift.openedAt) })}</span>
              )}
              <span>{t("Sales")}: <b>{shift.saleCount}</b> · <b>{money(shift.salesTotal)}</b></span>
              <span>{t("Cash")}: <b>{money(shift.cashSales)}</b></span>
              <span>{t("Card")}: <b>{money(shift.cardSales)}</b></span>
              {(Number(shift.cashRefunds) > 0 || Number(shift.cardRefunds) > 0) && <span>{t("Refunds")}: <b>{money(Number(shift.cashRefunds) + Number(shift.cardRefunds))}</b></span>}
              {Number(shift.returnsAwaitingApproval) > 0 && <span className="font-semibold text-amber-700 dark:text-amber-300">{t("Awaiting a supervisor")}: {shift.returnsAwaitingApproval}</span>}
              {canCreate && offlineFrom == null && !returning && <button type="button" className={SECONDARY_BUTTON} onClick={() => setReturning(blankReturn())}><Undo2 className="h-4 w-4" /> {t("Return")}</button>}
              {van && offlineFrom == null && <Link className={SECONDARY_BUTTON} to={`/van-sales?tab=collections&van=${van.id}`}>{t("Collect a payment")}</Link>}
              {van && offlineFrom == null && <Link className={SECONDARY_BUTTON} to={`/van-sales?tab=settle&van=${van.id}`} data-van-settle-link>{t("End of day")}</Link>}
              {canCreate && offlineFrom == null && !closing && <button type="button" className={SECONDARY_BUTTON} onClick={() => { setErrors({}); setClosing({ counted: "", notes: "" }); }}>{t("Close shift")}</button>}
            </div>
          )}
        </div>

        {offlineFrom != null && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200" role="status">
            {tp("No connection: selling from what this till kept {when}. Sales are kept on this device and sent when it's back.", { when: formatDateTime(offlineFrom) })} {tp("Returns, closing the shift and other customers need a connection.")}
          </div>
        )}
        {offlineFrom == null && packAt != null && <p className="px-1 text-xs text-slate-500">{tp("This till can sell without a connection (kept {when}).", { when: formatDateTime(packAt) })}</p>}
        <QueuedSales queued={queued} canDiscard={canApprove} onSend={() => void sendSales()} />
        {canApprove && <DiscountBand open={bandOpen} canChange={canApprove} onClose={() => { setBandOpen(false); void readBand().then(setBand); }} />}
        {settingUp && <CardTerminalSetup tills={tills ?? []} tillId={tillId} onClose={() => setSettingUp(false)} onSaved={() => void terminalsApi.list().then(setTerminals).catch(() => undefined)} />}

        {unposted && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <span>{t("The cash difference of {amount} isn't in the ledger yet", { amount: money(Number(unposted.cashDifference)) })}{unposted.differenceError ? `: ${unposted.differenceError}` : ""}</span>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void postDifference(unposted)}>{t("Post it now")}</button>
          </div>
        )}

        {tillForm && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{tillForm.id ? t("Till settings") : t("New till")}</h2>
            <div className="grid gap-3 md:grid-cols-3">
              <div><label className={LABEL} htmlFor="till-code">{t("Code")} <span aria-hidden="true" className="text-rose-600">*</span></label><input id="till-code" aria-required="true" {...fieldProps("code")} value={tillForm.code} maxLength={30} onChange={(e) => setTillForm({ ...tillForm, code: e.target.value })} />{fieldError("code")}</div>
              <div><label className={LABEL} htmlFor="till-name">{t("Name")} <span aria-hidden="true" className="text-rose-600">*</span></label><input id="till-name" aria-required="true" {...fieldProps("name")} value={tillForm.name} maxLength={150} onChange={(e) => setTillForm({ ...tillForm, name: e.target.value })} />{fieldError("name")}</div>
              <div><label className={LABEL} htmlFor="till-cur">{t("Currency")}</label><select id="till-cur" className={INPUT} value={tillForm.currencyCode} onChange={(e) => setTillForm({ ...tillForm, currencyCode: e.target.value })}>
                {!currencyList.some((c) => c.code === tillForm.currencyCode) && <option value={tillForm.currencyCode}>{tillForm.currencyCode}</option>}
                {currencyList.map((c) => <option key={c.code} value={c.code}>{c.code} · {c.name}</option>)}
              </select></div>
              <div>
                <label className={LABEL} htmlFor="till-wh">{t("Sells from warehouse")} <span aria-hidden="true" className="text-rose-600">*</span></label>
                <select id="till-wh" aria-required="true" {...fieldProps("warehouseId")} value={tillForm.warehouseId} onChange={(e) => setTillForm({ ...tillForm, warehouseId: e.target.value })}>
                  <option value="">—</option>
                  {warehouses.map((w) => <option key={w.id} value={w.id}>{nameOf(w)}</option>)}
                </select>{fieldError("warehouseId")}
              </div>
              <div>
                <label className={LABEL} htmlFor="till-cust">{tp("Default walk-in customer")} <span aria-hidden="true" className="text-rose-600">*</span></label>
                <select id="till-cust" aria-required="true" {...fieldProps("walkInCustomerId")} value={tillForm.walkInCustomerId} onChange={(e) => setTillForm({ ...tillForm, walkInCustomerId: e.target.value })}>
                  <option value="">—</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{nameOf(c)}</option>)}
                </select>{fieldError("walkInCustomerId")}
              </div>
              <div />
              <div>
                <label className={LABEL} htmlFor="till-cash">{t("Cash goes to")}</label>
                <select id="till-cash" className={INPUT} value={tillForm.cashAccountId} onChange={(e) => setTillForm({ ...tillForm, cashAccountId: e.target.value })}>
                  <option value="">{t("Company default")}</option>
                  {banks.map((b) => <option key={b.id} value={b.id}>{nameOf(b)}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL} htmlFor="till-card">{t("Card goes to")}</label>
                <select id="till-card" className={INPUT} value={tillForm.cardAccountId} onChange={(e) => setTillForm({ ...tillForm, cardAccountId: e.target.value })}>
                  <option value="">{t("Company default")}</option>
                  {banks.map((b) => <option key={b.id} value={b.id}>{nameOf(b)}</option>)}
                </select>
              </div>
              <label className="inline-flex items-center gap-2 self-end pb-2 text-sm text-slate-700 dark:text-gray-200">
                <input type="checkbox" checked={tillForm.active} onChange={(e) => setTillForm({ ...tillForm, active: e.target.checked })} /> {t("Active")}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200 md:col-span-3">
                <input type="checkbox" checked={tillForm.pricesIncludeTax} onChange={(e) => setTillForm({ ...tillForm, pricesIncludeTax: e.target.checked })} />
                {t("Prices at this till include tax (shelf prices); the invoice shows them net plus tax")}
              </label>
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-gray-200 md:col-span-3">
                <input type="checkbox" checked={tillForm.offlineSales} onChange={(e) => setTillForm({ ...tillForm, offlineSales: e.target.checked })} />
                {tp("Sales may be made without a connection and sent later")}
              </label>
              <div>
                <label className={LABEL} htmlFor="till-limit">{t("Returns a cashier may make alone, up to")} ({tillForm.currencyCode})</label>
                <input id="till-limit" type="number" min="0" step="any" {...fieldProps("returnApprovalLimit")} value={tillForm.returnApprovalLimit} placeholder={t("Empty: every return needs a supervisor")}
                  onChange={(e) => setTillForm({ ...tillForm, returnApprovalLimit: e.target.value })} />{fieldError("returnApprovalLimit")}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setTillForm(null)}>{t("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveTill}>{t("Save")}</button>
            </div>
          </div>
        )}

        {closing && showingShift && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{t("Close shift")}</h2>
            <div className="grid gap-2 text-sm text-slate-700 sm:grid-cols-4 dark:text-gray-200">
              <div><span className={LABEL}>{t("Float at the start")}</span>{money(shift.openingCash)}</div>
              <div><span className={LABEL}>{t("Cash sales")}</span>{money(shift.cashSales)}</div>
              <div><span className={LABEL}>{t("Cash refunds")}</span>{money(shift.cashRefunds)}</div>
              <div><span className={LABEL}>{t("Cash expected in the till")}</span><b>{money(shift.expectedCash)}</b></div>
              <div><span className={LABEL}>{t("Card sales")}</span>{money(shift.cardSales)}</div>
              <div><span className={LABEL}>{t("Card refunds")}</span>{money(shift.cardRefunds)}</div>
              {Number(shift.exchangeCredits) > 0 && <div><span className={LABEL}>{t("Exchange credit given")}</span>{money(shift.exchangeCredits)}</div>}
              {Number(shift.creditSales) > 0 && <div><span className={LABEL}>{t("Paid by exchange credit")}</span>{money(shift.creditSales)}</div>}
              {Number(shift.cashCollected) > 0 && <div><span className={LABEL}>{t("Cash collected on the road")}</span>{money(shift.cashCollected)}</div>}
              {Number(shift.accountSales) > 0 && <div><span className={LABEL}>{t("Sold on account")}</span>{money(shift.accountSales)}</div>}
              <div><span className={LABEL}>{t("Tax collected")}</span>{money(shift.taxTotal)}</div>
              <div><span className={LABEL}>{t("Opened")}</span>{formatDateTime(shift.openedAt)} · {shift.openedBy}</div>
              {sales.some((s) => s.cardTerminalName) && (
                <div className="sm:col-span-4"><span className={LABEL}>{tp("Card by terminal")}</span>
                  {Object.entries(sales.filter((s) => Number(s.cardAmount) > 0).reduce<Record<string, number>>((sum, s) => {
                    const name = s.cardTerminalName ?? tp("Without a terminal");
                    return { ...sum, [name]: (sum[name] ?? 0) + Number(s.cardAmount) };
                  }, {})).map(([name, value]) => `${name}: ${money(round(value))}`).join(" · ")}
                </div>
              )}
            </div>
            {(Number(shift.returnsAwaitingApproval) > 0 || shift.returnsPending > 0) && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                {t("Finish this shift's returns first: approve or reject those awaiting a supervisor, and retry the unfinished ones.")}
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              <div><label className={LABEL} htmlFor="close-count">{t("Cash counted")} <span aria-hidden="true" className="text-rose-600">*</span></label><input id="close-count" type="number" min="0" step="any" aria-required="true" {...fieldProps("countedCash")} value={closing.counted} onChange={(e) => setClosing({ ...closing, counted: e.target.value })} />{fieldError("countedCash")}</div>
              <div className="md:col-span-2"><label className={LABEL} htmlFor="close-notes">{t("Notes")}</label><input id="close-notes" className={INPUT} value={closing.notes} maxLength={500} onChange={(e) => setClosing({ ...closing, notes: e.target.value })} /></div>
            </div>
            {cashDifference !== 0 && (
              <p role="status" className="text-sm font-medium text-amber-700 dark:text-amber-300">
                {tp(cashDifference > 0 ? "Cash is over by {amount}." : "Cash is short by {amount}.", { amount: money(Math.abs(cashDifference)) })}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setClosing(null)}>{t("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={closeShift}>{t("Close shift")}</button>
            </div>
          </div>
        )}

        {pinAsk && showingShift && (
          <form autoComplete="off" className={`${CARD} space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); void submitPin(); }}>
            <h2 className={CARD_TITLE}>{t("Supervisor's approval")}: {pinAsk.item
              ? <>{pinAsk.item.returnNumber} · {money(pinAsk.item.refundAmount)} · {t(methodLabel(pinAsk.payOut ?? pinAsk.item.refundMethod))}</>
              : <>{t("prices and discounts")} · {money(totals.total)}</>}</h2>
            {/* Live from the sale, so the supervisor sees what their PIN allows */}
            {!pinAsk.item && (
              <ul className="space-y-1 text-sm text-slate-700 dark:text-gray-200">
                {lowered.map((l) => (
                  <li key={l.key}>{l.product.productName}: {Number(l.quantity)} × {money(Number(l.unitPrice))}
                    {l.listPrice !== "" && Number(l.unitPrice) < Number(l.listPrice) ? ` (${t("price")} ${money(Number(l.listPrice))})` : ""}
                    {Number(l.discount) > 0 ? ` · ${t("Discount")} ${money(Number(l.discount))}` : ""}</li>
                ))}
              </ul>
            )}
            <div className="grid gap-3 md:grid-cols-3">
              <div><label className={LABEL} htmlFor="pin-who">{t("Supervisor")}</label>
                <select id="pin-who" className={INPUT} value={pinAsk.supervisorId} onChange={(e) => setPinAsk({ ...pinAsk, supervisorId: e.target.value })}>
                  <option value="">—</option>
                  {supervisors.map((s) => <option key={s.userId} value={s.userId}>{s.username ?? s.userId}</option>)}
                </select>
              </div>
              <div><label className={LABEL} htmlFor="pin-code">{t("PIN")}</label>
                <input id="pin-code" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus {...fieldProps("pin")} value={pinAsk.pin} onChange={(e) => setPinAsk({ ...pinAsk, pin: e.target.value.replace(/\D/g, "") })} />{fieldError("pin")}</div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setPinAsk(null)}>{t("Close")}</button>
              <button type="submit" className={PRIMARY_BUTTON} disabled={busy}>{t("Approve")}</button>
            </div>
          </form>
        )}

        {myPin !== null && (
          <form autoComplete="off" className={`${CARD} space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); void saveMyPin(false); }}>
            <h2 className={CARD_TITLE}>{t("My till PIN")}</h2>
            <p className="text-sm text-slate-600 dark:text-gray-300">{t("6 to 8 digits. With it you approve returns, lower prices and discounts at a cashier's till; keep it to yourself.")}</p>
            <div className="max-w-xs"><label className={LABEL} htmlFor="my-pin">{t("PIN")}</label>
              <input id="my-pin" type="password" inputMode="numeric" autoComplete="new-password" maxLength={8} autoFocus {...fieldProps("myPin")} value={myPin} onChange={(e) => setMyPin(e.target.value.replace(/\D/g, ""))} />{fieldError("myPin")}</div>
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setMyPin(null)}>{t("Close")}</button>
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void saveMyPin(true)}>{t("Remove my PIN")}</button>
              <button type="submit" className={PRIMARY_BUTTON} disabled={busy || myPin.length < 6}>{t("Save")}</button>
            </div>
          </form>
        )}

        {returning && showingShift && (
          <div className={`${CARD} space-y-3 p-4`}>
            <h2 className={CARD_TITLE}>{t("Return goods")}</h2>
            <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); void findSale(returning.number); }}>
              <div className="min-w-64"><label className={LABEL} htmlFor="ret-number">{t("Receipt or invoice number")}</label><input id="ret-number" autoFocus className={INPUT} value={returning.number} onChange={(e) => setReturning({ ...returning, number: e.target.value })} /></div>
              <button type="submit" className={SECONDARY_BUTTON}>{t("Find")}</button>
            </form>
            {returning.sale && (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{returning.sale.saleNumber}{returning.sale.invoiceNumber ? ` · ${returning.sale.invoiceNumber}` : ""} · {formatDateTime(returning.sale.soldAt)} · {returning.sale.customerName}</p>
                <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-gray-800">
                  <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                    <thead className="bg-slate-50 dark:bg-[#222222]">
                      <tr><th className={TH}>{t("Item")}</th><th className={`${TH} text-end`}>{t("Sold")}</th><th className={`${TH} text-end`}>{t("Can come back")}</th><th className={`${TH} text-end`}>{t("Paid")}</th><th className={TH}>{t("Coming back")}</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                      {returning.sale.lines.map((l) => (
                        <tr key={l.saleLineId}>
                          <td className={TD}>{l.productCode} · {l.productName}</td>
                          <td className={`${TD} text-end`}>{Number(l.quantity)}{l.unitCode ? ` ${l.unitCode}` : ""}</td>
                          <td className={`${TD} text-end`}>{l.returnable}</td>
                          <td className={`${TD} text-end`}>{money(l.lineTotal)}</td>
                          <td className={TD}>
                            <input type="number" min="0" max={l.returnable} step="1" disabled={l.returnable <= 0} className={`${CELL} w-20 pos-quantity`} aria-label={t("Coming back")} value={returning.quantities[l.saleLineId] ?? ""}
                              onChange={(e) => {
                                const quantity = Math.min(l.returnable, Math.max(0, Math.floor(Number(e.target.value) || 0)));
                                const serials = (l.serialNumbers?.length ?? 0) > 0 && quantity === l.returnable ? l.serialNumbers ?? [] : returning.serials[l.saleLineId] ?? [];
                                setReturning({ ...returning, quantities: { ...returning.quantities, [l.saleLineId]: e.target.value === "" ? "" : String(quantity) },
                                  serials: { ...returning.serials, [l.saleLineId]: serials.slice(0, quantity * serialsPerUnit(l)) } });
                              }} />
                            {l.batchNumber && <div className="mt-1 text-xs text-slate-500">{t("Batch")}: {l.batchNumber}</div>}
                            {(l.serialNumbers?.length ?? 0) > 0 && (Number(returning.quantities[l.saleLineId]) || 0) > 0 && (
                              <fieldset className="mt-1 flex flex-wrap gap-2 text-xs text-slate-600 dark:text-gray-300">
                                <legend className="sr-only">{t("Serial numbers coming back")}</legend>
                                {(l.serialNumbers ?? []).map((serial) => {
                                  const chosen = returning.serials[l.saleLineId] ?? [];
                                  return (
                                    <label key={serial} className="inline-flex items-center gap-1">
                                      <input type="checkbox" checked={chosen.includes(serial)}
                                        onChange={(e) => setReturning({ ...returning, serials: { ...returning.serials,
                                          [l.saleLineId]: e.target.checked ? [...chosen, serial] : chosen.filter((s) => s !== serial) } })} /> {serial}
                                    </label>
                                  );
                                })}
                              </fieldset>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="grid gap-3 md:grid-cols-3">
                  <div>
                    <label className={LABEL} htmlFor="ret-reason">{t("Reason")} <span aria-hidden="true" className="text-rose-600">*</span></label>
                    <input id="ret-reason" aria-required="true" {...fieldProps("reason")} value={returning.reason} maxLength={200} onChange={(e) => setReturning({ ...returning, reason: e.target.value })} />
                    {fieldError("reason")}
                  </div>
                  <div>
                    <label className={LABEL} htmlFor="ret-method">{t("Refund by")}</label>
                    <select id="ret-method" aria-describedby="ret-method-help" className={INPUT} value={returning.method} onChange={(e) => setReturning({ ...returning, method: e.target.value as RefundMethod })}>
                      <option value="CASH">{t("Cash")}{returning.sale.cashRefundable != null ? ` (${t("up to")} ${money(returning.sale.cashRefundable)})` : ""}</option>
                      <option value="CARD">{t("Card")}{returning.sale.cardRefundable != null ? ` (${t("up to")} ${money(returning.sale.cardRefundable)})` : ""}</option>
                      <option value="EXCHANGE">{t("Exchange (credit for new items)")}</option>
                    </select>
                    <p id="ret-method-help" className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                      {tp("The quantities you enter determine the amount. Select {action} to submit the return.", { action: t(needsApproval(returnValue(returning)) ? "Send for approval" : "Make the return") })}
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 self-end pb-2 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" checked={returning.restock} onChange={(e) => setReturning({ ...returning, restock: e.target.checked })} /> {t("Goods can be sold again (back into stock)")}
                  </label>
                </div>
              </>
            )}
            <div className="flex flex-wrap items-center justify-end gap-3">
              {returning.sale && needsApproval(returnValue(returning)) && returnValue(returning) > 0 && (
                <span className="text-sm text-amber-700 dark:text-amber-300">
                  {limit == null ? t("Every return at this till needs a supervisor's approval.") : t("Over {amount}: a supervisor approves it before anything is paid back.", { amount: money(limit) })}
                </span>
              )}
              {returning.sale && <span className="text-sm font-semibold text-slate-700 dark:text-gray-200">{t(returning.method === "EXCHANGE" ? "Exchange credit" : "Refund")}: {money(returnValue(returning))}</span>}
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setReturning(null)}>{t("Close")}</button>
              {returning.sale && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={submitReturn}>{t(needsApproval(returnValue(returning)) ? "Send for approval" : "Make the return")}</button>}
            </div>
          </div>
        )}

        {tills !== null && tills.length === 0 && !tillForm && (
          <div className={`${CARD} p-8 text-center text-sm text-slate-500`}>{t("Set up a till first: its warehouse and its customer for walk-in sales.")}</div>
        )}

        {till && shiftLoaded && !shift && (
          <div className={`${CARD} mx-auto max-w-md space-y-3 p-6`}>
            <h2 className={CARD_TITLE}>{t("Open a shift on {till}", { till: till.name })}</h2>
            <div><label className={LABEL} htmlFor="open-cash">{t("Cash in the till at the start")} ({currency}) <span aria-hidden="true" className="text-rose-600">*</span></label><input id="open-cash" type="number" min="0" step="any" {...fieldProps("openingCash")} placeholder={tp("Enter the starting cash (0 if none)")} value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />{fieldError("openingCash")}</div>
            {canCreate && <button type="button" className={`${PRIMARY_BUTTON} w-full justify-center`} disabled={busy} onClick={openShift}>{t("Open shift")}</button>}
          </div>
        )}

        {showingShift && (
          <div className="sales-checkout grid grid-cols-1 gap-3">
            <div className={`${CARD} space-y-3 p-4`}>
              <div className="relative">
                <input ref={searchRef} autoFocus className={INPUT} placeholder={t("Scan a barcode, or search by code or name")} aria-label={t("Find a product")}
                  value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={onSearchKey} />
                {matches.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-gray-700 dark:bg-[#222222]">
                    {matches.map((p) => (
                      <li key={p.id}>
                        <button type="button" className="flex w-full justify-between gap-2 px-3 py-2 text-start text-sm text-slate-700 hover:bg-cyan-50 dark:text-gray-200 dark:hover:bg-gray-800" onClick={() => void addProduct(p)}>
                          <span>{p.productCode} · {p.productName}</span>
                          {p.sellingPrice != null && <span className="shrink-0 text-end text-slate-500">{money(p.sellingPrice)}<small className="block">{tp("Excl. tax")}</small></span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              {offlineFrom == null && <BasketHints productIds={cart.map((l) => l.product.id)} warehouseId={till?.warehouseId} products={products} onAdd={(p) => void addProduct(p)} />}
              <div className="pos-basket overflow-x-auto">
                <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                  <thead className="bg-slate-50 dark:bg-[#222222]">
                    <tr>
                      <th className={TH}>{t("Item")}</th>
                      <th className={TH}>{t("Qty")}</th>
                      <th className={TH}>{tp(inclusive ? "Price incl. tax" : "Price excl. tax")}</th>
                      <th className={TH}>{t("Discount")}</th>
                      <th className={`${TH} text-end`}>{t("Tax")}</th>
                      <th className={`${TH} pos-line-total`}>{t("Total")}</th>
                      <th className={TH}>{t("Remove")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                    {cart.length === 0 && <tr><td colSpan={7} className="px-3 py-10 text-center text-sm text-slate-400">{t("Scan or search for the first item.")}</td></tr>}
                    {cart.map((l) => {
                      const a = lineAmounts(l);
                      // I1: nothing to choose while the only batch covers all of the product on the sale
                      const only = l.onlyBatch;
                      const enough = !!only && cart.reduce((sum, x) => sum + (x.product.id === l.product.id ? (Number(x.quantity) || 0) * sizeOf(x) : 0), 0) <= only.available;
                      return (
                        <tr key={l.key}>
                          <td className={TD}>
                            <div className="font-medium">{l.product.productName}</div>
                            <div className="text-xs text-slate-500">{l.product.productCode}{l.product.stockItem === false ? ` · ${t("Service")}` : ""}</div>
                            {(l.product.units?.length ?? 0) > 0 && (
                              <select className={`${INPUT} mt-1`} aria-label={tu("Unit")} value={l.unitCode ?? ""} onChange={(e) => void changeUnit(l, e.target.value || null)}>
                                <option value="">{l.product.uom ?? tu("Base unit")}</option>
                                {(l.product.units ?? []).map((u) => <option key={u.unitCode} value={u.unitCode}>{u.unitCode} ({tu("{count} each", { count: Number(u.factor) })})</option>)}
                              </select>
                            )}
                            {(l.product.batchTracking || l.product.expiryTracking) && (only && enough ? (
                              <div className="mt-1 text-xs text-slate-500">
                                {tb("Batch {number}: the only one here", { number: only.number })}{" "}
                                <button type="button" className="font-medium text-cyan-700 hover:underline dark:text-cyan-400" onClick={() => setLine(l.key, { onlyBatch: undefined })}>{tb("Change")}</button>
                              </div>
                            ) : (
                              <>
                                <input className={`${INPUT} mt-1`} placeholder={t("Batch number")} aria-label={t("Batch number")} value={l.batchNumber} onChange={(e) => setLine(l.key, { batchNumber: e.target.value })} />
                                {only && l.batchNumber.trim() === only.number && <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{tb("Batch {number} has only {count} here.", { number: only.number, count: only.available })}</p>}
                              </>
                            ))}
                            {l.product.serialTracking && (
                              <input className={`${INPUT} mt-1`} placeholder={t("Serial numbers, separated by spaces")} aria-label={t("Serial numbers")} value={l.serials} onChange={(e) => setLine(l.key, { serials: e.target.value })} />
                            )}
                          </td>
                          <td className={TD}>
                            <div className="flex items-center gap-1">
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Less")} onClick={() => setLine(l.key, { quantity: String(Math.max(1, Number(l.quantity) - 1)) })}><Minus className="h-3.5 w-3.5" /></button>
                              <input type="number" min="0" step="any" className={`${CELL} w-20 pos-quantity`} aria-label={t("Quantity")} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
                              <button type="button" className={ROW_ICON_BUTTON} aria-label={t("More")} onClick={() => setLine(l.key, { quantity: String(Number(l.quantity) + 1) })}><Plus className="h-3.5 w-3.5" /></button>
                            </div>
                          </td>
                          {/* Below the listed price, or a discount, needs a supervisor (Sales approve), their PIN or the discount band; the server checks too */}
                          <td className={TD}><input type="number" min="0" step="any" className={`${CELL} w-28`} aria-label={t("Price")}
                            title={!canApprove && l.listPrice !== "" ? (band != null ? bandHint(band) : t("Below the price needs a supervisor's PIN")) : undefined}
                            disabled={offlineFrom != null && !canApprove} value={l.unitPrice} onChange={(e) => setLine(l.key, { unitPrice: e.target.value })} /></td>
                          <td className={TD}><input type="number" min="0" step="any" className={`${CELL} w-24`} aria-label={t("Discount")}
                            title={!canApprove ? (band != null ? bandHint(band) : t("A discount needs a supervisor's PIN")) : undefined}
                            disabled={offlineFrom != null && !canApprove} value={l.discount} onChange={(e) => setLine(l.key, { discount: e.target.value })} /></td>
                          <td className={`${TD} whitespace-nowrap text-end`}>{money(a.tax)}<div className="text-xs text-slate-500">{a.rate}%</div></td>
                          <td className={`${TD} pos-line-total whitespace-nowrap font-medium`}>{money(a.total)}</td>
                          <td className={TD}><button type="button" className={`${ROW_ICON_BUTTON_DANGER} sales-delete-action`} title={t("Remove")} aria-label={t("Remove")} onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}><Trash2 className="h-4 w-4" /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className={`${CARD} space-y-3 p-4`}>
              <div>
                <label className={LABEL} htmlFor="pos-customer">{tp("Customer for this sale")}</label>
                <select id="pos-customer" className={INPUT} value={customerId} disabled={!!exchange || offlineFrom != null} title={exchange ? t("An exchange is for the customer of the original sale") : undefined}
                  onChange={(e) => setCustomerId(e.target.value)}>
                  <option value="">{t("Walk-in")}</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{nameOf(c)}</option>)}
                </select>
              </div>
              {offlineFrom == null && !exchange && <UsualOrder customerId={Number(customerId) || null} warehouseId={till?.warehouseId} onSale={cart.map((l) => l.product.id)} products={products} onAdd={addProduct} />}
              <dl className="space-y-1 border-y border-slate-100 py-3 text-sm text-slate-700 dark:border-gray-800 dark:text-gray-200">
                <div className="flex justify-between"><dt>{t("Subtotal")}</dt><dd>{money(totals.subTotal)}</dd></div>
                <div className="flex justify-between"><dt>{t("Tax")}</dt><dd>{money(totals.tax)}</dd></div>
                <div className="sales-total flex flex-wrap justify-between gap-2 text-xl font-bold tabular-nums"><dt>{t("Total")}</dt><dd>{money(totals.total)}</dd></div>
                {exchange && (
                  <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-300">
                    <dt>{t("Exchange credit")} {exchange.returnNumber}
                      <button type="button" className="ms-2 text-xs underline" onClick={() => setExchange(null)}>{t("Remove")}</button>
                    </dt>
                    <dd>−{money(credit)}</dd>
                  </div>
                )}
              </dl>
              {creditTooBig && <p className="text-sm text-rose-600">{t("The new items are worth less than the exchange credit of {amount}.", { amount: money(credit) })}</p>}
              {terminalsHere.length > 1 && (
                <div><label className={LABEL} htmlFor="pos-terminal">{tp("Card terminal")}</label>
                  <select id="pos-terminal" className={INPUT} value={terminal?.id ?? ""} disabled={onTerminal} onChange={(e) => setTerminalId(Number(e.target.value) || null)}>
                    <option value="">{tp("Choose the terminal")}</option>
                    {terminalsHere.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select></div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div><label className={LABEL} htmlFor="pos-card">{t("Card")}</label><input id="pos-card" type="number" min="0" step="any" {...fieldProps("cardAmount")} disabled={onTerminal} value={card} onChange={(e) => setCard(e.target.value)} />{fieldError("cardAmount")}</div>
                <div>
                  <label className={LABEL} htmlFor="pos-auth">{tp("Approval code")} {showApprovalRequired && <span aria-hidden="true" className="text-rose-600">*</span>}</label>
                  <input id="pos-auth" aria-required={showApprovalRequired} className={INPUT} disabled={onTerminal} value={cardReference} maxLength={100} onChange={(e) => setCardReference(e.target.value)} />
                </div>
              </div>
              {shift && terminal?.connected && offlineFrom == null && (cardAmount > 0 || onTerminal) && (
                <ConnectedPayment terminal={terminal} shiftId={shift.id} amount={cardAmount} currency={currency} payment={cardPayment} disabled={busy || cardAmount > round(totals.total - credit)} onPayment={takePayment} />
              )}
              {openPayments.some((x) => x.id !== cardPayment?.id) && (
                <div className="space-y-2 rounded-lg border border-amber-200 p-3 text-sm dark:border-amber-900">
                  <p className="font-semibold text-amber-800 dark:text-amber-200">{tp("Card payments without a sale")}</p>
                  {openPayments.filter((x) => x.id !== cardPayment?.id).map((x) => (
                    <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 text-slate-700 dark:text-gray-200">
                      <span>{x.terminalName} · {money(x.amount)}{x.approvalCode ? ` · ${x.approvalCode}` : ""}</span>
                      <span className="flex gap-1">
                        {!onTerminal && <button type="button" className={SECONDARY_BUTTON} onClick={() => takePayment(x)}>{tp(x.status === "APPROVED" ? "Use for this sale" : "Ask again")}</button>}
                        {x.status === "APPROVED" && canApprove && (
                          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void terminalsApi.act(x.id, "refunded").then(() => setOpenPayments((all) => all.filter((o) => o.id !== x.id)))
                            .catch((err) => ToasterService.error(tp("The terminal couldn't be used"), apiError(err, "Please try again.")))}>{tp("Given back on the terminal")}</button>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {accountAllowed && (
                <div>
                  <label className={LABEL} htmlFor="pos-account">{t("On account")}</label>
                  <input id="pos-account" type="number" min="0" step="any" className={INPUT} value={account} onChange={(e) => setAccount(e.target.value)} />
                  <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{t("Left owing on the customer's account, within their credit limit.")}</p>
                </div>
              )}
              <div>
                <label className={LABEL} htmlFor="pos-cash">{t("Cash received")}</label>
                <input id="pos-cash" type="number" min="0" step="any" {...fieldProps("cashTendered")} value={cash} onChange={(e) => setCash(e.target.value)} />{fieldError("cashTendered")}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={QUICK_PAYMENT} disabled={cart.length === 0} onClick={() => setCash(String(cashDue))}>{t("Exact cash")}</button>
                <button type="button" className={QUICK_PAYMENT} disabled={cart.length === 0 || onTerminal} onClick={() => { setCard(String(round(Math.max(0, totals.total - credit)))); setCash(""); setAccount(""); }}>{t("All on card")}</button>
                {accountAllowed && <button type="button" className={QUICK_PAYMENT} disabled={cart.length === 0} onClick={() => { setAccount(String(round(Math.max(0, totals.total - cardAmount)))); setCash(""); }}>{t("All on account")}</button>}
              </div>
              <div className="flex justify-between text-sm font-semibold">
                <span className="text-slate-600 dark:text-gray-300">{t(short > 0 ? "Still to pay" : "Change")}</span>
                <span className={short > 0 ? "text-rose-600" : "text-emerald-700"}>{money(short > 0 ? short : change)}</span>
              </div>
              {canCreate && (
                <button type="button" className={`${PRIMARY_BUTTON} w-full justify-center`} disabled={busy || cart.length === 0 || short > 0 || creditTooBig} onClick={() => void complete()}>
                  {t(busy ? "Working..." : "Complete sale")}
                </button>
              )}
              {cart.length > 0 && <button type="button" className={`${SECONDARY_BUTTON} w-full justify-center`} disabled={busy} onClick={resetSale}>{t("Clear the sale")}</button>}
              {lastSale && (
                <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <div className="font-semibold">{lastSale.saleNumber}{lastSale.invoiceNumber ? ` · ${lastSale.invoiceNumber}` : ""}</div>
                  <div>{t("Change")}: {money(lastSale.changeGiven)}</div>
                  <button type="button" className={`${SECONDARY_BUTTON} mt-2`} onClick={() => void printReceipt(lastSale)}><Printer className="h-4 w-4" /> {t("Print receipt")}</button>
                </div>
              )}
              {lastReturn && (
                <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-800 dark:bg-gray-800 dark:text-gray-200">
                  <div className="font-semibold">{lastReturn.returnNumber}{lastReturn.creditNoteNumber ? ` · ${lastReturn.creditNoteNumber}` : ""}</div>
                  <div>{t(methodLabel(lastReturn.refundMethod))}: {money(lastReturn.refundAmount)}</div>
                  <button type="button" className={`${SECONDARY_BUTTON} mt-2`} onClick={() => void printReturn(lastReturn)}><Printer className="h-4 w-4" /> {t("Print return slip")}</button>
                </div>
              )}
            </div>

            <SalesToCheck version={offlineFrom != null ? "offline" : sales} canRetry={canCreate && offlineFrom == null} canApprove={canApprove && offlineFrom == null} onDone={() => void loadShift()} />

            {sales.length > 0 && offlineFrom == null && (
              <div className={`${CARD} overflow-hidden col-span-full`}>
                <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{t("This shift's sales")}</h3>
                <div className="overflow-x-auto">
                  <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                    <thead className="bg-slate-50 dark:bg-[#222222]">
                      <tr>
                        <th className={TH}>{t("Sale")}</th>
                        <th className={TH}>{t("Time")}</th>
                        <th className={TH}>{t("Customer")}</th>
                        <th className={TH}>{t("Invoice")}</th>
                        <th className={`${TH} text-end`}>{t("Cash")}</th>
                        <th className={`${TH} text-end`}>{t("Card")}</th>
                        <th className={`${TH} text-end`}>{t("Total")}</th>
                        <th className={TH} aria-label={t("Actions")} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                      {sales.map((s) => (
                        <tr key={s.id}>
                          <td className={`${TD} font-medium`}>{s.saleNumber}{s.offlineNumber && <div className="text-xs text-slate-500">{tp("Sold offline")} · {s.offlineNumber}</div>}</td>
                          <td className={`${TD} whitespace-nowrap`}>{formatDateTime(s.soldAt)}</td>
                          <td className={TD}>{s.customerName}</td>
                          <td className={TD}>{s.invoiceNumber ?? <span className="text-xs font-semibold text-rose-600" title={s.invoiceError ? posMessage(s.invoiceError) : ""}>{s.status === "STOCK_PENDING" ? tp("Stock pending") : t("Invoice pending")}</span>}</td>
                          <td className={`${TD} text-end`}>{money(s.cashAmount)}</td>
                          <td className={`${TD} text-end`}>{money(s.cardAmount)}</td>
                          <td className={`${TD} text-end font-medium`}>{money(s.grandTotal)}</td>
                          <td className={`${TD} whitespace-nowrap text-end`}>
                            {s.status !== "COMPLETED" && canCreate && <button type="button" className={ROW_ICON_BUTTON} title={t("Retry the invoice")} aria-label={t("Retry the invoice")} onClick={() => void retry(s)}><RotateCw className="h-4 w-4" /></button>}
                            <button type="button" className={ROW_ICON_BUTTON} title={t("Print receipt")} aria-label={t("Print receipt")} onClick={() => void printReceipt(s)}><Printer className="h-4 w-4" /></button>
                            {s.status === "COMPLETED" && canCreate && <button type="button" className={ROW_ICON_BUTTON} title={t("Return")} aria-label={t("Return")} onClick={() => void findSale(s.saleNumber)}><Undo2 className="h-4 w-4" /></button>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {openCredits.some((c) => !returns.some((r) => r.id === c.id)) && (
              <div className={`${CARD} overflow-hidden col-span-full`}>
                <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{t("Unused exchange credits from other shifts")}</h3>
                <div className="overflow-x-auto">
                  <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                    <thead className="bg-slate-50 dark:bg-[#222222]">
                      <tr><th className={TH}>{t("Return")}</th><th className={TH}>{t("Sale")}</th><th className={TH}>{t("Time")}</th><th className={TH}>{t("Credit note")}</th><th className={`${TH} text-end`}>{t("Exchange credit")}</th><th className={TH} aria-label={t("Actions")} /></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                      {openCredits.filter((c) => !returns.some((r) => r.id === c.id)).map((c) => (
                        <tr key={c.id}>
                          <td className={`${TD} font-medium`}>{c.returnNumber}</td>
                          <td className={TD}>{c.saleNumber}</td>
                          <td className={`${TD} whitespace-nowrap`}>{formatDateTime(c.returnedAt)}</td>
                          <td className={TD}>{c.creditNoteNumber ?? "—"}</td>
                          <td className={`${TD} text-end font-medium`}>{money(c.refundAmount)}</td>
                          <td className={`${TD} whitespace-nowrap text-end`}>{canCreate && creditActions(c)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {returns.length > 0 && (
              <div className={`${CARD} overflow-hidden col-span-full`}>
                <h3 className={`${CARD_TITLE} border-b border-slate-100 px-4 py-3 dark:border-gray-800`}>{t("This shift's returns")}</h3>
                <div className="overflow-x-auto">
                  <table className="sales-action-table min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                    <thead className="bg-slate-50 dark:bg-[#222222]">
                      <tr><th className={TH}>{t("Return")}</th><th className={TH}>{t("Sale")}</th><th className={TH}>{t("Reason")}</th><th className={TH}>{t("Status")}</th><th className={TH}>{t("Credit note")}</th><th className={TH}>{t("Refund by")}</th><th className={`${TH} text-end`}>{t("Refund")}</th><th className={TH} aria-label={t("Actions")} /></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                      {returns.map((r) => {
                        const openCredit = r.refundMethod === "EXCHANGE" && r.status === "COMPLETED" && !r.exchangeSaleId;
                        const printSlip = r.status === "COMPLETED" && (
                          <button type="button" className={ROW_ICON_BUTTON} title={t("Print return slip")} aria-label={t("Print return slip")} onClick={() => void printReturn(r)}><Printer className="h-4 w-4" /></button>
                        );
                        return (
                          <tr key={r.id}>
                            <td className={`${TD} font-medium`}>{r.returnNumber}<div className="text-xs text-slate-500">{r.returnedBy}</div></td>
                            <td className={TD}>{r.saleNumber}</td>
                            <td className={TD}>{r.reason}{!r.restock && <span className="ms-2 text-xs text-amber-600">{t("Not restocked")}</span>}</td>
                            <td className={TD}>
                              <span className={r.status === "COMPLETED" ? "text-emerald-700" : r.status === "REJECTED" ? "text-slate-500" : "text-amber-700"}>
                                {t(r.status === "AWAITING_APPROVAL" ? "Awaiting a supervisor" : r.status === "REJECTED" ? "Rejected" : r.status === "PENDING" ? "Not finished" : "Done")}
                              </span>
                              {r.approvedBy && <div className="text-xs text-slate-500">{t(r.status === "REJECTED" ? "Rejected by" : "Approved by")} {r.approvedBy}{r.rejectedReason ? `: ${r.rejectedReason}` : ""}</div>}
                              {r.exchangeSaleNumber && <div className="text-xs text-slate-500">{t("Used on")} {r.exchangeSaleNumber}</div>}
                            </td>
                            <td className={TD}>{r.creditNoteNumber ?? "—"}</td>
                            <td className={TD}>{t(methodLabel(r.refundMethod))}</td>
                            <td className={`${TD} text-end font-medium`}>{money(r.refundAmount)}</td>
                            <td className={`${TD} whitespace-nowrap text-end`}>
                              {r.status === "PENDING" && (
                                <button type="button" className={ROW_ICON_BUTTON} title={r.errorMessage ?? t("Retry the return")} aria-label={t("Retry the return")} onClick={() => void retryReturn(r)}><RotateCw className="h-4 w-4 text-rose-600" /></button>
                              )}
                              {r.status === "AWAITING_APPROVAL" && canApprove && (
                                <>
                                  <button type="button" className={`${SECONDARY_BUTTON} me-1`} disabled={busy} onClick={() => void decide(r, true)}>{t("Approve")}</button>
                                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void decide(r, false)}>{t("Reject")}</button>
                                </>
                              )}
                              {r.status === "AWAITING_APPROVAL" && !canApprove && canCreate && (
                                <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void askPin(r, null)}>{t("Approve with PIN")}</button>
                              )}
                              {openCredit && canCreate ? creditActions(r, printSlip) : printSlip}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
