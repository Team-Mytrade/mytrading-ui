import { useState } from "react";
import axios from "axios";
import { formatDateTime } from "../company/format";
import { SECONDARY_BUTTON } from "../pages/Payroll/hrmsUi";
import { ToasterService } from "../Services/ToasterService";
import { st } from "./smartCheckWords";

/**
 * The AI part of ar.promises: what customers wrote about paying that the fixed rules find no promise in. Read with AI (one AI
 * use) gives the promise with the customer's own words, checked on the server; it is then shown in the list above to log as
 * any other. Only the customer's words are sent, with e-mail addresses and account and phone numbers hidden.
 */

export interface Unread { id: number; customerId: number; customerName: string | null; type: string; by: string | null; saidAt: string; words: string }

export interface PromiseReading {
  promise: boolean; id: number; quote: string | null; by: string | null; saidAt: string | null; day: string | null; passed: boolean;
  amount: number | null; otherCurrency: boolean; why: string; warnings: string[]; usedThisMonth: number; monthlyLimit: number | null;
}

const API = "/v1/api/crm/communications/payment-promises";
const TYPES: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", WHATSAPP: "WhatsApp" };

/** rows: still to read; onPromise: a promise was read, to show with the others. */
export default function PromisesToRead({ rows, onPromise }: { rows: Unread[]; onPromise: (u: Unread, r: PromiseReading) => void }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [none, setNone] = useState<Record<number, PromiseReading>>({});

  if (rows.length === 0) return null;

  const read = async (u: Unread) => {
    setBusy(u.id);
    try {
      const r = (await axios.post<PromiseReading>(`${API}/${u.id}/read`)).data;
      if (r.promise) onPromise(u, r);
      else setNone((n) => ({ ...n, [u.id]: r }));
    } catch (err) {
      const said = axios.isAxiosError(err) ? err.response?.data?.error ?? err.response?.data?.message : null;
      ToasterService.error(st("It couldn't be read with AI"), typeof said === "string" ? said : "");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-4 border-t border-slate-100 pt-3 dark:border-gray-800" data-promises-to-read>
      <h3 className="text-sm font-semibold text-slate-800 dark:text-white">{st("About paying, in words the rules can't read")}</h3>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {st("Read with AI to see whether it promises a payment. Only the customer's words are sent, without e-mail addresses, account or phone numbers; never the customer's name.")}
      </p>
      <ul className="mt-2 divide-y divide-slate-100 dark:divide-gray-800">
        {rows.map((u) => {
          const n = none[u.id];
          return (
            <li key={u.id} className="flex flex-wrap items-start gap-3 py-3" data-promise-to-read={u.id}>
              <div className="min-w-0 flex-1 basis-60">
                <p className="text-sm font-semibold text-slate-800 dark:text-white">{u.customerName ?? `#${u.customerId}`}</p>
                <p className="break-words text-sm text-slate-700 dark:text-gray-200"><bdi>“{u.words}”</bdi></p>
                <p className="text-xs text-slate-500 dark:text-gray-400">{[u.by, st(TYPES[u.type] ?? "Note"), formatDateTime(u.saidAt)].filter(Boolean).join(" · ")}</p>
                {n && (
                  <div className="mt-1 text-xs text-slate-600 dark:text-gray-300" role="status">
                    <p className="font-semibold">{st("No promise to pay found by AI.")}</p>
                    {n.why && <p><bdi>{n.why}</bdi></p>}
                    {n.warnings.map((w) => <p key={w} className="text-amber-700 dark:text-amber-300"><bdi>{w}</bdi></p>)}
                  </div>
                )}
              </div>
              {!n && (
                <button type="button" className={SECONDARY_BUTTON} disabled={busy !== null} onClick={() => void read(u)}>
                  {busy === u.id ? st("Reading…") : st("Read with AI")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
