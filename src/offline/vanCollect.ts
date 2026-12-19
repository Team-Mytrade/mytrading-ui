import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { itemsUnder, noAnswer, readPack, removeItem, savePack, setItem } from "./store";

/**
 * Van collections without a connection (backlog 10.15 LEAD-13 step 3): money a van's rep takes from customers on the
 * road, kept on the phone and sent when there's a connection. Each has the phone's own reference: sent again after a lost
 * answer, the server gives back the collection it kept (VanService.collectOffline). Once the server has it, it is the
 * office's (Van Sales → Collections), even when finance hasn't taken it yet. Selling offline is the van's till (POS-2).
 */

export interface PackInvoice { id: number; invoiceNumber: string; invoiceDate?: string | null; dueDate?: string | null; balance: number }
export interface PackCustomer { id: number; code?: string | null; name?: string | null; phone?: string | null; creditLimit?: number | null; owed: number; invoices: PackInvoice[] }
export interface VanPack {
  vanId: number; vanCode: string; vanName: string; currencyCode: string; shiftOpen: boolean; onlyTheirs: boolean; cut: boolean;
  customers: PackCustomer[]; takenAt: string;
}

export type CollectMethod = "CASH" | "CHEQUE" | "CARD";
export interface CollectBody {
  vanId: number; customerId: number; amount: number; method: CollectMethod; invoiceId: number | null;
  chequeNumber: string | null; chequeDate: string | null; chequeBank: string | null; note: string | null;
}
export interface QueuedCollection {
  reference: string;
  owner: string;
  /** For the list: "Al Noor Retail · AED 250 cash". */
  title: string;
  at: number;
  body: CollectBody;
  tries: number;
  refused: string | null;
}
export interface SentCollection { collectionNumber: string; title: string; receiptNumber: string | null }

/** A pack older than this must be downloaded again: what customers owe changes every day. */
export const COLLECT_PACK_DAYS = 3;

const packName = (vanId: number) => `van:${vanId}`;
const keyOf = (owner: string, reference: string) => `outbox:${owner}:vancollect:${reference}`;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const fetchVanPack = async (vanId: number): Promise<VanPack> =>
  (await axios.get<VanPack>(`/v1/api/sales/vans/${vanId}/pack`, { quiet: true } as object)).data;
export const readVanPack = (owner: string, vanId: number) => readPack<VanPack>(owner, packName(vanId));
export const saveVanPack = (owner: string, data: VanPack) => savePack(owner, packName(data.vanId), data);
export const collectPackTooOld = (at: number) => Date.now() - at > COLLECT_PACK_DAYS * 24 * 60 * 60 * 1000;

/** What the customer owed when downloaded, less what this phone has taken from them since and not sent. */
export const owedNow = (customer: PackCustomer, queued: QueuedCollection[]): number =>
  queued.filter((q) => !q.refused && q.body.customerId === customer.id).reduce((left, q) => left - q.body.amount, Number(customer.owed) || 0);

export const queuedCollections = async (owner: string): Promise<QueuedCollection[]> => {
  try {
    return (await itemsUnder<QueuedCollection>(`outbox:${owner}:vancollect:`)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** Rejects when the device wouldn't keep it. */
export const queueCollection = async (entry: Omit<QueuedCollection, "tries" | "refused">): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: 0, refused: null } satisfies QueuedCollection);
  changed();
};

export const discardCollection = async (entry: QueuedCollection): Promise<void> => {
  await removeItem(keyOf(entry.owner, entry.reference));
  changed();
};

/** A refused collection is sent again as it was (what was in the way, such as a closed shift, has been put right). */
export const retryCollection = async (entry: QueuedCollection): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: null });
  changed();
};

const sendOne = async (entry: QueuedCollection): Promise<SentCollection | "waiting" | "refused"> => {
  try {
    const { data } = await axios.post<{ collectionNumber: string; receiptNumber?: string | null }>("/v1/api/sales/vans/collections/offline",
      { clientReference: entry.reference, madeAt: new Date(entry.at).toISOString(), ask: entry.body }, { quiet: true } as object);
    await discardCollection(entry);
    return { collectionNumber: data.collectionNumber, title: entry.title, receiptNumber: data.receiptNumber ?? null };
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    // 401: the session has to be renewed first; 409: the same press arriving twice at once; 500 / 503: trouble, not the collection
    const later = noAnswer(error) || status === 401 || status === 408 || status === 409 || status === 429 || status === 500 || status === 503;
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

let sending: Promise<SentCollection[]> | null = null;
/** Sends what's waiting, oldest first; stops at the first without an answer. One at a time, also across tabs. */
export const sendQueuedCollections = (owner: string): Promise<SentCollection[]> => {
  const work = async () => {
    const sent: SentCollection[] = [];
    for (const entry of await queuedCollections(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result !== "refused") sent.push(result);
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-outbox-collections", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve([] as SentCollection[])))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

/** The person's queued collections, kept current (also what other tabs changed, when this one is looked at again). */
export const useQueuedCollections = (owner: string | null): QueuedCollection[] => {
  const [entries, setEntries] = useState<QueuedCollection[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedCollections(owner).then((list) => live && setEntries(list));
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
