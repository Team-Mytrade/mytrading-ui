// Quote from a request (10.2 LEAD-3): the checked lines handed to the quotation form (/quotations?fromRequest=1).
// Kept in this tab's sessionStorage only for the hand-over; taken (and removed) by the form.

import type { BoqDraft } from "./boqLines";

export interface QuoteRequestDraftLine {
  /** A catalogue product, or null for an item to quote as a service line (typed name) */
  productId: number | null;
  name: string;
  quantity: number;
  /** The unit it is quoted in (CARTON); null = the product's sales unit */
  unitCode: string | null;
  /** The price the books give (customer price, price list, catalogue); null = the form works it out */
  unitPrice: number | null;
  /** The price is agreed (a won tender, 8.7.3): it doesn't follow the customer, quantity or price lists */
  fixedPrice?: boolean;
  remarks: string;
  /** From a bill of quantities: its section and item number, and which rows of the client's file it is */
  boq?: BoqDraft | null;
}

export interface QuoteRequestDraft {
  customerId: number | null;
  /** The CRM deal it was started from (step 3): the quotation is linked to it */
  dealId?: number | null;
  customerReference: string;
  customerReferenceDate: string;
  notes: string;
  /** What it is for, and the currency of its prices; left out: the deal's name and the customer's currency */
  subject?: string;
  currencyCode?: string | null;
  lines: QuoteRequestDraftLine[];
}

/**
 * Step 3: a request started from a WhatsApp message, an email or a deal (navigation state of /quote-from-request).
 * record/id: the CRM record the conversation is on; a customer is chosen, a deal gives its customer and is linked; NONE
 * (id 0): no record, the customer is chosen on the page (a spoken request, LEAD-28).
 * file: a photo or PDF they sent, fetched by the page from this address.
 */
export interface QuoteRequestStart {
  text: string;
  record: "LEAD" | "CONTACT" | "DEAL" | "CUSTOMER" | "NONE";
  id: number;
  from: string;
  file?: { url: string; name: string; type: string | null } | null;
  /** 8.5.9 step 2: started with Make an order: the page leads to a sales order rather than a quotation */
  mode?: "QUOTE" | "ORDER";
  /** 8.5.9 step 2: the conversation it came from, kept on the order (WHATSAPP: their number; EMAIL: the mail thread) */
  conversation?: { channel: "WHATSAPP" | "EMAIL"; key: string; messageId: number } | null;
}

export const QUOTE_START_PATH = "/quote-from-request";
export const quoteStartState = (start: QuoteRequestStart) => ({ quoteRequestStart: start });
/** Images and PDFs only: what the reader takes */
export const quotableFile = (type: string | null | undefined) => !!type && (/^image\/(jpeg|png|webp|gif)$/.test(type) || type === "application/pdf");

/**
 * 10.8 step 1: a customer's purchase order handed to the Sales Order form (/sales-orders?fromOrder=1). The order is made
 * from its quotation; lines are the quotation lines ordered, with the quantity on the purchase order.
 */
export interface OrderFromRequestDraft {
  quotationId: number;
  customerReference: string;
  notes: string;
  lines: { quotationItemId: number; quantity: number | null }[];
}

const ORDER_KEY = "mytrade.orderFromRequest";
export const ORDER_FROM_REQUEST_PATH = "/sales-orders?fromOrder=1";

export const putOrderFromRequestDraft = (draft: OrderFromRequestDraft) => sessionStorage.setItem(ORDER_KEY, JSON.stringify(draft));

export const takeOrderFromRequestDraft = (): OrderFromRequestDraft | null => {
  const raw = sessionStorage.getItem(ORDER_KEY);
  sessionStorage.removeItem(ORDER_KEY);
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as OrderFromRequestDraft;
    return Number(draft?.quotationId) > 0 && Array.isArray(draft.lines) ? draft : null;
  } catch {
    return null;
  }
};

const KEY = "mytrade.quoteFromRequest";

export const putQuoteRequestDraft = (draft: QuoteRequestDraft) => sessionStorage.setItem(KEY, JSON.stringify(draft));

export const takeQuoteRequestDraft = (): QuoteRequestDraft | null => {
  const raw = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as QuoteRequestDraft;
    return Array.isArray(draft?.lines) ? draft : null;
  } catch {
    return null;
  }
};
