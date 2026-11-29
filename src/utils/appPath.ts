// The app is served below Vite's base path (e.g. /myTrading/). The router uses it as basename;
// raw browser navigation (window.location) must add it too, or it leaves the app.
export const ROUTER_BASENAME = import.meta.env.BASE_URL.replace(/\/+$/, "") || "/";

// The same with the closing slash. The router gets this one: the installed app and its service worker cover the
// addresses that begin with it, and the home page's own address (/myTrading) wouldn't be one of them.
export const ROUTER_BASE = ROUTER_BASENAME === "/" ? "/" : `${ROUTER_BASENAME}/`;

/** Before the first render: the router knows only the address with the closing slash. */
export const addClosingSlash = () => {
  const { pathname, search, hash } = window.location;
  if (pathname === ROUTER_BASENAME && pathname !== ROUTER_BASE) {
    window.history.replaceState(window.history.state, "", `${ROUTER_BASE}${search}${hash}`);
  }
};

export const appUrl = (path: string): string =>
  `${ROUTER_BASENAME === "/" ? "" : ROUTER_BASENAME}${path.startsWith("/") ? path : `/${path}`}`;
