import { ReactNode, useState } from "react";
import { st } from "./smartCheckWords";

/** A smart check's box on a page: its name, a line of figures, and the rest once opened. */

export const NOTE = "text-xs text-slate-500 dark:text-gray-400";
export const WARN = "text-xs font-medium text-amber-800 dark:text-amber-300";

export function FoldBox({ name, title, summary, warn, children }: { name: string; title: string; summary: string; warn?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check={name} aria-label={title}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{title}</h2>
        <p className={warn ? WARN : NOTE}>{summary}</p>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show")}
        </button>
      </div>
      {open && <div className="mt-2">{children}</div>}
    </section>
  );
}

export function Group({ title, items }: { title?: string; items: { key: string | number; node: ReactNode }[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-2">
      {title && <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{title}</h3>}
      <ul className="mt-1 max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {items.map((i) => <li key={i.key} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300">{i.node}</li>)}
      </ul>
    </div>
  );
}

export const Name = ({ children }: { children: ReactNode }) => <b className="text-sm font-medium text-slate-800 dark:text-white"><bdi>{children}</bdi></b>;
