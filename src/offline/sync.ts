import { useEffect, useState } from "react";
import axios from "axios";
import { Queued, queuedReceipts, retryReceipt, sendQueued, useQueuedReceipts } from "./outbox";
import { QueuedSale, queuedSales, retrySale, sendQueuedSales, useQueuedSales } from "./posQueue";
import { QueuedMove, queuedMoves, retryMove, sendQueuedMoves, useQueuedMoves } from "./siteMoves";
import { QueuedPunch, queuedPunches, retryPunch, sendQueuedPunches, useQueuedPunches } from "./punchQueue";
import { QueuedCollection, queuedCollections, retryCollection, sendQueuedCollections, useQueuedCollections } from "./vanCollect";
import { QueuedCount, queuedCounts, retryCount, sendQueuedCounts, useQueuedCounts } from "./countQueue";
import { getItem, keysUnder, Pack } from "./store";
import { newReference, readStored, writeStored } from "./sendOnce";

/**
 * Everything this device keeps to send, together (backlog 10.15 LEAD-13 step 2): goods receipts (Receive Goods), counter
 * sales (the till), site moves (Site Store), punches taken offline (LEAD-14), and Rep Mode's orders and collections whose answer was lost. Each kind
 * keeps its own queue and page; this only reads them, sends them all, and tells the server how much is left, so
 * administrators see devices that haven't been in reach.
 */

export type SyncKind = "receipts" | "sales" | "moves" | "rep" | "punches" | "collections" | "counts";

export interface SyncItem {
  kind: SyncKind;
  reference: string;
  title: string;
  at: number;
  /** Sent without an answer this many times. */
  tries: number;
  refused: string | null;
}

/** Where each kind is changed or discarded. */
export const SYNC_PAGES: Record<SyncKind, string> = {
  receipts: "/purchase-service/receive",
  sales: "/sales-pos",
  moves: "/site-moves",
  rep: "/sales-rep",
  punches: "/att_punch",
  collections: "/van-collect",
  counts: "/cycle-counts",
};

const DEVICE_KEY = "mytrade-device-id";
const sentKey = (owner: string) => `sync:${owner}:last-sent`;
const reportedKey = (owner: string) => `sync:${owner}:reported`;

/** This browser's own id, made once. */
export const deviceId = (): string => {
  const known = readStored<string>(DEVICE_KEY);
  if (known) return known;
  const made = newReference();
  writeStored(DEVICE_KEY, made);
  return made;
};

/** "Chrome on Android": enough for an administrator to know which device. */
export const deviceName = (): string => {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox"
    : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const system = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac"
    : /Linux/.test(ua) ? "Linux" : "";
  const installed = window.matchMedia?.("(display-mode: standalone)").matches ? " (installed app)" : "";
  return `${browser}${system ? ` on ${system}` : ""}${installed}`;
};

export const lastSentAt = (owner: string): number | null => readStored<number>(sentKey(owner));

const fromReceipt = (q: Queued): SyncItem => ({ kind: "receipts", reference: q.reference, title: `${q.poNumber} · ${q.vendorName}`, at: q.at, tries: q.tries, refused: q.refused });
const fromSale = (q: QueuedSale): SyncItem => ({ kind: "sales", reference: q.reference, title: `${q.number} · ${q.currency} ${q.total}`, at: q.at, tries: q.tries, refused: q.refused });
const fromMove = (q: QueuedMove): SyncItem => ({ kind: "moves", reference: q.reference, title: q.title, at: q.at, tries: q.tries, refused: q.refused });
// LEAD-14: punches taken without signal
const fromPunch = (q: QueuedPunch): SyncItem => ({
  kind: "punches", reference: q.reference, title: `${q.body.punchType === "IN" ? "Check-in" : "Check-out"}${q.crew ? ` · ${q.crew.name}` : ""}`,
  at: q.at, tries: q.tries, refused: q.refused,
});

// LEAD-13 step 3: money a van's rep took offline
const fromCollection = (q: QueuedCollection): SyncItem => ({ kind: "collections", reference: q.reference, title: q.title, at: q.at, tries: q.tries, refused: q.refused });

// INV-2 step 3: items counted on a cycle count list
const fromCount = (q: QueuedCount): SyncItem => ({ kind: "counts", reference: q.reference, title: q.title, at: q.at, tries: q.tries, refused: q.refused });

/** Rep Mode's orders and collections sent without an answer: kept in this browser until Rep Mode settles them. */
export const repUnsure = (tenant: string, userId: string): SyncItem[] => {
  const out: SyncItem[] = [];
  for (const kind of ["order-sent", "receipt-sent"] as const) {
    const prefix = `rep:${tenant}:${userId}:${kind}:`;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
      out.push({
        kind: "rep", reference: key, title: kind === "order-sent" ? "Order" : "Collection", at: 0, tries: 1, refused: null,
      });
    }
  }
  return out;
};

