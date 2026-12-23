// Support access (backlog 7.3.1 step 2): a partner's person works at a customer in a browser tab of its own. Every page
// reads the token, the user and its drafts from localStorage, which all tabs share; in a support tab that name stands
// for a store of this tab only (kept in sessionStorage), so the customer's session never mixes with the person's own.
// main.tsx imports this first, before anything reads localStorage.
import { appUrl } from "../utils/appPath";

const MARK = "mytrade.support";
const PREFIX = "mytrade.support:";
const PARAM = "supportAccess";
const UNTIL = "supportUntil";
// How the screen looks comes along
const KEEP = ["app-language", "theme"];

class TabStorage implements Storage {
  [name: string]: unknown;
  private keys(): string[] {
    return Object.keys(sessionStorage).filter((k) => k.startsWith(PREFIX));
  }
  get length() { return this.keys().length; }
  key(index: number) { return this.keys()[index]?.slice(PREFIX.length) ?? null; }
  getItem(key: string) { return sessionStorage.getItem(PREFIX + key); }
  setItem(key: string, value: string) { sessionStorage.setItem(PREFIX + key, String(value)); }
  removeItem(key: string) { sessionStorage.removeItem(PREFIX + key); }
  clear() { this.keys().forEach((k) => sessionStorage.removeItem(k)); }
}

const start = (): number | null => {
  try {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get(PARAM);
    if (asked && /^\d+$/.test(asked)) {
      new TabStorage().clear();
      sessionStorage.setItem(MARK, asked);
      KEEP.forEach((key) => {
        const value = localStorage.getItem(key);
        if (value !== null) sessionStorage.setItem(PREFIX + key, value);
      });
      url.searchParams.delete(PARAM);
      window.history.replaceState(window.history.state, "", url);
    }
    const id = Number(sessionStorage.getItem(MARK));
    if (!id) return null;
    Object.defineProperty(window, "localStorage", { configurable: true, value: new TabStorage() });
    // The person's own tabs renewing, signing out or changing something is not this tab's business
    window.addEventListener("storage", (event) => event.stopImmediatePropagation(), true);
    return id;
  } catch {
    return null; // no storage in this browser: an ordinary tab
  }
};

const id = start();

/** The support access this tab works under, or null in an ordinary tab. */
export const supportAccessId = (): number | null => id;

export const supportTabUrl = (accessId: number): string => `${appUrl("/")}?${PARAM}=${accessId}`;

/** When the customer's consent ends (epoch millis), as the last renewal said. */
export const supportUntil = (): number | null => Number(localStorage.getItem(UNTIL)) || null;
export const keepSupportUntil = (until: unknown) => {
  if (typeof until === "number") localStorage.setItem(UNTIL, String(until));
};

/** The tab becomes the person's own again. over: the customer ended it, or its time ran out. */
export const leaveSupport = (over = false) => {
  new TabStorage().clear();
  sessionStorage.removeItem(MARK);
  window.location.replace(appUrl(`/support-access${over ? "?over=1" : ""}`));
};