import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { List, Search, type LucideIcon } from "lucide-react";
import { DrawerHeader } from "../../components/common/DrawerParts";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { Panel, TABLE_CELL, TABLE_HEAD } from "./dashboardKit";

/*
 * A dashboard's list of records. When they don't all fit in the card, "View all (14)" in its heading opens every one in
 * a pop-up with a search. The card itself has no scroll bar (user, 2027-01-01), though it still scrolls.
 */

/** Rows drawn at a time; more are added as the list is scrolled, so a list of thousands opens at once. */
const BATCH = 50;

export interface ListColumn<T> {
  label: string;
  cell: (row: T) => ReactNode;
  /** What the search reads; only needed when the cell isn't plain text. */
  text?: (row: T) => string;
  /** The cell's look (default TABLE_CELL). */
  className?: string | ((row: T) => string);
  headClass?: string;
}

interface ListProps<T> {
  title: string;
  columns: ListColumn<T>[];
  rows: T[];
  rowKey: (row: T, index: number) => string | number;
  onOpen?: (row: T) => void;
}

const textOf = <T,>(column: ListColumn<T>, row: T): string => {
  const value = column.text ? column.text(row) : column.cell(row);
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
};

/** Whether a scrolling box holds more rows than it shows, and how many are drawn so far. */
function useListView(total: number) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [more, setMore] = useState(false);
  const [limit, setLimit] = useState(BATCH);

  const measure = useCallback(() => {
    // Every row is one line, so the first one's height is every row's
    const height = box?.querySelector("[data-list-row]")?.getBoundingClientRect().height ?? 0;
    if (!box || !height) {
      setMore(false);
      return;
    }
    const head = box.querySelector("thead")?.getBoundingClientRect().height ?? 0;
    // A row cut off by less than half counts as shown
    setMore(Math.floor((box.clientHeight - head) / height + 0.5) < total);
    if (box.scrollHeight - box.scrollTop - box.clientHeight < 300) setLimit((n) => (n < total ? n + BATCH : n));
  }, [box, total]);

  useEffect(() => {
    if (!box) return undefined;
    box.addEventListener("scroll", measure, { passive: true });
    const size = new ResizeObserver(measure);
    size.observe(box);
    return () => {
      box.removeEventListener("scroll", measure);
      size.disconnect();
    };
  }, [box, measure]);
  useLayoutEffect(measure, [measure, limit]);

  const restart = () => {
    setLimit(BATCH);
    if (box) box.scrollTop = 0;
  };
  return { setBox, limit, restart, more };
}

