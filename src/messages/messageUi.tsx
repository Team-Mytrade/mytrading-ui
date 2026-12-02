import { createPortal } from "react-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../i18n/i18n";
import { isArabic } from "./messagesApi";

export const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
export const MAIN = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";
export const QUIET = "h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200";
export const NOTE = "rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100";
const TONES = {
  red: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900",
  grey: "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/10 dark:text-gray-300 dark:ring-white/10",
};

export function Chip({ text, tone, title }: { text: string; tone: keyof typeof TONES; title?: string }) {
  return <span title={title} className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${TONES[tone]}`}>{text}</span>;
}

export function MessageFrame({ id, title, subtitle, wide, onClose, children, footer }: {
  id: string; title: string; subtitle?: string | null; wide?: boolean; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby={id}
        className={`flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900 ${wide ? "max-w-4xl" : "max-w-xl"}`}>
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <div className="min-w-0">
            <h3 id={id} className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            {subtitle && <p className="truncate text-xs text-gray-500"><bdi>{subtitle}</bdi></p>}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

/** The message as the person reads it. */
export function Bubble({ language, header, body, footer, buttons = [] }: { language: string; header?: string | null; body: string; footer?: string | null; buttons?: string[] }) {
  return (
    <div data-bubble dir={isArabic(language) ? "rtl" : "ltr"} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 dark:border-gray-700 dark:bg-white/5 dark:text-gray-100">
      {header && <p className="mb-1 font-semibold">{header}</p>}
      <p className="whitespace-pre-wrap break-words">{body}</p>
      {footer && <p className="mt-1 text-xs text-slate-500">{footer}</p>}
      {buttons.length > 0 && <p className="mt-2 text-xs font-semibold text-cyan-700 dark:text-cyan-300">{buttons.join(" · ")}</p>}
    </div>
  );
}
