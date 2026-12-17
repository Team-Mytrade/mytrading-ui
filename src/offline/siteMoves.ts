import { useEffect, useState } from "react";
import axios from "axios";
import { apiError } from "../utils/apiError";
import { t } from "../i18n/i18n";
import { fetchOnHand, fetchProducts, fetchWarehouses, PackOnHand, PackProduct, PackWarehouse } from "./packs";
import { itemsUnder, noAnswer, readPack, removeItem, savePack, setItem } from "./store";

/**
 * Site moves (backlog 10.15 LEAD-13 step 1): stock issued to a project, returned from site or moved to another store,
 * made on the phone with or without a connection. Each has its own reference: sent again after a lost answer, the server
 * gives back the move it kept (SiteMoveService). What's queued is never changed; one the server refuses can be sent
 * again, opened again or discarded. A move whose stock couldn't all go is kept by the server and marked to check: it is
 * not refused.
 */

export type MoveKind = "ISSUE" | "RETURN" | "TRANSFER";

export interface SiteCostCode { id: number; code: string; name: string; category?: string | null; costCentreId: number }
export interface SiteProject { id: number; code: string; name: string; site?: string | null; warehouseIds: number[]; costCodes: SiteCostCode[] }

export interface SitePack {
  products: PackProduct[];
  warehouses: PackWarehouse[];
  projects: SiteProject[];
  /** Per store (warehouse id): what was on hand when downloaded. */
  onHand: Record<number, Record<number, PackOnHand>>;
}

export interface MoveLine { productId: number; quantity: number; onHandSeen: number | null }
export interface MoveBody {
  kind: MoveKind;
  warehouseId: number;
  toWarehouseId: number | null;
  costCentreId: number | null;
  costCode: string | null;
  madeAt: string;
  note: string | null;
  lines: MoveLine[];
}
export interface QueuedMove {
  reference: string;
  owner: string;
  /** For the list: "Tower site store → TWR / Concrete". */
  title: string;
  at: number;
  body: MoveBody;
  tries: number;
  refused: string | null;
}
export interface SentMove {
  moveNumber: string;
  title: string;
  /** Lines whose stock couldn't go: kept, to check. */
  toCheck: number;
}

/** A pack older than this must be downloaded again before moving stock from it. */
export const MOVE_PACK_DAYS = 3;

const PACK = "site-moves";
const keyOf = (owner: string, reference: string) => `outbox:${owner}:move:${reference}`;
const CONFLICT_TRIES = 3;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export const fetchSiteProjects = async (): Promise<SiteProject[]> => {
  try {
    const { data } = await axios.get<SiteProject[]>("/v1/api/invoice/projects/site-stores", { quiet: true } as object);
    return Array.isArray(data) ? data : [];
  } catch (error) {
    // No projects module for this person or company: transfers still work
    if (axios.isAxiosError(error) && (error.response?.status === 403 || error.response?.status === 404)) return [];
    throw error;
  }
};

/** Everything for the stores the person works from: their stock is downloaded for each one asked. */
export const fetchSitePack = async (storeIds: number[]): Promise<SitePack> => {
  const [products, warehouses, projects] = await Promise.all([fetchProducts(), fetchWarehouses(), fetchSiteProjects()]);
  const onHand: SitePack["onHand"] = {};
  for (const id of storeIds) {
    onHand[id] = Object.fromEntries((await fetchOnHand(id)).map((r) => [r.productId, r]));
  }
  return { products: products.filter((p) => !p.batchTracking && !p.serialTracking), warehouses, projects, onHand };
};
export const readSitePack = (owner: string) => readPack<SitePack>(owner, PACK);
export const saveSitePack = (owner: string, data: SitePack) => savePack(owner, PACK, data);
export const packTooOld = (at: number) => Date.now() - at > MOVE_PACK_DAYS * 24 * 60 * 60 * 1000;

/** The projects a store serves: its own project when it is a site store, else every project. */
export const projectsFor = (pack: SitePack, storeId: number): SiteProject[] => {
  const own = pack.projects.filter((p) => p.warehouseIds.includes(storeId));
  return own.length ? own : pack.projects;
};

/** On hand as downloaded, less what this phone has moved out since and not sent, plus what came in. */
export const onHandNow = (pack: SitePack, storeId: number, productId: number, queued: QueuedMove[]): number | null => {
  const row = pack.onHand[storeId]?.[productId];
  if (!row) return pack.onHand[storeId] ? 0 : null;
  let qty = Number(row.onHand) - Number(row.reserved ?? 0);
  for (const q of queued) {
    if (q.refused) continue;
    for (const l of q.body.lines) {
      if (l.productId !== productId) continue;
      if (q.body.warehouseId === storeId) qty += q.body.kind === "RETURN" ? l.quantity : -l.quantity;
      else if (q.body.kind === "TRANSFER" && q.body.toWarehouseId === storeId) qty += l.quantity;
    }
  }
  return qty;
};

export const queuedMoves = async (owner: string): Promise<QueuedMove[]> => {
  try {
    return (await itemsUnder<QueuedMove>(`outbox:${owner}:move:`)).sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** Rejects when the device wouldn't keep it. */
export const queueMove = async (entry: Omit<QueuedMove, "tries" | "refused">): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, tries: 0, refused: null } satisfies QueuedMove);
  changed();
};

export const discardMove = async (entry: QueuedMove): Promise<void> => {
  await removeItem(keyOf(entry.owner, entry.reference));
  changed();
};

/** A refused move is sent again as it was (what was in the way has been put right). */
export const retryMove = async (entry: QueuedMove): Promise<void> => {
  await setItem(keyOf(entry.owner, entry.reference), { ...entry, refused: null });
  changed();
};

const sendOne = async (entry: QueuedMove): Promise<SentMove | "waiting" | "refused"> => {
  try {
    const { data } = await axios.post<{ moveNumber: string; lines?: { movementId?: number | null }[] }>("/v1/api/inventory/site-moves",
      { ...entry.body, clientReference: entry.reference }, { quiet: true } as object);
    await discardMove(entry);
    return { moveNumber: data.moveNumber, title: entry.title, toCheck: (data.lines ?? []).filter((l) => l.movementId == null).length };
  } catch (error) {
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    // 401: the session has to be renewed first; 500 / 503: the service is having trouble, the move is fine
    const later = noAnswer(error) || status === 401 || status === 408 || status === 429 || status === 500 || status === 503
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

let sending: Promise<SentMove[]> | null = null;
/** Sends what's waiting, oldest first; stops at the first without an answer. One at a time, also across tabs. */
export const sendQueuedMoves = (owner: string): Promise<SentMove[]> => {
  const work = async () => {
    const sent: SentMove[] = [];
    for (const entry of await queuedMoves(owner)) {
      if (entry.refused) continue;
      const result = await sendOne(entry);
      if (result === "waiting") break;
      if (result !== "refused") sent.push(result);
    }
    return sent;
  };
  sending ??= (navigator.locks
    ? navigator.locks.request("mytrade-outbox-moves", { ifAvailable: true }, (lock) => (lock ? work() : Promise.resolve([] as SentMove[])))
    : work()).finally(() => {
    sending = null;
  });
  return sending;
};

/** The person's queued moves, kept current (also what other tabs changed, when this one is looked at again). */
export const useQueuedMoves = (owner: string | null): QueuedMove[] => {
  const [entries, setEntries] = useState<QueuedMove[]>([]);
  useEffect(() => {
    if (!owner) {
      setEntries([]);
      return;
    }
    let live = true;
    const load = () => void queuedMoves(owner).then((list) => live && setEntries(list));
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
