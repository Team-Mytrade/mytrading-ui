// Sales → Price Lists: price lists, customer prices, and the prices quotation lines take from them.
import axios from "axios";

const BASE = "/v1/api/sales";

export interface PriceListItem {
  id?: number;
  productId: number;
  productCode?: string;
  productName?: string;
  /** The price applies from this quantity up. */
  minQuantity: number;
  unitPrice: number;
  /** COM-2: the unit this price and its from-quantity are for (CARTON); null = the product's base unit. */
  unitCode?: string | null;
}

export interface PriceList {
  id: number;
  name: string;
  currencyCode: string;
  validFrom: string | null;
  validTo: string | null;
  active: boolean;
  defaultList: boolean;
  /** LEAD-27: prices for everyone in place of the catalogue's until validTo. */
  temporary?: boolean;
  notes: string | null;
  items: PriceListItem[];
  customerIds: number[];
}

export type PriceListRequest = Omit<PriceList, "id" | "items"> & { items: { productId: number; minQuantity: number; unitPrice: number; unitCode?: string | null }[] };

export interface CustomerPrice {
  id: number;
  customerId: number;
  customerName: string | null;
  productId: number;
  productCode: string | null;
  productName: string | null;
  currencyCode: string;
  unitPrice: number;
  validFrom: string | null;
  validTo: string | null;
}

export type CustomerPriceRequest = Pick<CustomerPrice, "customerId" | "productId" | "currencyCode" | "unitPrice" | "validFrom" | "validTo">;

/** CUSTOMER: agreed with the customer; PRICE_LIST: from their list; CATALOGUE: the product's selling price. */
export type PriceSource = "CUSTOMER" | "PRICE_LIST" | "CATALOGUE";

export interface LinePrice {
  productId: number;
  quantity: number;
  unitPrice: number | null;
  source: PriceSource;
  priceListName: string | null;
}

export const pricingApi = {
  lists: () => axios.get<PriceList[]>(`${BASE}/price-lists`).then((r) => r.data),
  saveList: (id: number | null, body: PriceListRequest) =>
    (id ? axios.put<PriceList>(`${BASE}/price-lists/${id}`, body) : axios.post<PriceList>(`${BASE}/price-lists`, body)).then((r) => r.data),
  deleteList: (id: number) => axios.delete(`${BASE}/price-lists/${id}`),
  customerPrices: (customerId?: number) =>
    axios.get<CustomerPrice[]>(`${BASE}/customer-prices`, { params: customerId ? { customerId } : {} }).then((r) => r.data),
  saveCustomerPrice: (id: number | null, body: CustomerPriceRequest) =>
    (id ? axios.put<CustomerPrice>(`${BASE}/customer-prices/${id}`, body) : axios.post<CustomerPrice>(`${BASE}/customer-prices`, body)).then((r) => r.data),
  deleteCustomerPrice: (id: number) => axios.delete(`${BASE}/customer-prices/${id}`),
  /** Prices for a document's lines (customer price, else their list, else the catalogue); per the line's unit (COM-2). */
  prices: (customerId: number | null, currencyCode: string | null, date: string | null, lines: { productId: number; quantity: number; unitCode?: string | null }[]) =>
    // It only asks, so no "Saved" toast (AuthContext's safety net)
    axios.post<LinePrice[]>(`${BASE}/pricing/prices`, { customerId, currencyCode, date, lines }, { quiet: true } as object).then((r) => r.data),
};
