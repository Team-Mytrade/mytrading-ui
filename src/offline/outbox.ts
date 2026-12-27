import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { noAnswer, removeItem, itemsUnder, setItem } from "./store";

/**
 * Goods receipts waiting to be sent (backlog 9.1.3 step 4). Each has its own reference: sent again after a lost answer,
 * the server gives back the receipt it saved instead of a second (GoodsReceiptNoteService). What's queued is never
 * changed; one the server refuses is opened again, or discarded.
 */
export interface ReceiptLine {
  purchaseOrderLineItemId: number;
  receivedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  /** Why goods were rejected. */
  remarks?: string | null;
  batchNumber: string | null;
  manufacturingDate: string | null;
  expiryDate: string | null;
  serialNumbers: string[];
}
export interface ReceiptBody {
  purchaseOrderId: number;
  warehouseId: number;
  receiptDate: string;
  remarks: string | null;
  items: ReceiptLine[];
}
export interface Queued {
  reference: string;
  owner: string;
  poNumber: string;
  vendorName: string;
  at: number;
  body: ReceiptBody;
  /** Times it was sent without an answer. */
  tries: number;
  /** Why the server refused it; it isn't sent again by itself. */
  refused: string | null;
}
export interface SentReceipt {
  receiptNumber: string;
  poNumber: string;
  /** Saved, but inventory couldn't be reached: Goods Receipts posts the stock again. */
  stockPending: boolean;
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const keyOf = (owner: string, reference: string) => `outbox:${owner}:grn:${reference}`;
// A receipt sent again while the first is still being saved answers 409 too; after this many it's a real refusal
const CONFLICT_TRIES = 3;

export const queuedReceipts = async (owner: string): Promise<Queued[]> => {
  try {
    return (await itemsUnder<Queued>(`outbox:${owner}:grn:`)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** Rejects when the device wouldn't keep it. */
export const queueReceipt = async (entry: Omit<Queued, "tries" | "refused">): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: 0, refused: null } satisfies Queued);
  changed();
};

export const discardReceipt = async (entry: Queued): Promise<void> => {
  await removeItem(keyOf(entry.owner, entry.reference));
  changed();
};

const sendOne = async (entry: Queued): Promise<SentReceipt | "waiting" | "refused"> => {
  try {
    const { data } = await axios.post<{ receiptNumber: string; inventorySyncStatus?: string }>("/v1/api/purchase/grns",
      { ...entry.body, clientReference: entry.reference }, { quiet: true } as object);
    await discardReceipt(entry);
    return { receiptNumber: data.receiptNumber, poNumber: entry.poNumber, stockPending: data.inventorySyncStatus === "FAILED" };
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    // 401: the session has to be renewed first, the receipt is fine
    const later = noAnswer(error) || status === 401 || status === 408 || status === 429 || status === 500
      || (status === 409 && entry.tries > 0 && entry.tries < CONFLICT_TRIES);
    if (later) {
      await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: entry.tries + 1 });
      changed();
      return "waiting";
    }
    await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: apiError(error, t("It couldn't be saved.")) });
    changed();
    return "refused";
  }
};

let sending: Promise<SentReceipt[]> | null = null;
/** Sends what's waiting, oldest first; stops at the first without an answer. One at a time, also across tabs. */
export const sendQueued = (owner: string): Promise<SentReceipt[]> => {
  const work = async () => {
    const sent: SentReceipt[] = [];
    for (const entry of await queuedReceipts(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result !== "refused") sent.push(result);
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-outbox", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve([] as SentReceipt[])))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

/** A refused receipt is sent again as it was (what was in the way has been put right). */
export const retryReceipt = async (entry: Queued): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: null });
  changed();
};

/** The person's queued receipts, kept current (also what other tabs changed, when this one is looked at again). */
export const useQueuedReceipts = (owner: string | null): Queued[] => {
  const [entries, setEntries] = useState<Queued[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedReceipts(owner).then((list) => live && setEntries(list));
    load();
    listeners.add(load);
    window.addEventListener("focus", load);
    return () => {
      live = false;
      listeners.delete(load);
      window.removeEventListener("focus", load);
    };
  }, [owner]);
  return entries;
};
