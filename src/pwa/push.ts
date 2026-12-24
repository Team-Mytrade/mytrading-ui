import axios, { AxiosRequestConfig } from "axios";
import { NOTIFICATIONS_CHANGED } from "../notifications/notificationsApi";
import { TENANT_HEADER, decodeAccess, getSelectedTenant } from "../access/access";
import { t } from "../i18n/i18n";

/**
 * Phone notifications (backlog 8.6.3 step 2): each person turns them on for the phone or browser in hand; pwa/sw.js
 * shows what the server sends. They need the service worker, so https and the published app.
 *
 * They follow whoever is signed in here. Signing out turns them off, signing in again as the same person turns them
 * back on, and another person signing in on this device never gets the first one's.
 */
const API = "/v1/api/eventnotify/push";
const QUIET = { quiet: true } as AxiosRequestConfig;
const STORED = "mytrade.push";
const WORKER_WAIT_MS = 5000;

export interface PushDevice { id: number; device?: string | null; key: string; added?: string | null; lastSentAt?: string | null }
export interface PushStatus {
  /** The server has its push keys. */
  available: boolean;
  publicKey?: string | null;
  /** The company's Phone notifications channel is on, and the kinds of alert it carries. */
  channelOn: boolean;
  kinds: string[];
  problem?: string | null;
  devices: PushDevice[];
}

/** Why this device can't have them. */
export type PushObstacle = "insecure" | "iphone" | "unsupported" | "blocked" | "noWorker";

// Whose notifications come to this device, and the address the server has for it; none after signing out
interface Stored { owner: string; endpoint: string | null }

const read = (): Stored | null => {
  try {
    const stored = JSON.parse(localStorage.getItem(STORED) || "null");
    return stored && typeof stored.owner === "string" ? stored : null;
  } catch {
    return null;
  }
};
const write = (stored: Stored | null) => {
  try {
    if (stored) localStorage.setItem(STORED, JSON.stringify(stored));
    else localStorage.removeItem(STORED);
  } catch {
    // Storage switched off: the browser and the server still know
  }
};

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** Opened from its icon, not in a browser tab. */
const installed = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export const pushObstacle = (): PushObstacle | null => {
  if (!window.isSecureContext) return "insecure";
  const able = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!able) return isApple() && !installed() ? "iphone" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  // The dev server has no service worker
  return import.meta.env.PROD ? null : "noWorker";
};

const worker = (): Promise<ServiceWorkerRegistration | null> =>
  pushObstacle() === null || pushObstacle() === "blocked"
    ? Promise.race([navigator.serviceWorker.ready, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), WORKER_WAIT_MS))])
    : Promise.resolve(null);

const bytes = (base64url: string) => {
  const text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
};
const sameKey = (subscription: PushSubscription, publicKey: string) => {
  const used = subscription.options.applicationServerKey;
  const wanted = bytes(publicKey);
  return !!used && used.byteLength === wanted.length && new Uint8Array(used).every((b, i) => b === wanted[i]);
};
// As the server names this browser in the person's list
const keyOf = async (endpoint: string) => {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
};

/** "Chrome on Android", for the person's own list of devices. */
export const deviceName = (agent: string = navigator.userAgent): string => {
  const browser = /EdgA?\/|EdgiOS\//.test(agent) ? "Edge" : /OPR\//.test(agent) ? "Opera" : /SamsungBrowser\//.test(agent) ? "Samsung Internet"
    : /Firefox\/|FxiOS\//.test(agent) ? "Firefox" : /Chrome\/|CriOS\//.test(agent) ? "Chrome" : /Safari\//.test(agent) || isApple() ? "Safari" : "Browser";
  const system = /iPhone/.test(agent) ? "iPhone" : /iPad/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) ? "iPad"
    : /Android/.test(agent) ? "Android" : /Windows/.test(agent) ? "Windows" : /Macintosh/.test(agent) ? "Mac" : /Linux/.test(agent) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
};

export const pushStatus = () => axios.get<PushStatus>(API).then((r) => r.data);

const register = async (registration: ServiceWorkerRegistration, publicKey: string, owner: string): Promise<PushStatus> => {
  let subscription = await registration.pushManager.getSubscription();
  if (subscription && !sameKey(subscription, publicKey)) {
    // Made with keys the server no longer has
    await subscription.unsubscribe();
    subscription = null;
  }
  if (!subscription) {
    try {
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(publicKey) });
    } catch (err) {
      console.warn("The browser gave no push address.", err);
      throw new Error(t("This browser couldn't get an address for notifications. Check that it may use its push service, or try another browser."));
    }
  }
  const { endpoint, keys } = subscription.toJSON();
  const res = await axios.post<PushStatus>(`${API}/subscriptions`, { endpoint, keys, device: deviceName() }, QUIET);
  write({ owner, endpoint: subscription.endpoint });
  return res.data;
};

