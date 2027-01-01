import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../../styles/Tooltips.css";

// One tooltip for the whole app: whatever has a title (or a table's data-table-tooltip) shows it in the same box, above
// the control, or below it at the top of the screen, never off the edge. Mounted once, in App.
const TEXT = "[title], [data-table-tooltip]";
// Icon buttons of a list that only have a name for screen readers
const NAMED = ":is(.common-data-table__sticky-actions, .table-action-strip) :is(button, a)[aria-label]";
const DELAY_MS = 120;
const GAP = 8;
const EDGE = 8;

interface Shown { element: HTMLElement; text: string }

function textOf(element: HTMLElement): string {
  const own = element.getAttribute("title") || element.dataset.tableTooltip;
  if (own) return own.trim();
  return element.matches(NAMED) && !element.textContent?.trim() ? element.getAttribute("aria-label")!.trim() : "";
}

/** The nearest element around the pointer with something to say. */
function find(from: EventTarget | null): Shown | null {
  let element = from instanceof Element ? from.closest<HTMLElement>(`${TEXT}, ${NAMED}`) : null;
  while (element) {
    const text = element instanceof HTMLElement && !(element instanceof HTMLIFrameElement) ? textOf(element) : "";
    if (text) return { element, text };
    element = element.parentElement?.closest<HTMLElement>(`${TEXT}, ${NAMED}`) ?? null;
  }
  return null;
}

export default function Tooltips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let current: HTMLElement | null = null;
    let timer = 0;
    let putBack = () => {};

    const hide = () => {
      window.clearTimeout(timer);
      putBack();
      putBack = () => {};
      current = null;
      setShown(null);
    };

    const show = (found: Shown) => {
      hide();
      const { element } = found;
      current = element;
      // The browser's own tooltip would come on top: the title is away while the pointer is here
      let title = element.getAttribute("title");
      const nameless = title && !element.hasAttribute("aria-label") && !element.textContent?.trim();
      if (nameless) element.setAttribute("aria-label", title!);
      element.removeAttribute("title");
      const observer = new MutationObserver(() => {
        const next = element.getAttribute("title");
        if (!next) return;
        title = next;
        if (nameless) element.setAttribute("aria-label", next);
        element.removeAttribute("title");
        setShown((was) => (was ? { element, text: next } : was));
      });
      observer.observe(element, { attributes: true, attributeFilter: ["title"] });
      putBack = () => {
        observer.disconnect();
        if (title && !element.hasAttribute("title")) element.setAttribute("title", title);
        if (nameless) element.removeAttribute("aria-label");
      };
      timer = window.setTimeout(() => setShown(found), DELAY_MS);
    };

    const over = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const found = find(event.target);
      // Still on the same one: its title is away, so it may not be found again
      if (current && current.contains(event.target as Node) && (!found || found.element === current || found.element.contains(current))) return;
      if (found) show(found);
      else if (current) hide();
    };
    const out = (event: PointerEvent) => {
      if (current && !(event.relatedTarget instanceof Node && current.contains(event.relatedTarget))) hide();
    };
    const focus = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.matches(":focus-visible")) return;
      const found = find(target);
      if (found?.element === target && target !== current) show(found);
    };
    const blur = (event: FocusEvent) => { if (event.target === current) hide(); };
    // Pressed: what opens next shouldn't have a tooltip over it. The title stays away until the pointer leaves.
    const press = () => { window.clearTimeout(timer); setShown(null); };
    const key = (event: KeyboardEvent) => { if (event.key !== "Tab" && event.key !== "Shift") press(); };

    document.addEventListener("pointerover", over, true);
    document.addEventListener("pointerout", out, true);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", blur);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("keydown", key, true);
    document.addEventListener("scroll", press, true);
    window.addEventListener("blur", hide);
    return () => {
      hide();
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("pointerout", out, true);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("keydown", key, true);
      document.removeEventListener("scroll", press, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  // Placed once its size is known, before it is painted
  useLayoutEffect(() => {
    const tip = box.current;
    if (!tip || !shown) return;
    const at = shown.element.getBoundingClientRect();
    if (!shown.element.isConnected || (at.width === 0 && at.height === 0)) {
      tip.style.visibility = "hidden";
      return;
    }
    const { offsetWidth: width, offsetHeight: height } = tip;
    const middle = Math.min(window.innerWidth - EDGE, Math.max(EDGE, at.left + at.width / 2));
    const left = Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, middle - width / 2));
    const below = at.top - height - GAP < EDGE;
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? at.bottom + GAP : at.top - height - GAP}px`;
    tip.style.setProperty("--arrow", `${Math.max(12, Math.min(width - 12, middle - left))}px`);
    tip.dataset.side = below ? "below" : "above";
    tip.style.visibility = "visible";
  }, [shown]);

  return shown && createPortal(<div ref={box} role="tooltip" className="app-tooltip">{shown.text}</div>, document.body);
}
