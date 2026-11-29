import { useSyncExternalStore } from "react";
import axios from "axios";

/**
 * The installable app (backlog 9.1.3 step 2): registers the service worker (pwa/sw.js), offers to install, says when a
 * new version is ready and when the device is offline. Browsers allow service workers and installing only on https (or
 * localhost), so on plain http the app works as before, without them.
 */
export interface PwaState {
  /** The browser offers to install the app now. */
  canInstall: boolean;
  /** A newer version is ready; it takes over when the page is reloaded. */
  updateReady: boolean;
  /** The device has no network, or MyTrade can't be reached. */
  offline: boolean;
}

// Chrome's and Edge's install offer; not in TypeScript's DOM types
interface InstallOffer extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const CHECK_EVERY_MS = 60 * 60 * 1000;
const TRY_AGAIN_MS = 10 * 1000;

let state: PwaState = { canInstall: false, updateReady: false, offline: false };
const listeners = new Set<() => void>();
const update = (change: Partial<PwaState>) => {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
};

export const usePwa = (): PwaState =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => state);

let offer: InstallOffer | null = null;

/** Shows the browser's install dialog. It can be shown once per offer; the browser makes a new one if it's declined. */
export const installApp = async () => {
  const current = offer;
  if (!current) return;
  offer = null;
  update({ canInstall: false });
  await current.prompt();
};

let waiting: ServiceWorker | null = null;
let reloading = false;
// This page runs the newest version already
let newest = false;

/** Whether this page was loaded with the files of the given worker's version. */
const runs = (worker: ServiceWorker) =>
  new Promise<boolean>((resolve) => {
    const source = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.src ?? "";
    const script = source.slice(source.indexOf("/assets/") + 1);
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve(event.data === true);
    worker.postMessage({ type: "IS_THIS_VERSION", script }, [channel.port2]);
    // A worker from before this question existed doesn't answer
    window.setTimeout(() => resolve(false), 5000);
  });

/** Reloads into the new version. */
export const applyUpdate = () => {
  reloading = true;
  // Already taken over from another tab: this page only has to load again
  if (waiting && waiting.state === "installed") waiting.postMessage({ type: "SKIP_WAITING" });
  else window.location.reload();
};

const watch = (registration: ServiceWorkerRegistration) => {
  const ready = async (worker: ServiceWorker | null) => {
    // The very first install isn't a new version
    if (!worker || !navigator.serviceWorker.controller) return;
    waiting = worker;
    newest = await runs(worker);
    update({ updateReady: !newest });
  };
  void ready(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") void ready(worker);
    });
  });
  const check = () => {
    if (navigator.onLine) registration.update().catch(() => undefined);
  };
  window.setInterval(check, CHECK_EVERY_MS);
  // An installed app is often left open for days and only brought back to the front
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") check();
  });
};

// The files this page loaded before the worker was in charge, so they're there offline too
const keepLoaded = () => {
  const urls = performance.getEntriesByType("resource").map((entry) => entry.name).filter((url) => /\/(assets|images|fonts)\//.test(url));
  navigator.serviceWorker.controller?.postMessage({ type: "KEEP", urls: [...new Set(urls)] });
};

// Any answer will do; the service worker doesn't keep this file
const answers = async () => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TRY_AGAIN_MS);
  try {
    await fetch(`${import.meta.env.BASE_URL}manifest.webmanifest`, { method: "HEAD", cache: "no-store", signal: controller.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
};

let checking = false;
/** Offline until MyTrade answers: a phone can be on a network that leads nowhere. */
const checkConnection = async () => {
  if (checking) return;
  checking = true;
  while (!(navigator.onLine && (await answers()))) {
    update({ offline: true });
    await new Promise((resolve) => window.setTimeout(resolve, TRY_AGAIN_MS));
  }
  checking = false;
  update({ offline: false });
};

/** Once, before the first render (the install offer can come early). */
export const startPwa = () => {
  if (!navigator.onLine) void checkConnection();
  window.addEventListener("offline", () => void checkConnection());
  // A request that got no answer at all; one that was refused or cancelled says nothing about the connection
  axios.interceptors.response.use(undefined, (error) => {
    if (axios.isAxiosError(error) && !error.response && error.code !== "ERR_CANCELED") void checkConnection();
    return Promise.reject(error);
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    update({ canInstall: true });
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    update({ canInstall: false });
  });

  // The dev server has no service worker
  if (!import.meta.env.PROD || !window.isSecureContext || !("serviceWorker" in navigator)) return;
  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) {
      window.location.reload();
    } else if (!controlled || newest) {
      controlled = true;
      keepLoaded();
    } else {
      // Another tab reloaded into the new version: this one keeps what it's doing until the user reloads it
      update({ updateReady: true });
    }
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL, updateViaCache: "none" })
      .then(watch)
      .catch((error) => console.warn("The app can't be used offline: the service worker wasn't registered.", error));
  });
};
