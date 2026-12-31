// The look of the Corporate Tax pages: the same fields and cells as the other finance pages.
export const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
export const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
export const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
export const CELL = "px-3 py-2 align-top text-sm";
export const PLAIN = "text-slate-700 dark:text-gray-200";
export const TD = `${CELL} ${PLAIN}`;
export const NOTE = "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800";

/** An amount typed in a form: empty is none. */
export const num = (text: string) => (text.trim() === "" ? null : Number(text));
export const shownNumber = (value: number | null | undefined) => (value === null || value === undefined || Number(value) === 0 ? "" : String(value));
