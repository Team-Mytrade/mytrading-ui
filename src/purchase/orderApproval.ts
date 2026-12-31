import axios, { type AxiosRequestConfig } from "axios";
import { t } from "../i18n/i18n";

const API = "/v1/api/purchase";

/** What the order form requires. An order made from a quotation or a reorder suggestion can come without them. */
const REQUIRED = [
  { field: "expectedDeliveryDate", label: "Expected Delivery Date" },
  { field: "paymentTerms", label: "Payment Terms" },
  { field: "shippingAddress", label: "Shipping Address" },
];

/** The labels of the details an order still needs before it can be approved. */
export const missingForApproval = (order: Record<string, unknown>): string[] =>
  REQUIRED.filter(({ field }) => !String(order[field] ?? "").trim()).map(({ label }) => t(label));

/**
 * Approves a purchase order, or refuses while details are missing. Reads the order first: a list row can be out of
 * date or leave fields out. The refusal has the shape of a service's error, so every caller shows it as one.
 */
export const approveOrder = async (id: number | string, options?: AxiosRequestConfig): Promise<void> => {
  const { data: order } = await axios.get<Record<string, unknown>>(`${API}/purchase-orders/${id}`, options);
  const missing = missingForApproval(order);
  if (missing.length) {
    const message = t("Edit the order first. It still needs: {fields}", { fields: missing.join(", ") });
    throw Object.assign(new Error(message), { response: { status: 400, data: { message } } });
  }
  await axios.put(`${API}/approval-status/${id}/APPROVED`, undefined, options);
};