/** Asks the person (the browser's own question) and turns notifications on here. Call it from a tap: browsers insist. */
export const turnOnPush = async (publicKey: string, owner: string): Promise<PushStatus> => {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error(t("Notifications weren't allowed, so nothing was turned on."));
  const registration = await worker();
  if (!registration) throw new Error(t("The app isn't ready on this device yet. Reload the page and try again."));
  return register(registration, publicKey, owner);
};

const unsubscribeHere = async () => {
  const registration = await worker();
  const subscription = await registration?.pushManager.getSubscription();
  await subscription?.unsubscribe();
};

export const turnOffPush = async (): Promise<PushStatus> => {
  const registration = await worker();
  const subscription = await registration?.pushManager.getSubscription();
  const endpoint = subscription?.endpoint ?? read()?.endpoint;
  write(null);
  await subscription?.unsubscribe();
  return endpoint ? (await axios.post<PushStatus>(`${API}/subscriptions/forget`, { endpoint }, QUIET)).data : pushStatus();
};

export const removePushDevice = (id: number) => axios.delete<PushStatus>(`${API}/subscriptions/${id}`, QUIET).then((r) => r.data);
export const testPush = () => axios.post<{ sent: boolean; detail?: string | null }>(`${API}/test`, null, QUIET).then((r) => r.data);

/** The person's device in the list that is this one; null when notifications are off here. */
export const pushHere = async (status: PushStatus): Promise<PushDevice | null> => {
  if (pushObstacle()) return null;
  const subscription = await (await worker())?.pushManager.getSubscription();
  if (!subscription) return null;
  const key = await keyOf(subscription.endpoint);
  return status.devices.find((device) => device.key === key) ?? null;
};

let keeping: Promise<void> = Promise.resolve();
/** What is going on when the app starts has finished (so the page doesn't show what is about to change). */
export const pushSettled = () => keeping;

const keep = async (owner: string | null) => {
  const stored = read();
  if (!stored || pushObstacle() === "noWorker") return;
  if (!owner) {
    // Signed out, but the page closed before the browser had let go
    if (!stored.endpoint) await unsubscribeHere();
    return;
  }
  if (stored.owner !== owner) {
    write(null);
    await unsubscribeHere();
    return;
  }
  if (pushObstacle() || Notification.permission !== "granted") return;
  const registration = await worker();
  if (!registration) return;
  const status = await pushStatus();
  if (!status.available || !status.publicKey) return;
  const subscription = await registration.pushManager.getSubscription();
  if (subscription && stored.endpoint === subscription.endpoint && sameKey(subscription, status.publicKey)) {
    const key = await keyOf(subscription.endpoint);
    if (status.devices.some((device) => device.key === key)) return;
    // Taken off the list from another device: it stays off
    write(null);
    await subscription.unsubscribe();
    return;
  }
  // Signed in again, or the browser changed its address or the server its keys
  await register(registration, status.publicKey, owner);
};

/** When the app opens and whenever someone signs in or out; owner is the signed-in user's id, null for nobody. */
export const keepPush = (owner: string | null) => {
  keeping = keeping.then(() => keep(owner)).catch((err) => console.warn("Phone notifications couldn't be checked.", err));
  return keeping;
};

/**
 * Signing out: no more alerts on this device. Called while the token is still there; send is the page's own fetch,
 * without the app's sign-in handling. What the closing page doesn't finish, keepPush does when the app opens again.
 */
export const pushSignedOut = (send: typeof fetch) => {
  const stored = read();
  if (!stored?.endpoint) return;
  write({ owner: stored.owner, endpoint: null });
  const token = localStorage.getItem("accessToken");
  if (token) {
    const tenant = decodeAccess(token).superAdmin ? getSelectedTenant() : null;
    void send(`${API}/subscriptions/forget`, {
      method: "POST", keepalive: true,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(tenant ? { [TENANT_HEADER]: tenant } : {}) },
      body: JSON.stringify({ endpoint: stored.endpoint }),
    }).catch(() => undefined);
  }
  // In turn: someone signing in straight after must not take over the address that is about to go
  keeping = keeping.then(unsubscribeHere).catch(() => undefined);
};

/** Tapped notifications: the installed app opens the page itself; in a browser a tab of its own does (pwa/sw.js). */
export const onPushOpened = (open: (path: string) => void) => {
  if (!("serviceWorker" in navigator)) return () => undefined;
  const listener = (event: MessageEvent) => {
    const message = event.data || {};
    // Something new under the bell
    if (message.type === "PUSHED") window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
    if (message.type === "OPEN_PATH" && typeof message.path === "string" && message.path.startsWith("/")) {
      const mine = installed();
      event.ports[0]?.postMessage(mine);
      if (mine) open(message.path);
    }
  };
  navigator.serviceWorker.addEventListener("message", listener);
  return () => navigator.serviceWorker.removeEventListener("message", listener);
};
