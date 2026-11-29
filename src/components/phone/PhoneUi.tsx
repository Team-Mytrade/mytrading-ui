import React from "react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { t } from "../../i18n/i18n";

/** Pieces shared by the screens made for a phone (backlog 9.1.3 step 3): Approvals and Rep Mode. */

export const PHONE_INPUT =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100";
export const PHONE_LABEL = "mb-1 block text-xs font-medium text-slate-500 dark:text-gray-400";
export const PHONE_CARD = "rounded-2xl bg-white p-4 shadow-sm dark:bg-gray-900";
const BUTTON = "flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-base font-semibold disabled:opacity-50";
export const PHONE_PRIMARY = `${BUTTON} bg-cyan-600 text-white hover:bg-cyan-700`;
export const PHONE_GREEN = `${BUTTON} bg-emerald-600 text-white hover:bg-emerald-700`;
export const PHONE_RED = `${BUTTON} bg-rose-600 text-white hover:bg-rose-700`;
export const PHONE_PLAIN = `${BUTTON} border border-slate-300 bg-white text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100`;

/** A panel that rises from the foot of the screen (a dialog in the middle on a wide one). */
export const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
    <div data-overlay-panel
      className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-2xl bg-white p-5 pb-8 text-slate-800 shadow-xl dark:bg-gray-900 dark:text-gray-100 sm:rounded-2xl sm:pb-5"
      onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-800" aria-label={t("Close")}>
          <XMarkIcon className="h-5 w-5" />
        </button>
      </div>
      <div className="mt-2">{children}</div>
    </div>
  </div>
);

export const Notice: React.FC<{ tone: "red" | "amber" | "green" | "slate"; children: React.ReactNode }> = ({ tone, children }) => {
  const styles = {
    red: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
    amber: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
    green: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
    slate: "border-slate-200 bg-slate-50 text-slate-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200",
  }[tone];
  return <div className={`rounded-xl border px-3 py-2.5 text-sm ${styles}`} role={tone === "red" ? "alert" : "status"}>{children}</div>;
};
