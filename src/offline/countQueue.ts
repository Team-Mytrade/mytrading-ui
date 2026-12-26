import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { fetchProducts, fetchWarehouses } from "./packs";
import { itemsUnder, noAnswer, readPack, removeItem, savePack, setItem } from "./store";

/**
 * Cycle counts without a connection (INV-2, backlog 9.3.13 step 3): a warehouse's newest count list downloaded to the
 * device, and what was counted on it kept until it is sent. Each count has its own reference (sent again after a lost
 * answer it is the one the server kept) and says how long ago it was taken: the server refuses it when the item's stock
 * moved in between, and it is counted again.
 */
export interface CountBody { counted: number | null; serials: string[] | null; note: string | null }
export interface QueuedCount {
  reference: string;
  owner: string;
  /** For the list: "WH-1 · Bolt M8 · 98". */
  title: string;
  at: number;
  listId: number;
  itemId: number;
  body: CountBody;
  tries: number;
  refused: string | null;
}
/** L: the page's lists and the newest one's items, without what the books say. */
export interface CountPack<L, D> { lists: L[]; detail: D | null }

const packName = (warehouseId: number) => `cycle-count:${warehouseId}`;
const prefixOf = (owner: string) => `outbox:${owner}:cyclecount:`;
const keyOf = (entry: { owner: string; reference: string }) => `${prefixOf(entry.owner)}${entry.reference}`;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const readCountPack = <L, D>(owner: string, warehouseId: number) => readPack<CountPack<L, D>>(owner, packName(warehouseId));
export const saveCountPack = <L, D>(owner: string, warehouseId: number, data: CountPack<L, D>) => savePack(owner, packName(warehouseId), data);
/** The products and warehouses too, shared with Stock Count. */
export const downloadCountPack = async <L, D>(owner: string, warehouseId: number, data: CountPack<L, D>) => {
  const [products, warehouses] = await Promise.all([fetchProducts(), fetchWarehouses()]);
  await savePack(owner, "products", products);
  await savePack(owner, "warehouses", warehouses);
  return saveCountPack(owner, warehouseId, data);
};

export const queuedCounts = async (owner: string): Promise<QueuedCount[]> => {
  try {
    return (await itemsUnder<QueuedCount>(prefixOf(owner))).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

export const discardCount = async (entry: QueuedCount): Promise<void> => {
  await removeItem(keyOf(entry));
  changed();
};

/** What waits of an item is over once it is counted again. */
export const forgetItem = async (owner: string, itemId: number, except?: string): Promise<void> => {
  for (const entry of await queuedCounts(owner)) {
    if (entry.itemId === itemId && entry.reference !== except) await removeItem(keyOf(entry));
  }
  changed();
};

/** Rejects when the device wouldn't keep it. */
export const queueCount = async (entry: Omit<QueuedCount, "tries" | "refused">, tries: number): Promise<void> => {
  await setItem(keyOf(entry), { ...entry, tries, refused: null } satisfies QueuedCount);
  await forgetItem(entry.owner, entry.itemId, entry.reference);
};

/** A refused count is sent again as it was. */
export const retryCount = async (entry: QueuedCount): Promise<void> => {
  await setItem(keyOf(entry), { ...entry, refused: null });
  changed();
};

/** Counted just now, or a while ago. */
export const postCount = <R,>(listId: number, itemId: number, body: CountBody, reference: string, at?: number) =>
  axios.post<R>(`/v1/api/inventory/cycle-counts/${listId}/items/${itemId}/count`,
    { ...body, clientReference: reference, secondsAgo: at == null ? null : Math.max(1, Math.round((Date.now() - at) / 1000)) }, { quiet: true } as object);

const sendOne = async (entry: QueuedCount): Promise<"sent" | "waiting" | "refused"> => {
  try {
    await postCount(entry.listId, entry.itemId, entry.body, entry.reference, entry.at);
    await discardCount(entry);
    return "sent";
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    // 401: the session has to be renewed first; 5xx: trouble, not the count
    const later = noAnswer(error) || status === undefined || status === 401 || status === 408 || status === 429 || status >= 500;
    // Counted again meanwhile: that one waits instead of this
    if (!(await queuedCounts(entry.owner)).some((q) => q.reference === entry.reference)) return "refused";
    await setItem(keyOf(entry), later ? { ...entry, tries: entry.tries + 1 } : { ...entry, refused: apiError(error, t("It couldn't be saved.")) });
    changed();
    return later ? "waiting" : "refused";
  }
};

let sending: Promise<number> | null = null;
/** Sends what's waiting, oldest first; stops at the first without an answer. One at a time, also across tabs. How many went. */
export const sendQueuedCounts = (owner: string): Promise<number> => {
  const work = async () => {
    let sent = 0;
    for (const entry of await queuedCounts(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result === "sent") sent++;
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-outbox-counts", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve(0)))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

/** The person's counts not sent yet, kept current (also what other tabs changed, when this one is looked at again). */
export const useQueuedCounts = (owner: string | null): QueuedCount[] => {
  const [entries, setEntries] = useState<QueuedCount[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedCounts(owner).then((list) => live && setEntries(list));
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
