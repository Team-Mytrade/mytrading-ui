import axios from "axios";

const POS = "/v1/api/sales/pos";
// Nothing the cashier saved: no "Saved successfully" (AuthContext)
const QUIET = { quiet: true } as object;

export interface Terminal {
  id: number; name: string; tillId: number; provider: string; providerName: string; connected: boolean; testMode: boolean; active: boolean;
  terminalNumber: string | null; settings: Record<string, string>; secretsSet: string[];
}
export interface TerminalProvider { code: string; name: string; canConnect: boolean; fields: { key: string; label: string; secret: boolean }[] }
export type TerminalRequest = Omit<Terminal, "id" | "providerName" | "secretsSet">;
export interface CardPayment {
  id: number; terminalId: number; terminalName: string; amount: number; currencyCode: string; status: "WAITING" | "APPROVED" | "DECLINED" | "CANCELLED" | "REFUNDED";
  providerReference: string | null; approvalCode: string | null; cardLabel: string | null; detail: string | null; saleId: number | null;
}

export const terminalsApi = {
  list: () => axios.get<Terminal[]>(`${POS}/terminals`).then((r) => (Array.isArray(r.data) ? r.data : [])),
  providers: () => axios.get<TerminalProvider[]>(`${POS}/terminals/providers`).then((r) => (Array.isArray(r.data) ? r.data : [])),
  save: (id: number | null, body: TerminalRequest) =>
    (id ? axios.put<Terminal>(`${POS}/terminals/${id}`, body, QUIET) : axios.post<Terminal>(`${POS}/terminals`, body, QUIET)).then((r) => r.data),
  open: (shiftId: number) => axios.get<CardPayment[]>(`${POS}/card-payments`, { params: { shiftId } }).then((r) => (Array.isArray(r.data) ? r.data : [])),
  start: (body: { clientReference: string; shiftId: number; terminalId: number; amount: number }) =>
    axios.post<CardPayment>(`${POS}/card-payments`, body, QUIET).then((r) => r.data),
  act: (id: number, what: "check" | "cancel" | "refunded") => axios.post<CardPayment>(`${POS}/card-payments/${id}/${what}`, null, QUIET).then((r) => r.data),
  byHand: (id: number, approvalCode: string | null) => axios.post<CardPayment>(`${POS}/card-payments/${id}/by-hand`, { approvalCode }, QUIET).then((r) => r.data),
};
