// One button for a page's short paths: their own buttons pushed the page's Add button out of view.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BoltIcon } from "@heroicons/react/24/outline";
import { pathWords } from "./ShortPathDialog";

const td = pathWords({ "Rules": "القواعد" });

export default function ShortPathMenu({ items }: { items: { label: string; onClick: () => void }[] }) {
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const open = at !== null;

  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector("button")?.focus();
    const away = (e: MouseEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setAt(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAt(null);
        button.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const all = [...(menu.current?.querySelectorAll("button") ?? [])];
        const next = all.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1);
        e.preventDefault();
        all[(next + all.length) % all.length]?.focus();
      }
    };
    const close = () => setAt(null);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const toggle = () => {
    const box = button.current?.getBoundingClientRect();
    // Kept inside the window: 256 wide
    setAt(open || !box ? null : { top: box.bottom + 6, left: Math.max(8, Math.min(box.left, window.innerWidth - 264)) });
  };

  return (
    <>
      <button ref={button} type="button" onClick={toggle} aria-haspopup="menu" aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
        <BoltIcon className="h-4 w-4" /> {td("Rules")}
      </button>
      {/* On the body: the page header cuts off what hangs out of it */}
      {at && createPortal(
        <div ref={menu} role="menu" style={{ position: "fixed", top: at.top, left: at.left, width: 256 }}
          className="z-50 rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" onClick={() => { setAt(null); item.onClick(); }}
              className="block w-full px-4 py-2 text-start text-sm text-slate-700 hover:bg-slate-100 focus:bg-slate-100 focus:outline-none dark:text-slate-200 dark:hover:bg-slate-700 dark:focus:bg-slate-700">
              {item.label}
            </button>
          ))}
        </div>, document.body)}
    </>
  );
}
