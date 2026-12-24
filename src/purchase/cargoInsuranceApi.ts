// Purchase → Cargo Insurance (backlog 10.22 step 1): insurers, quotes and the policy of an inbound shipment.
import axios from "axios";

const BASE = "/v1/api/purchase/cargo-insurance";
const QUIET = { quiet: true } as object;

export interface CargoSettings { upliftPercent: number }
export interface CargoInsurer {
  id: number; vendorId: number; vendorName: string; connection: "MANUAL" | "API"; ratePercent: number | null; minimumPremium: number | null;
  deductiblePercent: number | null; defaultCover: string; active: boolean; notes: string | null;
}
export interface CargoPolicy {
  id: number; shipmentId: number; shipmentNumber: string; insurerId: number; insurerName: string;
  status: "QUOTED" | "BOUND" | "EXPIRED" | "REFUSED" | "CANCELLED"; cover: string; currency: string | null; goodsValue: number; sumInsured: number;
  ratePercent: number | null; premium: number | null; deductiblePercent: number | null; deductibleAmount: number | null; validUntil: string | null;
  message: string | null; policyNumber: string | null; boundAt: string | null; boundBy: string | null; cancelReason: string | null;
  landedCostId: number | null; landedCostNumber: string | null; premiumPostedAt: string | null;
  // Quoted by the insurer's own system: taking it gets the policy number from there
  fromInsurerSystem: boolean;
}
export interface ShipmentCover {
  shipmentId: number; shipmentNumber: string; shipmentStatus: string; incoterm: string | null; mode: string | null;
  whoInsures: "BUYER" | "SELLER_INSURES" | "SELLER_RISK" | "UNKNOWN"; currency: string | null; goodsValue: number | null; upliftPercent: number;
  suggestedSumInsured: number | null; canQuote: boolean; policy: CargoPolicy | null; quotes: CargoPolicy[];
}

export const COVERS = ["ICC_A", "ICC_B", "ICC_C"];
export const coverLabel = (c: string | null | undefined) => (c ?? "").replace("_", " ");
export const COVER_HINT: Record<string, string> = { ICC_A: "All risks", ICC_B: "Named perils, wider", ICC_C: "Named perils, minimum" };
export const WHO_INSURES: Record<string, string> = {
  BUYER: "The goods travel at your risk ({incoterm}): insure them.",
  SELLER_INSURES: "The seller insures under {incoterm}, usually with minimum cover (ICC C under CIF). More cover is your choice.",
  SELLER_RISK: "The seller carries the risk to the named place ({incoterm}). You don't need cover for the journey.",
  UNKNOWN: "No incoterm on the shipment: check who carries the risk while the goods travel.",
};

export const cargoApi = {
  settings: () => axios.get<CargoSettings>(`${BASE}/settings`).then((r) => r.data),
  saveSettings: (s: CargoSettings) => axios.put<CargoSettings>(`${BASE}/settings`, s, QUIET).then((r) => r.data),
  insurers: () => axios.get<CargoInsurer[]>(`${BASE}/insurers`).then((r) => r.data),
  saveInsurer: (id: number | null, body: Partial<CargoInsurer>) =>
    (id == null ? axios.post<CargoInsurer>(`${BASE}/insurers`, body, QUIET) : axios.put<CargoInsurer>(`${BASE}/insurers/${id}`, body, QUIET)).then((r) => r.data),
  deleteInsurer: (id: number) => axios.delete(`${BASE}/insurers/${id}`, QUIET),
  policies: () => axios.get<CargoPolicy[]>(`${BASE}/policies`).then((r) => r.data),
  forShipment: (id: number) => axios.get<ShipmentCover>(`${BASE}/shipments/${id}`, QUIET).then((r) => r.data),
  quote: (id: number, body: { cover?: string | null; sumInsured?: number | null }) =>
    axios.post<ShipmentCover>(`${BASE}/shipments/${id}/quotes`, body, QUIET).then((r) => r.data),
  bind: (policyId: number, policyNumber?: string) => axios.post<ShipmentCover>(`${BASE}/policies/${policyId}/bind`, { policyNumber: policyNumber ?? null }, QUIET).then((r) => r.data),
  cancel: (policyId: number, reason: string) => axios.post<ShipmentCover>(`${BASE}/policies/${policyId}/cancel`, { reason }, QUIET).then((r) => r.data),
  postPremium: (policyId: number) => axios.post<ShipmentCover>(`${BASE}/policies/${policyId}/post-premium`, undefined, QUIET).then((r) => r.data),
};

