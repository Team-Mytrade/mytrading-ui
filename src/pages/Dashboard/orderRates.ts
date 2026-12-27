import axios from "axios";
import { companyCurrency } from "../../company/format";

/** What puts purchase orders into the company's currency: finance's rate on the order's date, for orders in another one. */
export interface OrderRates { currency: string | null; rates: Record<string, number>; missing: string[] }

export const loadOrderRates = () => axios.get<OrderRates>("/v1/api/purchase/reports/order-rates").then((r) => r.data);

interface Order { id: number; currency?: string | null }

/** The order's rate, or null when it is in another currency without one: its amounts are then left out of totals. */
export const orderRate = (order: Order, rates?: OrderRates): number | null =>
  !order.currency || order.currency.trim().toUpperCase() === companyCurrency() ? 1 : rates?.rates?.[order.id] ?? null;

/** An amount of the order in the company's currency; 0 without a rate. */
export const orderAmount = (order: Order, amount: unknown, rates?: OrderRates) => (Number(amount) || 0) * (orderRate(order, rates) ?? 0);
