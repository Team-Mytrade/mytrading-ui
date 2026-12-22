/*
 * The installed app's service worker (backlog 9.1.3 step 2). vite.config.ts writes it into the build as sw.js, with the
 * build's id and file names in place of the __…__ marks; the dev server has none.
 *
 * It keeps the app's own files only. Anything under /v1/api goes straight to the network and is never stored: nothing
 * old shown as if it were current. (What the user downloads to work offline is kept apart, in src/offline/store.ts.)
 *
 * The start page, the pages that work offline and the files they need (CORE) are stored together when a version installs, and the stored start page
 * is never replaced on its own, so offline always opens a matching set. A new version waits until the user reloads
 * (src/pwa/pwa.ts), since open pages still need the files they were built with.
 */
const BASE = "__BASE__";
const CORE = __CORE__;
const FILES = new Set(__FILES__);
const PREFIX = "mytrade-app-";
const CACHE = PREFIX + "__BUILD__";
const START = BASE;
// A connection that hangs is no better than none once there's a stored copy
const NAVIGATION_TIMEOUT_MS = 10000;

const isHtml = (response) => (response.headers.get("Content-Type") || "").includes("text/html");
// A server that answers a missing file with the start page must not have that page stored as a script or an image
const storable = (response) => response.ok && response.type === "basic" && !response.redirected && !isHtml(response);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const start = await fetch(START, { cache: "reload" });
    // Not a sign-in page of the network (a hotel's, say) or an error page
    if (!start.ok || start.redirected || !isHtml(start) || !(await start.clone().text()).includes('id="root"')) {
      throw new Error("The start page couldn't be stored");
    }
    await cache.put(START, start);
    for (const path of CORE) {
      const response = await fetch(BASE + path, { cache: "reload" });
      if (!storable(response)) throw new Error(path + " couldn't be stored");
      await cache.put(BASE + path, response);
    }
    // Files unchanged since the version before (their names carry their contents) needn't be fetched again, and pictures
    for (const name of await caches.keys()) {
      if (!name.startsWith(PREFIX) || name === CACHE) continue;
      const old = await caches.open(name);
      for (const request of await old.keys()) {
        const url = new URL(request.url);
        if (!(isAsset(url) ? FILES.has(url.pathname.slice(BASE.length)) : isPicture(url)) || (await cache.match(request))) continue;
        const kept = await old.match(request);
        if (kept) await cache.put(request, kept);
      }
    }
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const message = event.data || {};
  if (message.type === "SKIP_WAITING") self.skipWaiting();
  // A page loaded after the new version was put in place runs it already. The worker then takes over without asking,
  // unless other windows are open that may still need the version before.
  if (message.type === "IS_THIS_VERSION") {
    event.waitUntil((async () => {
      const same = CORE.includes(message.script);
      event.ports[0].postMessage(same);
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      if (same && windows.length <= 1) await self.skipWaiting();
    })());
  }
  // What the first visit loaded before this worker was in charge
  if (message.type === "KEEP" && Array.isArray(message.urls)) {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      for (const address of message.urls) {
        const url = new URL(address, self.location.origin);
        if (!(isAsset(url) || isPicture(url)) || (await cache.match(url.href))) continue;
        const response = await fetch(url.href).catch(() => null);
        if (response && storable(response)) await cache.put(url.href, response);
      }
    })());
  }
});

/*
 * Phone notifications (backlog 8.6.3 step 2): the server sends { title, body, path, tag, priority, company } to the
 * devices where a person turned them on (src/pwa/push.ts). If the browser changes its address for them, the app tells the
 * server when it is next opened: only the page knows who is signed in.
 */
self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = (event.data && event.data.json()) || {};
  } catch {
    // Not one of ours; browsers want something shown for every message all the same
  }
  event.waitUntil((async () => {
    await self.registration.showNotification(String(message.title || "MyTrade"), {
      body: message.body ? String(message.body) : undefined,
      // The same alert again (a reminder, a change) takes the place of the one before, and sounds again
      ...(message.tag ? { tag: String(message.tag), renotify: true } : {}),
      icon: BASE + "images/icons/icon-192.png",
      badge: BASE + "images/icons/badge-96.png",
      requireInteraction: message.priority === "HIGH",
      data: { path: typeof message.path === "string" ? message.path : "/" },
    });
    // The bell in open windows
    const windows = await self.clients.matchAll({ type: "window" });
    windows.forEach((window) => window.postMessage({ type: "PUSHED" }));
  })());
});

// Whether the page opens the path itself; a page from before this question, or one asleep, doesn't answer
const opens = (window, path) =>
  new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event) => resolve(event.data === true);
    setTimeout(() => resolve(false), 1000);
    window.postMessage({ type: "OPEN_PATH", path }, [channel.port2]);
  });

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let path = String((event.notification.data || {}).path || "/").replace(/^\/+/, "");
  let url = new URL(BASE + path, self.location.origin);
  // Pages of the app only
  if (!inApp(url)) {
    path = "";
    url = new URL(BASE, self.location.origin);
  }
  event.waitUntil((async () => {
    const windows = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter((window) => inApp(new URL(window.url)));
    const there = windows.find((window) => window.url === url.href);
    if (there) return there.focus();
    // The installed app goes to the page; a browser tab may hold something half typed, so it gets a new tab instead
    for (const window of windows.slice(0, 3)) {
      if (await opens(window, "/" + path)) return window.focus();
    }
    return self.clients.openWindow(url.href);
  })());
});

const inApp = (url) => url.origin === self.location.origin && url.pathname.startsWith(BASE) && !url.pathname.includes("/v1/api/");
const isAsset = (url) => inApp(url) && url.pathname.startsWith(BASE + "assets/");
const isPicture = (url) => inApp(url) && /^(images|fonts)\//.test(url.pathname.slice(BASE.length));

async function page(request) {
  const stored = await (await caches.open(CACHE)).match(START);
  if (!stored) return fetch(request);
  let timer;
  const tooLong = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("timeout")), NAVIGATION_TIMEOUT_MS); });
  try {
    return await Promise.race([fetch(request), tooLong]);
  } catch {
    return stored;
  } finally {
    clearTimeout(timer);
  }
}

async function asset(request) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await fetch(request);
  if (storable(response)) await cache.put(request, response.clone());
  return response;
}

async function picture(event) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(event.request);
  const fresh = fetch(event.request).then(async (response) => {
    if (storable(response)) await cache.put(event.request, response.clone());
    return response;
  });
  if (!stored) return fresh;
  // Shown at once; a changed picture is there the next time
  event.waitUntil(fresh.catch(() => undefined));
  return stored;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (!inApp(url)) return;
  if (request.mode === "navigate") event.respondWith(page(request));
  else if (isAsset(url)) event.respondWith(asset(request));
  else if (isPicture(url)) event.respondWith(picture(event));
});