// ── Claims (10.22 step 2) ──────────────────────────────────────────

export const CLAIM_REASONS = ["SHORT", "DAMAGED", "LOST", "REJECTED", "OTHER"];
export const REASON_LABEL: Record<string, string> = { SHORT: "Short", DAMAGED: "Damaged", LOST: "Lost", REJECTED: "Rejected", OTHER: "Other" };
export const DOCUMENT_KINDS = ["SURVEY_REPORT", "PHOTO", "TRANSPORT_DOCUMENT", "INVOICE", "PACKING_LIST", "LETTER", "OTHER"];
export const DOCUMENT_LABEL: Record<string, string> = {
  SURVEY_REPORT: "Survey report", PHOTO: "Photo", TRANSPORT_DOCUMENT: "Bill of lading / waybill", INVOICE: "Invoice",
  PACKING_LIST: "Packing list", LETTER: "Letter", OTHER: "Other",
};
export const CLAIM_STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft", SUBMITTED: "Sent to the insurer", SURVEYED: "Surveyed", AGREED: "Agreed", PAID: "Paid", REFUSED: "Refused", WITHDRAWN: "Withdrawn",
};
export const CLAIM_STATUS_TONE: Record<string, string> = {
  DRAFT: "bg-slate-100 text-slate-700", SUBMITTED: "bg-cyan-50 text-cyan-700", SURVEYED: "bg-cyan-50 text-cyan-700",
  AGREED: "bg-amber-50 text-amber-700", PAID: "bg-emerald-50 text-emerald-700", REFUSED: "bg-red-50 text-red-700", WITHDRAWN: "bg-slate-100 text-slate-500",
};

export interface ClaimLine {
  id: number; purchaseOrderLineItemId: number; poNumber: string | null; productId: number | null; productCode: string | null; productName: string | null;
  reason: string; quantity: number; unitCost: number; lossValue: number; note: string | null;
}
export interface ClaimDocument { id: number; kind: string; fileName: string; contentType: string; sizeBytes: number; uploadedAt: string | null; uploadedBy: string | null }
export interface CargoClaim {
  id: number; claimNumber: string; status: string; policyId: number; policyNumber: string; shipmentId: number; shipmentNumber: string;
  insurerId: number; insurerName: string; currency: string | null; lossDate: string; cause: string | null; lossValue: number; insuredLoss: number;
  deductible: number; claimedAmount: number; insurerReference: string | null; submittedAt: string | null; submittedBy: string | null;
  surveyor: string | null; surveyDate: string | null; surveyNotes: string | null; agreedAmount: number | null; agreedOn: string | null;
  agreedRate: number | null; agreedBase: number | null; agreedBy: string | null; paidOn: string | null; paidBase: number | null;
  bankAccountName: string | null; closedReason: string | null; closedAt: string | null; closedBy: string | null; daysOpen: number; overdue: boolean;
  lines: ClaimLine[]; documents: ClaimDocument[];
}
export interface SuggestedLine {
  purchaseOrderLineItemId: number; poNumber: string | null; productId: number | null; productCode: string | null; productName: string | null;
  shipped: number; accepted: number; rejected: number; claimedBefore: number; suggestedQuantity: number; suggestedReason: string; unitCost: number;
}
export interface ClaimSuggestion {
  shipmentId: number; shipmentNumber: string; shipmentStatus: string; policyId: number; policyNumber: string; insurerName: string;
  currency: string | null; sumInsured: number; goodsValue: number; deductiblePercent: number | null; claimedBefore: number; lines: SuggestedLine[];
}
export interface ClaimSummary {
  byInsurer: { insurerName: string; currency: string | null; claims: number; open: number; claimed: number; agreed: number; paidBase: number; refused: number }[];
  byReason: { reason: string; currency: string | null; lines: number; quantity: number; lossValue: number }[];
  open: number; overdue: number;
}
export interface BankAccountOption { id: number; name: string; currency: string | null; kind: string | null }
export interface ClaimRequest {
  shipmentId: number; lossDate: string | null; cause: string | null;
  lines: { purchaseOrderLineItemId: number; reason: string; quantity: number; note: string | null }[];
}

