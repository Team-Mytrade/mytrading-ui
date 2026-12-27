import axios from "axios";
import { Pack, readPack, savePack } from "./store";

/**
 * The reference data Stock Count and Receive Goods need without a connection. Only what they show or scan by: no prices,
 * costs or customers. Downloaded when the user asks, and again when they're online and had asked before.
 */
export interface PackProduct {
  id: number;
  productCode?: string | null;
  productName?: string | null;
  barcode?: string | null;
  uom?: string | null;
  units?: { unitCode: string; factor: number; barcode?: string | null }[] | null;
  batchTracking?: boolean | null;
  expiryTracking?: boolean | null;
  serialTracking?: boolean | null;
  serviceItem?: boolean | null;
}
export interface PackWarehouse {
  id: number;
  code?: string;
  name?: string;
}
export interface PackOnHand {
  productId: number;
  onHand: number;
  reserved: number;
  lastMovement?: number | null;
}
export interface PackOrderLine {
  id: number;
  productId: number;
  productCode?: string;
  productName?: string;
  unitOfMeasure?: string;
  unitFactor?: number | null;
  pending: number;
  /** The service sent neither what came nor what is left: `pending` is what was ordered. */
  onlyOrdered?: boolean;
}
export interface PackOrder {
  id: number;
  poNumber: string;
  vendorName: string;
  expected?: string | null;
  lines: PackOrderLine[];
}

const listOf = <T,>(data: unknown): T[] => {
  if (Array.isArray(data)) return data as T[];
  const page = data as { content?: T[]; data?: T[] } | null;
  return page?.content ?? page?.data ?? [];
};

type ApiProduct = PackProduct & { active?: boolean | null };
type ApiWarehouse = PackWarehouse & { active?: boolean; vendorOwned?: boolean };
interface ApiOrderLine {
  id: number; productId: number; productCode?: string; productName?: string; unitOfMeasure?: string; unitFactor?: number | null;
  quantity?: number; receivedQuantity?: number | null; pendingQuantity?: number | null;
}
interface ApiOrder {
  id: number; poNumber?: string; expectedDeliveryDate?: string | null; vendor?: { name?: string; legalName?: string } | null;
  items?: ApiOrderLine[];
}

export const fetchProducts = async (): Promise<PackProduct[]> =>
  listOf<ApiProduct>((await axios.get("/v1/api/common/products")).data).filter((p) => p.active !== false && !p.serviceItem).map((p) => ({
    id: p.id, productCode: p.productCode, productName: p.productName, barcode: p.barcode, uom: p.uom,
    units: (p.units ?? []).map((u) => ({ unitCode: u.unitCode, factor: Number(u.factor), barcode: u.barcode })),
    batchTracking: p.batchTracking, expiryTracking: p.expiryTracking, serialTracking: p.serialTracking,
  }));

export const fetchWarehouses = async (): Promise<PackWarehouse[]> =>
  listOf<ApiWarehouse>((await axios.get("/v1/api/inventory/warehouses")).data).filter((w) => w.active !== false && !w.vendorOwned)
    .map((w) => ({ id: w.id, code: w.code, name: w.name }));

export const fetchOnHand = async (warehouseId: number): Promise<PackOnHand[]> =>
  listOf<PackOnHand>((await axios.get("/v1/api/inventory/stock-adjustments/count/on-hand", { params: { warehouseId } })).data);

/** What's still to come on a line: the service's own figure, else what was ordered less what came. */
const pendingOf = (l: ApiOrderLine): Pick<PackOrderLine, "pending" | "onlyOrdered"> => ({
  pending: Math.max(0, l.pendingQuantity != null ? Number(l.pendingQuantity) : Number(l.quantity ?? 0) - Number(l.receivedQuantity ?? 0)),
  onlyOrdered: l.pendingQuantity == null && l.receivedQuantity == null,
});

/** What's still to come on one order now, by line, as the Goods Receipt form reads it. Lines it says nothing about are left out. */
export const fetchPending = async (orderId: number): Promise<Record<number, number>> => {
  const order = (await axios.get<{ items?: ApiOrderLine[]; lineItems?: ApiOrderLine[] }>(`/v1/api/purchase/purchase-orders/${orderId}`, { quiet: true } as object)).data;
  return Object.fromEntries((order.items ?? order.lineItems ?? []).map((l) => [l.id, pendingOf(l)] as const)
    .filter(([, p]) => !p.onlyOrdered).map(([id, p]) => [id, p.pending]));
};

/** Orders with something still to come, and what's still to come on them. */
export const fetchReceivable = async (): Promise<PackOrder[]> =>
  listOf<ApiOrder>((await axios.get("/v1/api/purchase/purchase-orders/receivable")).data).map((o) => ({
    id: o.id, poNumber: o.poNumber ?? `#${o.id}`, vendorName: o.vendor?.name || o.vendor?.legalName || "", expected: o.expectedDeliveryDate,
    lines: (o.items ?? []).map((l) => ({
      id: l.id, productId: l.productId, productCode: l.productCode, productName: l.productName, unitOfMeasure: l.unitOfMeasure, unitFactor: l.unitFactor,
      ...pendingOf(l),
    })).filter((l) => l.pending > 0),
  })).filter((o) => o.lines.length > 0);

const asMap = (rows: PackOnHand[]) => Object.fromEntries(rows.map((r) => [r.productId, r])) as Record<number, PackOnHand>;

/* ---- Stock Count ---- */

export const downloadCount = async (owner: string, warehouseId: number) => {
  const [products, warehouses, onHand] = await Promise.all([fetchProducts(), fetchWarehouses(), fetchOnHand(warehouseId)]);
  await savePack(owner, "products", products);
  await savePack(owner, "warehouses", warehouses);
  return savePack(owner, `onHand:${warehouseId}`, asMap(onHand));
};
export const readOnHandPack = (owner: string, warehouseId: number): Promise<Pack<Record<number, PackOnHand>> | null> => readPack(owner, `onHand:${warehouseId}`);
export const readProductsPack = (owner: string) => readPack<PackProduct[]>(owner, "products");
export const readWarehousesPack = (owner: string) => readPack<PackWarehouse[]>(owner, "warehouses");

/* ---- Receive Goods ---- */

export interface ReceivePack {
  orders: PackOrder[];
  products: PackProduct[];
  warehouses: PackWarehouse[];
}

export const fetchReceive = async (): Promise<ReceivePack> => {
  const [orders, products, warehouses] = await Promise.all([fetchReceivable(), fetchProducts(), fetchWarehouses()]);
  return { orders, products, warehouses };
};
export const readReceivePack = (owner: string) => readPack<ReceivePack>(owner, "receive");
export const saveReceivePack = (owner: string, data: ReceivePack) => savePack(owner, "receive", data);
