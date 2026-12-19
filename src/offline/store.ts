/**
 * What the app keeps on the device to work without a connection (backlog 9.1.3 step 4): packs of reference data the
 * user asked to download ("Get ready for offline"), and goods receipts waiting to be sent. In IndexedDB, by key:
 *   pack:<tenant>:<user>:…    deleted at sign-out and after PACK_DAYS
 *   outbox:<tenant>:<user>:…  work not sent yet; kept until it's sent or discarded, also across a sign-out
 * The service worker keeps no data of the company's (pwa/sw.js); this is the only place that does.
 */
const DB = "mytrade-offline";
const STORE = "items";
const PACK_DAYS = 7;

let opening: Promise<IDBDatabase> | null = null;
const open = (): Promise<IDBDatabase> => {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      // Another tab wants to change or delete it
      request.result.onversionchange = () => {
        request.result.close();
        opening = null;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    opening = null;
    throw error;
  });
  return opening;
};

const run = async <T,>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = work(tx.objectStore(STORE));
    // Written only once the transaction is done, not when the request was accepted
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
};

export const getItem = async <T,>(key: string): Promise<T | null> => ((await run("readonly", (s) => s.get(key))) as T | undefined) ?? null;
// Not to be cleared when the device is short of space: a receipt not sent yet exists nowhere else. The browser may say
// no (an installed app is usually granted it); it needs https, like the rest of this
let asked = false;
const askToKeep = () => {
  if (asked) return;
  asked = true;
  navigator.storage?.persist?.().catch(() => undefined);
};

/** Rejects when the device wouldn't keep it (private window, no space). */
export const setItem = async (key: string, value: unknown): Promise<void> => {
  askToKeep();
  await run("readwrite", (s) => s.put(value, key));
};
export const removeItem = async (key: string): Promise<void> => {
  await run("readwrite", (s) => s.delete(key));
};
const range = (prefix: string) => IDBKeyRange.bound(prefix, `${prefix}\uffff`);
export const itemsUnder = async <T,>(prefix: string): Promise<T[]> => (await run("readonly", (s) => s.getAll(range(prefix)))) as T[];
/** The keys kept under a prefix (the Sync page lists the packs by name). */
export const keysUnder = async (prefix: string): Promise<string[]> => (await run("readonly", (s) => s.getAllKeys(range(prefix)))).map(String);

/** At sign-out: the downloaded data goes, work not sent yet stays (it's only shown to whoever made it). */
export const clearPacks = async (): Promise<void> => {
  try {
    if (typeof indexedDB === "undefined") return;
    await run("readwrite", (s) => s.delete(range("pack:")));
  } catch {
    // nothing is kept on this device
  }
};

export interface Pack<T> {
  /** When it was downloaded (device time, ms). */
  at: number;
  data: T;
}

export const savePack = async <T,>(owner: string, name: string, data: T): Promise<Pack<T>> => {
  const pack: Pack<T> = { at: Date.now(), data };
  await setItem(`pack:${owner}:${name}`, pack);
  return pack;
};

/** What was downloaded, or null: never, too long ago, or the device keeps nothing. */
export const readPack = async <T,>(owner: string, name: string): Promise<Pack<T> | null> => {
  try {
    const pack = await getItem<Pack<T>>(`pack:${owner}:${name}`);
    return pack && Date.now() - pack.at < PACK_DAYS * 24 * 60 * 60 * 1000 ? pack : null;
  } catch {
    return null;
  }
};

/** Whose data it is: a company's, one person's. */
export const offlineOwner = (tenant: string | null | undefined, userId: string) => `${tenant || "-"}:${userId || "-"}`;

/** No answer at all, or one from in front of the service (a proxy): not a refusal. */
export const noAnswer = (error: unknown): boolean => {
  const failure = error as { isAxiosError?: boolean; response?: { status: number } } | null;
  return !!failure?.isAxiosError && (!failure.response || [502, 503, 504].includes(failure.response.status));
};