/** Everything this device keeps to send for the person, read now. */
export const syncItemsNow = async (owner: string, tenant: string, userId: string): Promise<SyncItem[]> => {
  const [receipts, sales, moves, punches, collections] = await Promise.all([queuedReceipts(owner), queuedSales(owner), queuedMoves(owner),
    queuedPunches(owner), queuedCollections(owner)]);
  return [...receipts.map(fromReceipt), ...sales.map(fromSale), ...moves.map(fromMove), ...punches.map(fromPunch), ...collections.map(fromCollection),
    ...(await queuedCounts(owner)).map(fromCount), ...repUnsure(tenant, userId)];
};

/** Everything this device keeps to send for the person, kept current. */
export const useSyncItems = (owner: string | null, tenant: string, userId: string): SyncItem[] => {
  const receipts = useQueuedReceipts(owner);
  const sales = useQueuedSales(owner);
  const moves = useQueuedMoves(owner);
  const punches = useQueuedPunches(owner);
  const collections = useQueuedCollections(owner);
  const counts = useQueuedCounts(owner);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    window.addEventListener("focus", again);
    window.addEventListener("storage", again);
    return () => {
      window.removeEventListener("focus", again);
      window.removeEventListener("storage", again);
    };
  }, []);
  const rep = owner && tenant && userId ? repUnsure(tenant, userId) : [];
  void tick;
  return [...receipts.map(fromReceipt), ...sales.map(fromSale), ...moves.map(fromMove), ...punches.map(fromPunch), ...collections.map(fromCollection), ...counts.map(fromCount), ...rep];
};

export interface PackInfo { name: string; at: number }

/** What was downloaded for offline, by name ("receive", "site-moves", "pos:3", …) and when. */
export const packsOf = async (owner: string): Promise<PackInfo[]> => {
  try {
    const prefix = `pack:${owner}:`;
    const keys = await keysUnder(prefix);
    const out: PackInfo[] = [];
    for (const key of keys) {
      const pack = await getItem<Pack<unknown>>(key);
      if (pack) out.push({ name: key.slice(prefix.length), at: pack.at });
    }
    return out.sort((a, b) => a.at - b.at);
  } catch {
    return [];
  }
};

/** A refused item is sent again as it was (its own page changes or discards it). */
export const retryItem = async (owner: string, item: SyncItem): Promise<void> => {
  if (item.kind === "receipts") {
    const entry = (await queuedReceipts(owner)).find((q) => q.reference === item.reference);
    if (entry) await retryReceipt(entry);
  } else if (item.kind === "sales") {
    const entry = (await queuedSales(owner)).find((q) => q.reference === item.reference);
    if (entry) await retrySale(entry);
  } else if (item.kind === "moves") {
    const entry = (await queuedMoves(owner)).find((q) => q.reference === item.reference);
    if (entry) await retryMove(entry);
  } else if (item.kind === "punches") {
    const entry = (await queuedPunches(owner)).find((q) => q.reference === item.reference);
    if (entry) await retryPunch(entry);
  } else if (item.kind === "collections") {
    const entry = (await queuedCollections(owner)).find((q) => q.reference === item.reference);
    if (entry) await retryCollection(entry);
  } else if (item.kind === "counts") {
    const entry = (await queuedCounts(owner)).find((q) => q.reference === item.reference);
    if (entry) await retryCount(entry);
  }
};

/** Sends every queue (each one at a time and only once across tabs); remembers when something went. */
export const sendEverything = async (owner: string): Promise<number> => {
  const results = await Promise.allSettled([sendQueued(owner), sendQueuedSales(owner), sendQueuedMoves(owner), sendQueuedPunches(owner), sendQueuedCollections(owner), sendQueuedCounts(owner)]);
  const sent = results.reduce((n, r) => n + (r.status === "fulfilled" ? (Array.isArray(r.value) ? r.value.length : Number(r.value) || 0) : 0), 0);
  if (sent > 0) writeStored(sentKey(owner), Date.now());
  return sent;
};

/**
 * Tells the server how much this device still has to send, when it ever worked offline (something queued, downloaded
 * or reported before); other devices say nothing. A failure is quiet: it says so again next time.
 */
export const reportDevice = async (owner: string, items: SyncItem[], hasPacks: boolean): Promise<boolean> => {
  const known = !!readStored<boolean>(reportedKey(owner));
  if (!known && items.length === 0 && !hasPacks) return false;
  const waiting = items.filter((i) => !i.refused);
  const oldest = items.filter((i) => i.at > 0).reduce<number | null>((m, i) => (m == null || i.at < m ? i.at : m), null);
  const sent = lastSentAt(owner);
  try {
    await axios.post("/v1/api/user/devices/sync", {
      deviceId: deviceId(), deviceName: deviceName(), waiting: waiting.length, refused: items.length - waiting.length,
      oldestWaitingAt: oldest ? new Date(oldest).toISOString() : null, lastSentAt: sent ? new Date(sent).toISOString() : null,
    }, { quiet: true } as object);
    writeStored(reportedKey(owner), true);
    return true;
  } catch {
    return false;
  }
};