export const claimApi = {
  list: () => axios.get<CargoClaim[]>(`${BASE}/claims`).then((r) => r.data),
  get: (id: number) => axios.get<CargoClaim>(`${BASE}/claims/${id}`).then((r) => r.data),
  summary: () => axios.get<ClaimSummary>(`${BASE}/claims/summary`).then((r) => r.data),
  bankAccounts: () => axios.get<BankAccountOption[]>(`${BASE}/claims/bank-accounts`, QUIET).then((r) => r.data),
  forShipment: (shipmentId: number) => axios.get<CargoClaim[]>(`${BASE}/shipments/${shipmentId}/claims`, QUIET).then((r) => r.data),
  suggestion: (shipmentId: number) => axios.get<ClaimSuggestion>(`${BASE}/shipments/${shipmentId}/claim-suggestion`, QUIET).then((r) => r.data),
  create: (body: ClaimRequest) => axios.post<CargoClaim>(`${BASE}/claims`, body, QUIET).then((r) => r.data),
  update: (id: number, body: ClaimRequest) => axios.put<CargoClaim>(`${BASE}/claims/${id}`, body, QUIET).then((r) => r.data),
  remove: (id: number) => axios.delete(`${BASE}/claims/${id}`, QUIET),
  submit: (id: number, insurerReference: string | null) => axios.post<CargoClaim>(`${BASE}/claims/${id}/submit`, { insurerReference }, QUIET).then((r) => r.data),
  survey: (id: number, body: { surveyor: string; surveyDate: string | null; notes: string | null }) =>
    axios.post<CargoClaim>(`${BASE}/claims/${id}/survey`, body, QUIET).then((r) => r.data),
  agree: (id: number, body: { amount: number; date: string | null; insurerReference: string | null }) =>
    axios.post<CargoClaim>(`${BASE}/claims/${id}/agree`, body, QUIET).then((r) => r.data),
  pay: (id: number, body: { date: string | null; bankAccountId: number; received: number }) =>
    axios.post<CargoClaim>(`${BASE}/claims/${id}/pay`, body, QUIET).then((r) => r.data),
  refuse: (id: number, reason: string) => axios.post<CargoClaim>(`${BASE}/claims/${id}/refuse`, { reason }, QUIET).then((r) => r.data),
  withdraw: (id: number, reason: string) => axios.post<CargoClaim>(`${BASE}/claims/${id}/withdraw`, { reason }, QUIET).then((r) => r.data),
  upload: (id: number, kind: string, file: File) => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    return axios.post<ClaimDocument>(`${BASE}/claims/${id}/documents`, form, QUIET).then((r) => r.data);
  },
  openDocument: (id: number, documentId: number) =>
    axios.get<Blob>(`${BASE}/claims/${id}/documents/${documentId}`, { responseType: "blob" }).then((r) => r.data),
  removeDocument: (id: number, documentId: number) => axios.delete(`${BASE}/claims/${id}/documents/${documentId}`, QUIET),
};
