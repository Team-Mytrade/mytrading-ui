import type { ReactNode } from "react";
import { navItems } from "../../layout/AppSidebar";

// The app's base path ("/myTrading/") is not part of the menu's paths
const BASE = String(import.meta.env.BASE_URL || "/").replace(/\/$/, "");

export type PageInMenu = { name: string; icon: ReactNode };

/**
 * The menu entry of the page on screen, for a drawer's icon and second line. A record's own page (/customers/12) takes
 * the entry of the page it belongs to. Read from the address, so a drawer needs no router around it.
 */
export function pageInMenu(): PageInMenu | null {
  const address = window.location.pathname;
  const path = (BASE && address.startsWith(BASE) ? address.slice(BASE.length) : address) || "/";
  let best: (PageInMenu & { length: number }) | null = null;

  const offer = (to: string | undefined, name: string, icon: () => ReactNode) => {
    if (!to) return;
    const matches = path === to || (to !== "/" && path.startsWith(`${to}/`));
    if (matches && to.length > (best?.length ?? 0)) best = { name, icon: icon(), length: to.length };
  };

  for (const module of navItems) {
    offer(module.path, module.name, () => module.icon);
    for (const item of module.subItems ?? []) {
      const Icon = item.icon;
      offer(item.path, item.name, () => (Icon ? <Icon /> : module.icon));
      for (const nested of item.subItems ?? []) {
        const NestedIcon = nested.icon ?? Icon;
        offer(nested.path, nested.name, () => (NestedIcon ? <NestedIcon /> : module.icon));
      }
    }
  }
  return best;
}
