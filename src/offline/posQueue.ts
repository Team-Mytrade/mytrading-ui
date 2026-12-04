import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { noAnswer, itemsUnder, readPack, removeItem, savePack, setItem } from "./store";

/**
 * The till without a connection (backlog 9.3.8). The pack is what a till needs to sell: itself, its open shift, the
 * products at the walk-in customer's prices and the company's name for the receipt; no customers, costs or stock. A
 * sale made without a connection waits here under its own reference, so sent again after a lost answer it's the same
 * sale (PosService.sell).
 */
export interface PosPack<T, S, P, C> {
  till: T;
  shift: S;
  products: P[];
  terminals: C[];
  /** For the receipt. */
  company: unknown;
}
export interface QueuedSale {
  reference: string;
  owner: string;
  /** The number on the receipt. */
  number: string;
  tillId: number;
  currency: string;
  total: number;
  at: number;
  body: Record<string, unknown>;
  tries: number;
  /** Why the server refused it; it isn't sent again by itself. */
  refused: string | null;
}

const packName = (tillId: number) => `pos:${tillId}`;
export const savePosPack = <T, S, P, C>(owner: string, tillId: number, data: PosPack<T, S, P, C>) => savePack(owner, packName(tillId), data);
export const readPosPack = <T, S, P, C>(owner: string, tillId: number) => readPack<PosPack<T, S, P, C>>(owner, packName(tillId));

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());
const keyOf = (owner: string, reference: string) => `outbox:${owner}:pos:${reference}`;
// A sale sent again while the first is still being made answers 409 too; after this many it's a real refusal
const CONFLICT_TRIES = 4;

export const queuedSales = async (owner: string): Promise<QueuedSale[]> => {
  try {
    return (await itemsUnder<QueuedSale>(`outbox:${owner}:pos:`)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** Rejects when the device wouldn't keep it. */
export const queueSale = async (entry: Omit<QueuedSale, "tries" | "refused">): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: 0, refused: null } satisfies QueuedSale);
  changed();
};
export const discardSale = async (entry: QueuedSale): Promise<void> => {
  await removeItem(keyOf(entry.owner, entry.reference));
  changed();
};
export const retrySale = async (entry: QueuedSale): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: null });
  changed();
};

const sendOne = async (entry: QueuedSale): Promise<"sent" | "waiting" | "refused"> => {
  try {
    await axios.post("/v1/api/sales/pos/sales", entry.body, { quiet: true } as object);
    await discardSale(entry);
    return "sent";
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    // 401: the session has to be renewed first, the sale is fine
    const later = noAnswer(error) || status === 401 || status === 408 || status === 429 || status === 500
      || (status === 409 && entry.tries > 0 && entry.tries < CONFLICT_TRIES);
    await setItem(keyOf(entry.owner, entry.reference), later ? { ...entry, tries: entry.tries + 1 }
      : { ...entry, tries: entry.tries + 1, refused: apiError(error, t("It couldn't be saved.")) });
    changed();
    return later ? "waiting" : "refused";
  }
};

let sending: Promise<number> | null = null;
/** Sends what's waiting, oldest first; stops at the first without an answer. How many went. One at a time, also across tabs. */
export const sendQueuedSales = (owner: string): Promise<number> => {
  const work = async () => {
    let sent = 0;
    for (const entry of await queuedSales(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result === "sent") sent += 1;
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-pos-outbox", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve(0)))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

/** The person's sales not sent yet, kept current. */
export const useQueuedSales = (owner: string | null): QueuedSale[] => {
  const [entries, setEntries] = useState<QueuedSale[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedSales(owner).then((list) => live && setEntries(list));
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