function ListTable<T>({ columns, rows, rowKey, onOpen, limit, empty, keyboard = false }: Omit<ListProps<T>, "title"> & {
  limit: number;
  empty: ReactNode;
  /** Rows can be reached with Tab and opened with Enter. */
  keyboard?: boolean;
}) {
  return (
    <table className="min-w-full divide-y divide-gray-100 dark:divide-gray-800">
      <thead className="bg-gray-50 dark:bg-gray-800/60">
        <tr>{columns.map((c) => <th key={c.label} scope="col" className={`${TABLE_HEAD} ${c.headClass ?? ""}`}>{t(c.label)}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
        {rows.length === 0 && <tr><td colSpan={columns.length} className={`${TABLE_CELL} text-center`}>{empty}</td></tr>}
        {rows.slice(0, limit).map((row, i) => (
          <tr key={rowKey(row, i)} data-list-row onClick={onOpen && (() => onOpen(row))}
            tabIndex={onOpen && keyboard ? 0 : undefined}
            onKeyDown={onOpen && keyboard ? (e) => { if (e.key === "Enter") onOpen(row); } : undefined}
            className={`transition-colors hover:bg-gray-50 dark:hover:bg-gray-800/40 ${onOpen ? "cursor-pointer focus-visible:bg-cyan-50 focus-visible:outline-none dark:focus-visible:bg-cyan-400/15" : ""}`}>
            {columns.map((c) => <td key={c.label} className={(typeof c.className === "function" ? c.className(row) : c.className) ?? TABLE_CELL}>{c.cell(row)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** "View all (14)" in a list's heading. */
function ViewAll({ total, title, onAll }: { total: number; title: string; onAll: () => void }) {
  return (
    <button type="button" onClick={onAll} aria-haspopup="dialog" aria-label={`${t("View all")}: ${title}`} data-view-all
      className="whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50 hover:underline dark:text-cyan-300 dark:hover:bg-cyan-400/15">
      {t("View all")} ({formatNumber(total)})
    </button>
  );
}

/** Every record of a list, with a search over what its columns show. */
export function ListPopup<T>({ title, subtitle, icon: Icon = List, columns, rows, rowKey, onOpen, onClose }: ListProps<T> & {
  subtitle?: string;
  icon?: LucideIcon;
  onClose: () => void;
}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length === 0 ? rows : rows.filter((row) => {
    const text = columns.map((c) => textOf(c, row)).join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  const { setBox, limit, restart } = useListView(found.length);

  // The search is ready to type in; closing gives the focus back to View all
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    field.current?.focus();
    return () => before?.focus?.();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    } else if (e.key === "Tab") {
      const stops = [...(panel.current?.querySelectorAll<HTMLElement>("button, input, [tabindex='0']") ?? [])];
      const next = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement === next) {
        e.preventDefault();
        (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
      }
    }
  };

  return createPortal(
    <div data-overlay className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={onKeyDown}>
      <div data-overlay-dim className="absolute inset-0" onClick={onClose} />
      <div ref={panel} data-overlay-panel className="relative flex max-h-[85vh] w-full max-w-4xl flex-col overflow-hidden">
        <DrawerHeader id={id} title={title} subtitle={subtitle} icon={<Icon />} onClose={onClose} />
        <div className="flex flex-none flex-wrap items-center gap-3 px-4 py-3">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">{t("Search")}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input ref={field} type="text" value={query} placeholder={t("Search")} onChange={(e) => { setQuery(e.target.value); restart(); }}
              className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm text-slate-800 dark:border-gray-700 dark:!bg-gray-900 dark:text-gray-100" />
          </label>
          <span className="text-xs tabular-nums text-slate-500 dark:text-[#a3a3a3]" aria-live="polite">
            {words.length ? t("{count} of {total}", { count: formatNumber(found.length), total: formatNumber(rows.length) }) : t("{count} records", { count: formatNumber(rows.length) })}
          </span>
        </div>
        {/* A set height, so the box doesn't jump as the search narrows the list */}
        <div ref={setBox} tabIndex={0} role="region" aria-label={title}
          className="dash-scroll h-[60vh] min-h-0 flex-auto overflow-auto border-t border-[var(--overlay-line)] bg-white dark:border-gray-800 dark:bg-gray-900">
          <ListTable columns={columns} rows={found} rowKey={rowKey} onOpen={onOpen} limit={limit} keyboard empty={t("Nothing matches your search.")} />
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The list card of a DashboardLayout. Give it every record: it decides what to show. */
export function ListPanel<T>({ title, subtitle, icon, className, columns, rows, rowKey, onOpen, empty }: ListProps<T> & {
  subtitle?: string;
  icon?: LucideIcon;
  className?: string;
  /** Shown when there are no rows: why, or that it is loading. */
  empty: ReactNode;
}) {
  const [all, setAll] = useState(false);
  const { setBox, limit, more } = useListView(rows.length);
  return (
    <>
      <Panel title={title} subtitle={subtitle} icon={icon} className={className} bodyClass="dash-list"
        bodyProps={{ ref: setBox, ...(more ? { tabIndex: 0, role: "region", "aria-label": title } : {}) }}
        action={more && <ViewAll total={rows.length} title={title} onAll={() => setAll(true)} />}>
        <ListTable columns={columns} rows={rows} rowKey={rowKey} onOpen={onOpen} limit={limit} empty={empty} />
      </Panel>
      {all && <ListPopup title={title} subtitle={subtitle} icon={icon} columns={columns} rows={rows} rowKey={rowKey} onOpen={onOpen} onClose={() => setAll(false)} />}
    </>
  );
}

/** The same list in a card that isn't a dashboard Panel: View all, then the rows. */
export function ListBox<T>({ title, subtitle, columns, rows, rowKey, onOpen }: ListProps<T> & { subtitle?: string }) {
  const [all, setAll] = useState(false);
  const { setBox, limit, more } = useListView(rows.length);
  return (
    <>
      {more && <div className="flex justify-end"><ViewAll total={rows.length} title={title} onAll={() => setAll(true)} /></div>}
      <div ref={setBox} className="max-h-[290px] overflow-auto" {...(more ? { tabIndex: 0, role: "region", "aria-label": title } : {})}>
        <ListTable columns={columns} rows={rows} rowKey={rowKey} onOpen={onOpen} limit={limit} empty={null} />
      </div>
      {all && <ListPopup title={title} subtitle={subtitle} columns={columns} rows={rows} rowKey={rowKey} onOpen={onOpen} onClose={() => setAll(false)} />}
    </>
  );
}
