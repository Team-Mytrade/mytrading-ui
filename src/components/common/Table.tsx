import React, { useState, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import {
  EllipsisHorizontalIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ChevronUpDownIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  ArrowsPointingOutIcon,
  ArrowsPointingInIcon,
} from "@heroicons/react/24/outline";
import {
  autoUpdate, flip, FloatingFocusManager, FloatingPortal, offset, safePolygon, shift,
  useClick, useDismiss, useFloating, useHover, useInteractions, useRole,
} from "@floating-ui/react";
import FirstPageIcon from "@mui/icons-material/FirstPage";
import LastPageIcon from "@mui/icons-material/LastPage";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import noDataImage from "../../images/no_data.png";
import { DrawerSection } from "./DrawerParts";
import { pageInMenu } from "./pageIcon";
import RecordDetailDrawer from "./RecordDetailDrawer";
import { fieldsPerRow } from "./fieldsPerRow";
import LoadProblem from "./LoadProblem";
import TableExportModal from "./TableExportModal";
import { formatMoney as formatCompanyMoney, formatNumber, formatDate, formatDateTime } from "../../company/format";
import "../../styles/Table.css";
import { isRightToLeft, t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { textMatcher, useArabicNames } from "../../names/arabicNames";

export interface ColumnDef<T> {
  key: string;
  label: string;
  sortable?: boolean;
  render?: (row: T, value: unknown) => React.ReactNode;
  sortValueGetter?: (row: T) => string | number | null | undefined;
  className?: string;
  headerClassName?: string;
  /**
   * The narrowest this column may get, in px. Below the columns' total the table scrolls sideways instead of
   * squeezing them (which split headers mid-word and cut values off). Defaults by the kind of column.
   */
  minWidth?: number;
  /** Show as many row buttons as the page has room for, at least three, and the rest behind a count. */
  compactActions?: boolean;
  /** Full value shown in the shared styled tooltip for an otherwise truncated cell. */
  tooltipContent?: (row: T, value: unknown) => React.ReactNode;
  /** Set false to omit this column from the toolbar-triggered filter row. */
  filterable?: boolean;
  /** Fixed enum values. When provided, this column renders a select instead of a text search. */
  filterOptions?: { label: string; value: string }[];
  /** Derives the value used by the column filter when the cell renders nested data. */
  filterValueGetter?: (row: T) => string | number | null | undefined;
  /**
   * Overrides how this column's value is shown in the row-details drawer
   * (e.g. mapping a boolean to "Active"/"Inactive" instead of the generic
   * "Yes"/"No"). Takes precedence over the raw value, render, and
   * sortValueGetter when present.
   */
  detailFormatter?: (row: T, value: unknown) => React.ReactNode;
  /**
   * Set true to keep this column in the table but omit it from the
   * row-details drawer — useful for columns that are guaranteed to
   * duplicate another field's value there.
   */
  excludeFromDetails?: boolean;
  /** Plain-text value used by Export (PDF / Excel), e.g. "₹25,000.00" or "13 Oct 2026". */
  exportValueGetter?: (row: T) => string | number | null | undefined;
}

export interface TableSelection {
  ids: Set<number | string>;
  onChange: (ids: Set<number | string>) => void;
  /** The most rows at once. */
  max: number;
  /** Above the table: what can be done with the selected rows. */
  bar: React.ReactNode;
}

// The actions column: its cells' padding, a button with the gap beside it, and the widest it gets before its content wraps
const ACTIONS_PADDING = 24;
const ACTION_SIZE = 36;
const ACTIONS_MAX = 360;

// The checkbox column's width
const SELECT_WIDTH = 44;

export interface ReusableTableProps<T extends { id?: number | string }> {
  data: T[];
  columns: ColumnDef<T>[];
  searchable?: boolean;
  searchPlaceholder?: string;
  searchFields?: (keyof T)[];
  /** The page filters by the toolbar's search itself (useToolbarSearch): the table doesn't filter again. */
  externalSearch?: boolean;
  pageSize?: number;
  defaultSortKey?: string;
  defaultSortOrder?: "asc" | "desc";
  toolbar?: React.ReactNode;
  onRowClick?: (row: T) => void;
  enableRowDetails?: boolean;
  /** What the drawer calls the row. As a text ("Batch Details") it is the line under the row's own name or number. */
  rowDetailsTitle?: string | ((row: T) => string);
  /** The line under the drawer's title. Default: the page's name. */
  rowDetailsSubtitle?: React.ReactNode | ((row: T) => React.ReactNode);
  /** Labels for raw fields in the drawer (e.g. gstNumber → "TRN" for a UAE vendor), fixed or per row. */
  detailLabels?: Record<string, string> | ((row: T) => Record<string, string>);
  /**
   * Raw field keys on the row object (not necessarily defined as columns)
   * to omit from the row-details drawer entirely — e.g. an internal
   * database id that isn't meant to be customer-facing.
   */
  hiddenDetailKeys?: string[];
  /**
   * Renders custom action controls (e.g. an Edit button) at the top of the
   * row-details drawer for the currently selected row.
   */
  rowDetailsActions?: (row: T) => React.ReactNode;
  /** More of the record in the row-details drawer, under its fields (e.g. a deal's stage history). */
  rowDetailsExtra?: (row: T) => React.ReactNode;
  /** A checkbox on each row, for doing something with many rows at once (backlog 8.4.6). */
  selection?: TableSelection;
  /**
   * Set true to temporarily close/hide the row-details drawer without
   * losing the currently selected row — e.g. while an edit popup triggered
   * from `rowDetailsActions` is open, so the popup isn't fighting the
   * drawer's own stacking context. The drawer reappears (with fresh data,
   * since `data` is re-synced automatically) once this goes back to false.
   */
  suspendRowDetails?: boolean;
  loading?: boolean;
  /** What the page's load failed with. Without rows it is said in the middle of the table's place, not "no records". */
  loadError?: unknown;
  /** Loads the rows again, for "Try again". */
  onRetry?: () => unknown;
  emptyState?: React.ReactNode;
  className?: string;
  align?: "left" | "center" | "right";
  showColumnFiltersInitially?: boolean;
  /**
   * The page's own share dialog (e.g. pick several quotations). When set, the toolbar
   * Share button opens it instead of the generic time-period share.
   */
  onShare?: () => void;
}

function ActionOverflow({ actions }: { actions: React.ReactNode[] }) {
  const [open, setOpen] = useState(false);
  const { refs, floatingStyles, context } = useFloating({
    open, onOpenChange: setOpen, placement: "top-end", strategy: "fixed",
    middleware: [offset(6), flip(), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });
  const hover = useHover(context, { mouseOnly: true, handleClose: safePolygon(), delay: { close: 100 } });
  // A mouse click on an already hovered trigger must not pin the strip open.
  const click = useClick(context, { ignoreMouse: open });
  const dismiss = useDismiss(context, { ancestorScroll: true });
  const role = useRole(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([hover, click, dismiss, role]);
  const label = t("More actions");

  return (
    <>
      <button
        type="button"
        ref={refs.setReference}
        data-row-overflow
        {...getReferenceProps()}
        aria-label={`${label} (${actions.length})`}
        title={label}
        className="relative rounded-lg p-1.5 text-slate-500 transition hover:bg-cyan-50 hover:text-cyan-700 aria-expanded:bg-cyan-50 aria-expanded:text-cyan-700 dark:text-slate-400 dark:hover:bg-cyan-950 dark:hover:text-cyan-300 dark:aria-expanded:bg-cyan-950 dark:aria-expanded:text-cyan-300"
      >
        <EllipsisHorizontalIcon className="h-4 w-4" />
        <span className="absolute -end-1 -top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-cyan-700 px-0.5 text-[10px] font-semibold leading-none text-white">
          {actions.length}
        </span>
      </button>
      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1}>
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps()}
              aria-label={label}
              className="z-[110] w-max max-w-[calc(100vw-16px)]"
              onClick={(event) => {
                if ((event.target as Element).closest("button")) setOpen(false);
              }}
            >
              <div className="table-action-strip flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {actions}
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
}

/** Count only rendered controls after the page has applied permissions and row status. */
function renderRowActions(content: React.ReactNode, room = 3) {
  const actions = React.Children.toArray(
    React.isValidElement<{ children: React.ReactNode }>(content) && content.type === React.Fragment
      ? content.props.children : content,
  ).map((action) => {
    // The icon button's name for screen readers.
    if (React.isValidElement<React.ButtonHTMLAttributes<HTMLButtonElement>>(action) && action.type === "button"
      && action.props.title && !action.props["aria-label"]) {
      return React.cloneElement(action, { "aria-label": action.props.title });
    }
    return action;
  });
  return (
    <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
      {actions.length <= room ? actions : (
        <>
          {actions.slice(0, room - 1)}
          <ActionOverflow actions={actions.slice(room - 1)} />
        </>
      )}
    </div>
  );
}

type SortOrder = "asc" | "desc";

function getCellValue<T>(row: T, key: string): unknown {
  return (row as Record<string, unknown>)[key];
}

/* ------------------------------------------------------------------ */
/* Display formats used by the table, the details drawer and export:    */
/* the company's regional settings (company/format.ts)                  */
/* ------------------------------------------------------------------ */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export function formatDisplayDate(value: string): string {
  return formatDate(value.slice(0, 10), value);
}

export function formatDisplayDateTime(value: string): string {
  return formatDateTime(value, value);
}

export function formatMoney(value: number): string {
  return formatCompanyMoney(value);
}

/** Turns a date / date-time string into the display format; other text is returned unchanged. */
export function formatDisplayText(text: string): string {
  if (DATE_TIME.test(text)) return formatDisplayDateTime(text);
  if (DATE_ONLY.test(text)) return formatDisplayDate(text);
  return text;
}

/**
 * True/false shown as a meaningful word for the field, never a bare "Yes"/"No".
 * e.g. active → Active/Inactive, batchTracking → Tracked/Not tracked,
 * stockItem → Stock item/Not a stock item.
 */
export function formatBooleanFor(fieldName: string, value: boolean): string {
  const key = fieldName.toLowerCase();
  if (key === "active" || key === "enabled" || key === "isactive") return value ? "Active" : "Inactive";
  if (key.endsWith("tracking")) return value ? "Tracked" : "Not tracked";
  if (key.endsWith("item")) {
    const label = fieldName.replace(/([A-Z])/g, " $1").trim().toLowerCase();
    return value ? label.charAt(0).toUpperCase() + label.slice(1) : `Not a ${label}`;
  }
  if (/approved/.test(key)) return value ? "Approved" : "Not approved";
  if (/verified/.test(key)) return value ? "Verified" : "Not verified";
  if (/required|mandatory/.test(key)) return value ? "Required" : "Optional";
  return value ? "Enabled" : "Disabled";
}

function renderDefaultCell(value: unknown): React.ReactNode {
  const text = typeof value === "string" ? formatDisplayText(value) : String(value ?? "--");
  return (
    <span className="block max-w-full truncate" title={text}>
      {text}
    </span>
  );
}

function getCellTitle(value: unknown): string | undefined {
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return undefined;
}

/**
 * Matches internal foreign-key / primary-key style fields — "id", "productId",
 * "categoryId", "employeeId", "salesPersonId", "serviceItemId", "userId", etc.
 * These are never meaningful to an end user and should never be rendered in
 * the row-details drawer, at any nesting depth (top-level fields, fields
 * inside a nested object like `salesPerson`, or fields inside each item of
 * an array like `items[]`).
 */
function isIdLikeKey(key: string): boolean {
  return /^id$/i.test(key) || /Id$/.test(key) || /Ids$/.test(key);
}

/** Technical fields that mean nothing to a user (file paths, audit columns, tenant). */
const TECHNICAL_KEYS = new Set([
  "tenantId", "tenant", "imagePath", "imageType", "imageName",
  "createdBy", "updatedBy", "version", "deleted", "password",
]);

/**
 * Field-name based check used only to decide whether a nested numeric value
 * inside an object (e.g. an item's `unitPrice`) should be a plain formatted
 * number or an actual currency amount. This intentionally excludes rates,
 * percentages and quantities, which are numeric but not money.
 */
export function isMoneyLikeKey(key: string): boolean {
  if (/percentage|percent|rate$|quantity|qty/i.test(key)) return false;
  if (isIdLikeKey(key)) return false;
  return /amount|price|total|cost|discount|tax/i.test(key);
}

/** A raw field's name as a label: legalName → "Legal Name", uom → "UOM". */
function formatDetailLabel(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (letter) => letter.toUpperCase())
    .replace(/\b(uom|gst|gstin|pan|vat|trn|iban|ifsc|hsn?|sac|sku|mrp|grn|po|cr|tds|url|ctc|uan|sla)\b/gi, (word) => word.toUpperCase());
}

function formatPrimitiveValue(v: unknown, fieldName = ""): string {
  if (v == null || v === "") return "--";
  if (typeof v === "boolean") return formatBooleanFor(fieldName, v);
  if (typeof v === "number") return isMoneyLikeKey(fieldName) ? formatMoney(v) : formatNumber(v);
  return formatDisplayText(String(v));
}

function isAddressObject(rec: Record<string, unknown>): boolean {
  const keys = Object.keys(rec).map((k) => k.toLowerCase());
  return keys.some(
    (k) =>
      k.includes("street") ||
      k.includes("city") ||
      k.includes("pincode") ||
      k.includes("postal") ||
      k.includes("zip"),
  );
}

function formatAddressObject(rec: Record<string, unknown>): string {
  const line1 = String(
    rec.addressLine1 || rec.street || rec.line1 || rec.address || "",
  );
  const line2 = String(rec.addressLine2 || rec.line2 || "");
  const city = String(rec.city || rec.district || "");
  const state = String(rec.state || rec.province || "");
  const pin = String(
    rec.pincode || rec.postalCode || rec.zipCode || rec.zip || "",
  );
  const country = String(rec.country || "");

  const parts = [line1, line2, city, state, pin, country].filter(Boolean);
  return parts.join(", ");
}

function formatPluralLabel(keyName: string, count: number): string {
  if (!keyName) return `${count} ${count === 1 ? "item" : "items"}`;
  const clean = keyName
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  if (clean.endsWith("s") && clean.length > 2) {
    const singular = clean.slice(0, -1);
    return `${count} ${count === 1 ? singular : clean}`;
  }
  return `${count} ${count === 1 ? clean : clean + "s"}`;
}

function getItemTitle(
  keyName: string,
  itemObj: Record<string, unknown> | null,
  idx: number,
): string {
  if (itemObj) {
    const firstName = String(itemObj.firstName || "");
    const lastName = String(itemObj.lastName || "");
    const fullName = `${firstName} ${lastName}`.trim();
    const name = String(
      itemObj.name ||
        itemObj.employeeName ||
        fullName ||
        itemObj.title ||
        itemObj.label ||
        itemObj.code ||
        "",
    ).trim();
    if (name) return name;
  }

  if (!keyName) return `Item ${idx + 1}`;
  const clean = keyName
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  let singular = clean;
  if (singular.endsWith("s") && singular.length > 2) {
    singular = singular.slice(0, -1);
  }
  const cap = singular.charAt(0).toUpperCase() + singular.slice(1);
  return `${cap} ${idx + 1}`;
}

function renderDetailValue(
  value: unknown,
  depth = 0,
  fieldName = "",
): React.ReactNode {
  if (React.isValidElement(value)) return value;
  if (value == null || value === "")
    return <span className="text-gray-400">--</span>;
  if (typeof value === "boolean") return formatBooleanFor(fieldName, value);
  if (typeof value === "number") return formatPrimitiveValue(value, fieldName);
  if (typeof value === "string") return formatPrimitiveValue(value, fieldName);

  if (depth > 6)
    return (
      <span className="text-xs text-gray-500 font-mono">
        {JSON.stringify(value)}
      </span>
    );

  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-gray-400">--</span>;

    if (
      value.every(
        (v) =>
          typeof v === "string" ||
          typeof v === "number" ||
          typeof v === "boolean",
      )
    ) {
      return (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {value.map((v, i) => (
            <span
              key={i}
              className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200 dark:bg-gray-800 dark:text-gray-200 dark:border-gray-700"
            >
              {formatPrimitiveValue(v, fieldName)}
            </span>
          ))}
        </div>
      );
    }

    return (
      <div className="space-y-3 w-full">
        {depth === 0 && (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-50 text-cyan-700 border border-cyan-100 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800/50 capitalize">
            {formatPluralLabel(fieldName, value.length)}
          </span>
        )}
        <div className="max-h-[380px] overflow-y-auto overflow-x-hidden space-y-3 pr-1">
          {value.map((item, idx) => {
            const itemObj =
              typeof item === "object" && item !== null
                ? (item as Record<string, unknown>)
                : null;
            const title = getItemTitle(fieldName, itemObj, idx);

            return (
              <div
                key={idx}
                className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm space-y-2 dark:border-gray-700 dark:bg-gray-900"
              >
                {itemObj && (
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-gray-800">
                    <span className="text-xs font-semibold text-cyan-600 dark:text-cyan-400">
                      {title}
                    </span>
                    <span className="text-[10px] text-gray-400 dark:text-gray-500">
                      {idx + 1} of {value.length}
                    </span>
                  </div>
                )}
                {renderDetailValue(item, depth + 1, fieldName)}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (typeof value === "object") {
    const rec = value as Record<string, unknown>;

    if (isAddressObject(rec)) {
      const addrStr = formatAddressObject(rec);
      if (addrStr) {
        return (
          <div className="py-1.5 px-3 rounded-lg bg-emerald-50/70 border border-emerald-100 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800/50 dark:text-emerald-300">
            {addrStr}
          </div>
        );
      }
    }

    const entries = Object.entries(rec).filter(
      ([k, v]) =>
        v !== null &&
        v !== undefined &&
        v !== "" &&
        typeof v !== "function" &&
        !isIdLikeKey(k) &&
        !TECHNICAL_KEYS.has(k),
    );

    if (entries.length === 0) return <span className="text-gray-400">--</span>;

    const scalars = entries.filter(
      ([_, v]) => typeof v !== "object" || v === null,
    );
    const complex = entries.filter(
      ([_, v]) => typeof v === "object" && v !== null,
    );

    return (
      <div className="space-y-3 w-full">
        {scalars.length > 0 && (
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {scalars.map(([k, v]) => (
              <div
                key={k}
                className="flex grow basis-full sm:basis-[calc(50%-1rem)] min-w-0 flex-col sm:flex-row sm:items-center justify-between py-2 px-3 rounded-lg bg-gray-50/80 border border-gray-100 dark:bg-gray-800/50 dark:border-gray-800 text-xs gap-1.5"
              >
                <span className="font-medium text-gray-500 break-words">{t(formatDetailLabel(k))}</span>
                <span className="font-semibold text-cyan-700 dark:text-cyan-400 break-words sm:text-right min-w-0">
                  {formatPrimitiveValue(v, k)}
                </span>
              </div>
            ))}
          </div>
        )}

        {complex.length > 0 && (
          <div className="space-y-2.5 pt-1">
            {complex.map(([k, v]) => (
              <div
                key={k}
                className="rounded-lg border border-gray-100 bg-gray-50/40 p-2.5 space-y-1.5 dark:border-gray-800 dark:bg-gray-800/30"
              >
                <span className="block text-xs font-medium text-gray-500">{t(formatDetailLabel(k))}</span>
                <div>{renderDetailValue(v, depth + 1, k)}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return formatPrimitiveValue(value, fieldName);
}

/** What a row is called: the first number, name or title among its columns. */
function nameOfRow<T>(row: T, columns: ColumnDef<T>[]): string | undefined {
  return columns
    .filter((column) => /(number|code|name|title|subject)$/i.test(column.key))
    .map((column) => getCellValue(row, column.key))
    .find((value): value is string => typeof value === "string" && value.trim() !== "");
}

function getDetailEntries<T>(
  row: T,
  columns: ColumnDef<T>[],
  hiddenDetailKeys: string[] = [],
  labels: Record<string, string> = {},
) {
  const record = row as Record<string, unknown>;
  const orderedKeys = [
    ...columns.map((column) => column.key),
    ...Object.keys(record).filter(
      (key) => !columns.some((column) => column.key === key),
    ),
  ];

  return orderedKeys
    .filter((key, index, arr) => arr.indexOf(key) === index)
    .filter((key) => key !== "actions" && typeof record[key] !== "function")
    .filter((key) => !hiddenDetailKeys.includes(key))
    .filter((key) => !isIdLikeKey(key))
    .filter((key) => !TECHNICAL_KEYS.has(key))
    .filter((key) => {
      const column = columns.find((item) => item.key === key);
      return !column?.excludeFromDetails;
    })
    .map((key) => {
      const column = columns.find((item) => item.key === key);
      let val: unknown;

      if (column?.detailFormatter) {
        // Column explicitly controls how it looks in the drawer — this
        // takes priority over the raw value/render/sortValueGetter
        // fallbacks below (e.g. a boolean "active" field rendering as
        // "Active"/"Inactive" instead of the generic Yes/No).
        val = column.detailFormatter(row, record[key]);
      } else {
        val = record[key];
        if ((val === undefined || val === null || val === "") && column) {
          if (column.sortValueGetter) {
            val = column.sortValueGetter(row) as any;
          } else if (column.render) {
            val = column.render(row, record[column.key]) as any;
          }
        }
      }

      return {
        key,
        label: t(labels[key] || column?.label || formatDetailLabel(key)),
        value: val,
      };
    })
    .filter(
      (entry) =>
        entry.value !== undefined &&
        entry.value !== null &&
        entry.value !== "" &&
        entry.value !== "--",
    );
}

function isDashboardHighlight(value: unknown): boolean {
  return (
    value === null ||
    ["string", "number", "boolean"].includes(typeof value) ||
    React.isValidElement(value)
  );
}

/** A value that needs a whole row in the details: a list, a record or a long text. A badge does not. */
function isWideDetail(value: unknown): boolean {
  if (typeof value === "string") return value.length > 120;
  if (Array.isArray(value)) return value.length > 0;
  return typeof value === "object" && value !== null && !React.isValidElement(value);
}

function rowMatchesSearch<T>(
  row: T,
  matches: (text: unknown) => boolean,
  fields?: (keyof T)[],
): boolean {
  const keys = fields
    ? (fields as string[])
    : Object.keys(row as Record<string, unknown>);
  return keys.some((k) => {
    const v = getCellValue(row, k);
    return v != null && matches(v);
  });
}

function applySorting<T>(
  rows: T[],
  key: string,
  order: SortOrder,
  columns: ColumnDef<T>[],
): T[] {
  const column = columns.find((c) => c.key === key);
  return [...rows].sort((a, b) => {
    let va = column?.sortValueGetter
      ? column.sortValueGetter(a)
      : getCellValue(a, key);
    let vb = column?.sortValueGetter
      ? column.sortValueGetter(b)
      : getCellValue(b, key);

    if (typeof va === "number" && typeof vb === "number") {
      return order === "asc" ? va - vb : vb - va;
    }
    const sa = String(va ?? "");
    const sb = String(vb ?? "");
    return order === "asc" ? sa.localeCompare(sb) : sb.localeCompare(sa);
  });
}

const SkeletonRow = ({ cols }: { cols: number }) => (
  <tr className="animate-pulse">
    {Array.from({ length: cols }).map((_, i) => (
      <td key={i} className="px-4 py-3">
        <div
          className={[
            "h-4 rounded-lg bg-gray-100 dark:bg-gray-800",
            i === 0 ? "w-3/4" : i % 3 === 0 ? "w-1/4" : "w-1/2",
          ].join(" ")}
        />
      </td>
    ))}
  </tr>
);

const EmptyImage = () => (
  <img
    src={noDataImage}
    alt="No data"
    className="mx-auto -mt-15 h-72 w-72 object-contain opacity-90 sm:h-80 sm:w-80 lg:h-[26rem] lg:w-[26rem] xl:h-[28rem] xl:w-[28rem]"
  />
);

const DefaultEmpty = () => (
  <div className="flex flex-col items-center py-4 text-gray-400 dark:text-gray-500">
    <EmptyImage />
    <span className="text-sm font-medium">{t("No results found")}</span>
  </div>
);

export function ReusableTable<T extends { id?: number | string }>({
  data,
  columns,
  searchable = false,
  searchPlaceholder = "Search...",
  searchFields,
  externalSearch = false,
  pageSize = 10,
  defaultSortKey,
  defaultSortOrder = "asc",
  toolbar,
  onRowClick,
  enableRowDetails = true,
  rowDetailsTitle,
  rowDetailsSubtitle,
  detailLabels,
  hiddenDetailKeys = [],
  rowDetailsActions,
  rowDetailsExtra,
  selection,
  suspendRowDetails = false,
  loading = false,
  loadError,
  onRetry,
  emptyState,
  className = "",
  align = "left",
  showColumnFiltersInitially = false,
  onShare,
}: ReusableTableProps<T>) {
  // Read from the toolbar listener, which is registered once
  const onShareRef = useRef(onShare);
  onShareRef.current = onShare;
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<string | undefined>(defaultSortKey);
  const [sortOrder, setSortOrder] = useState<SortOrder>(defaultSortOrder);
  const [page, setPage] = useState(1);
  const [selectedRow, setSelectedRow] = useState<T | null>(null);
  const [drawerWidth, setDrawerWidth] = useState(() => {
    const reservedSidebarWidth = window.innerWidth >= 1024 ? 220 : 0;
    return Math.max(360, window.innerWidth - reservedSidebarWidth);
  });
  const [isDrawerResizing, setIsDrawerResizing] = useState(false);
  const [isTableFullscreen, setIsTableFullscreen] = useState(false);
  const [showColumnFilters, setShowColumnFilters] = useState(showColumnFiltersInitially);
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [showColumnPicker, setShowColumnPicker] = useState(false);
  const [columnPickerPosition, setColumnPickerPosition] = useState<{ left: number; top: number } | null>(null);
  const [visibleColumnKeys, setVisibleColumnKeys] = useState<string[]>(() => columns.map((column) => column.key));
  const tableShellRef = useRef<HTMLDivElement | null>(null);
  const tableRootRef = useRef<HTMLDivElement | null>(null);
  // The page's list toolbar (beside the stat cards) already has a search for this table: then the table's own
  // search box would be a second one. Tables in dialogs keep theirs.
  const [pageHasToolbar, setPageHasToolbar] = useState(false);
  useEffect(() => {
    // The stat cards (and their toolbar) may appear after the table, once the page's data loads: keep looking
    const check = () => {
      const found = Boolean(document.querySelector(".stats-card-actions")) && !tableRootRef.current?.closest("[role=dialog]");
      setPageHasToolbar(found);
      return found;
    };
    if (check()) return;
    const observer = new MutationObserver(() => {
      if (check()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const showSearchBox = searchable && !pageHasToolbar;
  // The sideways-scrolling area: whether more columns sit to the left / right of what is shown
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const [moreColumns, setMoreColumns] = useState({ left: false, right: false });
  const [areaWidth, setAreaWidth] = useState(0);
  useEffect(() => {
    const area = scrollAreaRef.current;
    if (!area) return;
    const update = () => {
      setAreaWidth(area.clientWidth);
      const max = area.scrollWidth - area.clientWidth;
      const at = Math.abs(area.scrollLeft); // right-to-left pages scroll the other way
      setMoreColumns((prev) => {
        const next = { left: at > 4, right: max - at > 4 };
        return prev.left === next.left && prev.right === next.right ? prev : next;
      });
    };
    update();
    area.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(area);
    if (area.firstElementChild) observer.observe(area.firstElementChild);
    return () => {
      area.removeEventListener("scroll", update);
      observer.disconnect();
    };
  });
  const scrollColumns = (direction: 1 | -1) => {
    const area = scrollAreaRef.current;
    // Later columns are to the left on a right-to-left page
    const sign = area && getComputedStyle(area).direction === "rtl" ? -1 : 1;
    if (area) area.scrollBy({ left: sign * direction * Math.max(200, area.clientWidth * 0.6), behavior: "smooth" });
  };
  const [viewportPageSize, setViewportPageSize] = useState(pageSize);
  const [showExportModal, setShowExportModal] = useState(false);
  // The same dialog, sharing instead of downloading (toolbar Share)
  const [exportMode, setExportMode] = useState<"export" | "share">("export");
  const [hasRowActions, setHasRowActions] = useState(true);
  // What the widest row's buttons take, measured
  const [actionsNeed, setActionsNeed] = useState(0);
  const [isToolbarRefreshing, setIsToolbarRefreshing] = useState(false);
  const [isLargeScreen, setIsLargeScreen] = useState(
    () => window.innerWidth >= 1024,
  );

  useEffect(() => {
    const updateScreenSize = () => setIsLargeScreen(window.innerWidth >= 1024);
    window.addEventListener("resize", updateScreenSize);
    return () => window.removeEventListener("resize", updateScreenSize);
  }, []);

  useEffect(() => {
    if (!isDrawerResizing) return;
    const resizeDrawer = (event: PointerEvent) => {
      const reservedSidebarWidth = window.innerWidth >= 1024 ? 220 : 0;
      const maxWidth = Math.max(360, window.innerWidth - reservedSidebarWidth);
      // In Arabic the drawer is on the left
      setDrawerWidth(Math.max(360, Math.min(maxWidth, isRightToLeft() ? event.clientX : window.innerWidth - event.clientX)));
    };
    const stopResizing = () => setIsDrawerResizing(false);
    document.addEventListener("pointermove", resizeDrawer);
    document.addEventListener("pointerup", stopResizing);
    return () => {
      document.removeEventListener("pointermove", resizeDrawer);
      document.removeEventListener("pointerup", stopResizing);
    };
  }, [isDrawerResizing]);

  useEffect(() => {
    const applyQuickSearch = (event: Event) => {
      setSearch(String((event as CustomEvent<string>).detail ?? ""));
      setPage(1);
    };
    window.addEventListener("reusable-table:quick-search", applyQuickSearch);
    return () => window.removeEventListener("reusable-table:quick-search", applyQuickSearch);
  }, []);

  useEffect(() => {
    setVisibleColumnKeys((current) => {
      const available = new Set(columns.map((column) => column.key));
      const retained = current.filter((key) => available.has(key));
      const added = columns.map((column) => column.key).filter((key) => !current.includes(key));
      return [...retained, ...added];
    });
  }, [columns]);

  useEffect(() => {
    const toggleColumnPicker = (event: Event) => {
      const detail = (event as CustomEvent<{ left: number; bottom: number } | undefined>).detail;
      setColumnPickerPosition(detail ? { left: Math.max(12, detail.left - 182), top: detail.bottom + 7 } : null);
      setShowColumnPicker((current) => !current);
    };
    window.addEventListener("reusable-table:toggle-columns", toggleColumnPicker);
    return () => window.removeEventListener("reusable-table:toggle-columns", toggleColumnPicker);
  }, []);

  // Escape closes the Columns menu (and only the menu, not a dialog or fullscreen behind it)
  useEffect(() => {
    if (!showColumnPicker) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setShowColumnPicker(false);
    };
    window.addEventListener("keydown", closeOnEscape, true);
    return () => window.removeEventListener("keydown", closeOnEscape, true);
  }, [showColumnPicker]);

  useEffect(() => {
    // Hiding the filter row also clears what was typed in it: filters nobody can see must not keep hiding rows
    const toggleColumnFilters = () => setShowColumnFilters((current) => {
      if (current) {
        setColumnFilters({});
        setPage(1);
      }
      return !current;
    });
    window.addEventListener("reusable-table:toggle-column-filters", toggleColumnFilters);
    return () => window.removeEventListener("reusable-table:toggle-column-filters", toggleColumnFilters);
  }, []);

  useEffect(() => {
    const isAssociatedToolbar = (source: HTMLElement) => {
      const sourceBounds = source.getBoundingClientRect();
      const tableRoot = [...document.querySelectorAll<HTMLElement>("[data-reusable-table]")]
        .sort((first, second) => {
          const firstBounds = first.getBoundingClientRect();
          const secondBounds = second.getBoundingClientRect();
          return Math.abs(firstBounds.top - sourceBounds.bottom) - Math.abs(secondBounds.top - sourceBounds.bottom);
        })[0];
      return tableRoot === tableRootRef.current;
    };

    const openExport = (event: Event) => {
      const source = (event as CustomEvent<{ source?: HTMLElement }>).detail?.source;
      if (source && isAssociatedToolbar(source)) {
        setExportMode("export");
        setShowExportModal(true);
      }
    };
    const openShare = (event: Event) => {
      const source = (event as CustomEvent<{ source?: HTMLElement }>).detail?.source;
      if (source && isAssociatedToolbar(source)) {
        if (onShareRef.current) {
          onShareRef.current();
          return;
        }
        setExportMode("share");
        setShowExportModal(true);
      }
    };
    const showRefreshSkeleton = (event: Event) => {
      const source = (event as CustomEvent<{ source?: HTMLElement }>).detail?.source;
      if (!source || !isAssociatedToolbar(source)) return;
      // Refresh starts the list afresh: no column filter or search left over from before
      setColumnFilters({});
      setSearch("");
      setPage(1);
      setIsToolbarRefreshing(true);
      window.setTimeout(() => setIsToolbarRefreshing(false), 600);
    };

    window.addEventListener("reusable-table:export", openExport);
    window.addEventListener("reusable-table:share", openShare);
    window.addEventListener("reusable-table:refresh", showRefreshSkeleton);
    return () => {
      window.removeEventListener("reusable-table:export", openExport);
      window.removeEventListener("reusable-table:share", openShare);
      window.removeEventListener("reusable-table:refresh", showRefreshSkeleton);
    };
  }, []);

  // Keeps the drawer's row data fresh — e.g. after saving an edit made via
  // rowDetailsActions, the row in `data` changes, and the drawer (which may
  // currently be suspended, or about to reappear) should show the update
  // rather than the stale object captured when the row was first clicked.
  useEffect(() => {
    setSelectedRow((current) => {
      if (!current || current.id === undefined || current.id === null) return current;
      const fresh = data.find((row) => row.id === current.id);
      return fresh && fresh !== current ? fresh : current;
    });
  }, [data]);

  // Pages leave out row actions the user's permissions don't allow; when no row has any left
  // (e.g. a view-only user), the Actions column is hidden. Its cells stay rendered so this re-checks.
  // The column is as wide as the widest row's buttons, so none of them covers the column beside it.
  const measureActions = () => {
    const cells = [...(tableRootRef.current?.querySelectorAll<HTMLElement>("tbody td.common-data-table__sticky-actions") ?? [])];
    if (!cells.length) return;
    setHasRowActions(cells.some((cell) => cell.querySelector("button, a, input, select, [role='button']")));
    const widest = Math.max(...cells.map((cell) => cell.querySelector<HTMLElement>("[data-row-actions]")?.offsetWidth ?? 0));
    // 0: the column is hidden
    if (widest > 0) {
      const style = getComputedStyle(cells[0]);
      setActionsNeed(Math.ceil(widest + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)));
    }
  };
  const measureRef = useRef(measureActions);
  measureRef.current = measureActions;
  useLayoutEffect(() => measureRef.current());
  // A button that comes later (it asks the server whether it is on) doesn't draw the table again
  useEffect(() => {
    const root = tableRootRef.current;
    if (!root) return undefined;
    const observer = new MutationObserver(() => measureRef.current());
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const tableWorkspaceLeft = isLargeScreen ? 60 : 0;

  const getFilterOptions = (column: ColumnDef<T>) => {
    if (column.filterOptions) return column.filterOptions;
    if (!/(status|state|stage|type|priority|enum)/i.test(column.key)) return [];
    return [...new Set(data.map((row) => String(column.filterValueGetter?.(row) ?? getCellValue(row, column.key) ?? "")).filter(Boolean))]
      .sort()
      .map((value) => ({ label: value, value }));
  };
  const visibleColumns = columns.filter((column) => visibleColumnKeys.includes(column.key));
  const isLoading = loading || isToolbarRefreshing;
  // Not a report's count of actions, which sorts
  const isActionsColumn = (column: ColumnDef<T>) => column.key === "actions" && !column.sortable;
  const hidesActions = !hasRowActions && visibleColumns.some(isActionsColumn);
  // Last column on screen gets room for the full-screen button
  const lastShownColumnKey = visibleColumns.filter((column) => !(hidesActions && isActionsColumn(column))).slice(-1)[0]?.key;
  // Below this width the table scrolls sideways instead of squeezing columns until Actions is clipped.
  // 90px a column keeps an 11-column list inside a 1366px screen (headers wrap to two lines).
  // Each column keeps room for its header and values; together they set when the table starts to scroll sideways
  const roomyWidth = (column: ColumnDef<T>) => column.minWidth
    ?? (isActionsColumn(column) ? 132
      : /(name|employee|customer|vendor|supplier|description|remarks|reason|email|contact|address|title|subject|product|item|note)/i.test(column.key) ? 190
        : 140);
  const actionsColumn = visibleColumns.find(isActionsColumn);
  const shownColumns = visibleColumns.filter((column) => !(hidesActions && isActionsColumn(column)));
  // A list that is a little too wide for the page gets closer columns instead of a sideways scroll: each then keeps
  // its longest heading word (on one line) and what such a column usually holds
  const closeWidth = (column: ColumnDef<T>) => {
    if (isActionsColumn(column)) return roomyWidth(column);
    const longestWord = Math.max(0, ...t(column.label).split(/\s+/).map((word) => word.length));
    const heading = longestWord * 7.5 + (column.sortable || column.sortValueGetter ? 32 : 18) + (column.key === lastShownColumnKey ? 40 : 0);
    const content = column.minWidth ? Math.round(column.minWidth * 0.85)
      : /^id$|^items$|image|photo/i.test(column.key) ? 60
      : roomyWidth(column) === 190 ? 120
        : /(number|code|reference|invoiceNo|orderNo|phone|mobile)/i.test(column.key) ? 120
          : /(amount|value|total|price|cost|balance|credit|debit|salary|gross|net|paid|outstanding)/i.test(column.key) ? 108
            : /(status|stage)$/i.test(column.key) ? 132 : /(date|At$|On$)/.test(column.key) ? 100 : 76;
    return Math.max(heading, content);
  };
  const widthOf = (widths: (column: ColumnDef<T>) => number) =>
    shownColumns.reduce((total, column) => total + (isActionsColumn(column) ? 0 : widths(column)), selection ? SELECT_WIDTH : 0);
  const actionsWidth = hidesActions || !actionsColumn ? 0 : Math.max(roomyWidth(actionsColumn), actionsNeed, 118);
  const roomyTotal = widthOf(roomyWidth);
  // On a phone a list scrolls either way, and is easier to read with its usual widths
  const isClose = areaWidth > 0 && roomyTotal + actionsWidth > areaWidth && (areaWidth >= 900 || widthOf(closeWidth) + actionsWidth <= areaWidth);
  const columnMinWidth = isClose ? closeWidth : roomyWidth;
  const othersMinWidth = widthOf(columnMinWidth);
  // Headings are a little narrower than counted: a few px too many still fit
  const columnsTotal = othersMinWidth + actionsWidth;
  const tableMinWidth = Math.max(320, isClose && columnsTotal <= areaWidth * 1.1 ? Math.min(columnsTotal, areaWidth) : columnsTotal);
  // compactActions: how many buttons the page has room for beside the other columns
  const actionRoom = Math.max(3, Math.floor((areaWidth - roomyTotal - ACTIONS_PADDING + 4) / ACTION_SIZE));
  const looseActions = areaWidth > 0 && actionsWidth > areaWidth * 0.5;
  // Plain percentages of what the fixed actions column leaves: browsers ignore a calc() with % on a <col> and make all columns equal
  const proportionalWidth = (width: number) => `${(width / othersMinWidth) * 100}%`;
  const columnWidth = (column: ColumnDef<T>) => isActionsColumn(column) ? actionsWidth : proportionalWidth(columnMinWidth(column));
  const actionsHeaderClass = (column: ColumnDef<T>) =>
    isActionsColumn(column)
      ? `common-data-table__sticky-actions ${/(^|\s)!?w-/.test(column.headerClassName ?? "") ? "" : "w-[132px]"}`
      : "";

  // Typed in Arabic, the search and the column filters also find a customer, vendor or product by its Arabic name
  const arabicNames = useArabicNames([search, ...Object.values(columnFilters)].join(" "));
  const filtered = useMemo(() => {
    const matches = !externalSearch && search.trim() ? textMatcher(search, arabicNames) : null;
    const columnMatchers = new Map(columns.map((column) => [column.key, textMatcher(columnFilters[column.key] ?? "", arabicNames)]));
    return data.filter((row) => {
      if (matches && !rowMatchesSearch(row, matches, searchFields)) return false;
      return columns.every((column) => {
        const filter = columnFilters[column.key]?.trim().toLowerCase();
        if (!filter) return true;
        const value = String(column.filterValueGetter?.(row) ?? getCellValue(row, column.key) ?? "");
        return getFilterOptions(column).length ? value.toLowerCase() === filter : !!columnMatchers.get(column.key)?.(value);
      });
    });
  }, [data, search, searchFields, externalSearch, columns, columnFilters, arabicNames]);

  // Never act on a row the filters hide (or that is gone): it drops out of the selection
  useEffect(() => {
    if (!selection || selection.ids.size === 0 || loading) return;
    const listed = new Set(filtered.map((row) => row.id));
    const kept = [...selection.ids].filter((id) => listed.has(id));
    if (kept.length !== selection.ids.size) selection.onChange(new Set(kept));
  }, [filtered, selection, loading]);

  const sorted = useMemo(() => {
    if (!sortKey) return filtered;
    return applySorting(filtered, sortKey, sortOrder, columns);
  }, [filtered, sortKey, sortOrder, columns]);

  useEffect(() => {
    const calculatePageSize = () => {
      if (!tableShellRef.current || typeof window === "undefined") {
        setViewportPageSize(pageSize);
        return;
      }

      const { top } = tableShellRef.current.getBoundingClientRect();
      const tableHeaderHeight = 41;
      const paginationHeight = 57;
      const bottomPadding = 12;
      const rowHeight = 57;
      const availableHeight =
        window.innerHeight -
        top -
        tableHeaderHeight -
        paginationHeight -
        bottomPadding;
      const rowsThatFit = Math.max(1, Math.floor(availableHeight / rowHeight));

      // Never fewer than 10 rows a page (or the page's own size if smaller): a table low on a page used to
      // shrink to a few rows, so 5 requests were split over 2 pages. Pages scroll now, so the rest is reachable.
      setViewportPageSize(Math.max(Math.min(pageSize, 10), Math.min(pageSize, rowsThatFit)));
    };

    calculatePageSize();
    window.addEventListener("resize", calculatePageSize);
    window.addEventListener("orientationchange", calculatePageSize);

    return () => {
      window.removeEventListener("resize", calculatePageSize);
      window.removeEventListener("orientationchange", calculatePageSize);
    };
  }, [pageSize, searchable, toolbar, data.length, isTableFullscreen]);

  useEffect(() => {
    if (!isTableFullscreen) return;

    const originalOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || tableRootRef.current?.querySelector('[data-row-overflow][aria-expanded="true"]')) return;
      setIsTableFullscreen(false);
    };

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isTableFullscreen]);

  const effectivePageSize = Math.max(1, viewportPageSize);
  const totalPages = Math.max(1, Math.ceil(sorted.length / effectivePageSize));
  const safePage = Math.min(page, totalPages);
  const paginated = sorted.slice(
    (safePage - 1) * effectivePageSize,
    safePage * effectivePageSize,
  );
  const pageIds = paginated.map((row) => row.id).filter((id): id is number | string => id !== undefined && id !== null);
  const pageSelected = selection ? pageIds.filter((id) => selection.ids.has(id)).length : 0;
  const selectRows = (ids: (number | string)[], on: boolean) => {
    if (!selection) return;
    const next = new Set(selection.ids);
    ids.forEach((id) => {
      if (!on) next.delete(id);
      else if (next.size < selection.max) next.add(id);
    });
    selection.onChange(next);
  };
  const skeletonRowCount = Math.max(
    1,
    Math.min(
      effectivePageSize,
      paginated.length || sorted.length || data.length || 1,
    ),
  );

  const pageNumbers = useMemo(() => {
    if (totalPages <= 5)
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    if (safePage <= 3) return [1, 2, 3, 4, 5];
    if (safePage >= totalPages - 2)
      return [
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    return [safePage - 2, safePage - 1, safePage, safePage + 1, safePage + 2];
  }, [totalPages, safePage]);

  const handleSort = (key: string) => {
    if (sortKey === key) setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortOrder("asc");
    }
  };

  const handleSearch = (val: string) => {
    setSearch(val);
    setPage(1);
  };

  const handleColumnFilter = (key: string, value: string) => {
    setColumnFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  const toggleColumnVisibility = (key: string) => {
    setVisibleColumnKeys((current) => current.includes(key) ? current.filter((columnKey) => columnKey !== key) : [...current, key]);
  };

  const handleRowClick = (
    row: T,
    event: React.MouseEvent<HTMLTableRowElement>,
  ) => {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, select, textarea, [role='button']"))
      return;

    if (onRowClick) {
      onRowClick(row);
      return;
    }

    if (enableRowDetails) {
      setSelectedRow(row);
    }
  };

  const hasFilters = Boolean(search.trim()) || Object.values(columnFilters).some((value) => value?.trim());
  // The page's empty state is for a list with no records. When records exist but the search or column filters
  // hide them all, the table (and its filter row) stays so the filters can be changed or cleared.
  const showEmptyState = !isLoading && paginated.length === 0 && !(hasFilters && data.length > 0);
  const showNoMatches = !isLoading && paginated.length === 0 && !showEmptyState;
  const clearFilters = () => {
    setColumnFilters({});
    setSearch("");
    setPage(1);
    // The toolbar's search box (and a page that searches by it) clears too
    window.dispatchEvent(new CustomEvent("reusable-table:quick-search", { detail: "" }));
  };
  const selectedRowName = selectedRow && (typeof rowDetailsTitle === "function" ? rowDetailsTitle(selectedRow) : nameOfRow(selectedRow, columns));
  const detailsOf = typeof rowDetailsTitle === "string"
    ? t(rowDetailsTitle)
    : [selectedRow && t(pageInMenu()?.name ?? ""), t("Details")].filter(Boolean).join(" · ");
  const selectedRowSubtitle = typeof rowDetailsSubtitle === "function" ? selectedRow && rowDetailsSubtitle(selectedRow) : rowDetailsSubtitle;
  const selectedDetailEntries = selectedRow
    ? getDetailEntries(selectedRow, columns, hiddenDetailKeys,
        typeof detailLabels === "function" ? detailLabels(selectedRow) : detailLabels || {})
    : [];
  const summaryEntries = selectedDetailEntries
    .filter((entry) => isDashboardHighlight(entry.value))
    .slice(0, 4);
  const summaryKeys = new Set(summaryEntries.map((entry) => entry.key));
  const otherEntries = selectedDetailEntries.filter(
    (entry) => !summaryKeys.has(entry.key),
  );
  // Lists and long texts take a row each, after the small values
  const smallEntries = otherEntries.filter((entry) => !isWideDetail(entry.value));
  const informationEntries = [...smallEntries, ...otherEntries.filter((entry) => isWideDetail(entry.value))];
  // A field is at least 200px wide; the 90 is what the drawer and its card leave at the sides
  const perRow = fieldsPerRow(smallEntries.length, Math.max(1, Math.floor((Math.min(drawerWidth, window.innerWidth) - 90) / 210)));

  return (
    <div
      ref={tableRootRef}
      data-reusable-table="true"
      style={
        isTableFullscreen ? { left: `${tableWorkspaceLeft}px` } : undefined
      }
      className={[
        isTableFullscreen
          ? "fixed top-14 right-0 bottom-0 z-[100] flex flex-col overflow-hidden border border-gray-200 bg-white shadow-2xl dark:border-gray-800 dark:bg-gray-900"
          : "my-[3px]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {(showSearchBox || toolbar) && (
        <div className="my-[3px] flex flex-col gap-[3px] sm:flex-row items-start sm:items-center justify-between">
          {showSearchBox && (
            <div className="relative flex-1 max-w-md w-full">
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder={t(searchPlaceholder)}
                className="h-10 w-full rounded-lg border border-gray-300 bg-white pl-10 pr-9 text-sm text-gray-900 transition-all placeholder:text-gray-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500"
              />
              {search && (
                <button
                  onClick={() => handleSearch("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          {toolbar && (
            <div className="flex items-center gap-2 shrink-0">{toolbar}</div>
          )}
        </div>
      )}

      {selection?.bar}

      {showEmptyState && loadError && data.length === 0 ? (
        <LoadProblem message={apiError(loadError, "This list couldn't be loaded")} onRetry={onRetry} size="page" card />
      ) : showEmptyState ? (
        <div className="flex min-h-[340px] items-start justify-center pb-0 pt-0 text-center sm:min-h-[390px] lg:min-h-[430px] xl:min-h-[460px]">
          {emptyState ? (
            <div className="table-empty-with-image flex flex-col items-center justify-center">
              <EmptyImage />
              {emptyState}
            </div>
          ) : (
            <DefaultEmpty />
          )}
        </div>
      ) : (
        <div
          ref={tableShellRef}
          className={[
            "common-data-table relative rounded-lg border border-[var(--page-edge)] bg-[var(--page-paper)] [box-shadow:var(--page-shadow)] dark:border-gray-800 dark:bg-gray-900",
            hidesActions ? "common-data-table--no-row-actions" : "",
            looseActions ? "common-data-table--loose-actions" : "",
            isClose ? "common-data-table--close" : "",
            isTableFullscreen
              ? "flex min-h-0 flex-1 flex-col overflow-hidden"
              : "overflow-visible",
          ].join(" ")}
        >
          <button
            type="button"
            onClick={() => setIsTableFullscreen((current) => !current)}
            className="absolute right-2 top-1.5 z-10 inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-cyan-700 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-cyan-300"
            title={t(
              isTableFullscreen
                ? "Exit full screen (Esc)"
                : "View table in full screen"
            )}
            aria-label={t(
              isTableFullscreen
                ? "Exit table full screen"
                : "View table in full screen"
            )}
          >
            {isTableFullscreen ? (
              <ArrowsPointingInIcon className="h-4 w-4" />
            ) : (
              <ArrowsPointingOutIcon className="h-4 w-4" />
            )}
          </button>
          {showColumnPicker && (
            <div className="common-data-table__column-picker" style={columnPickerPosition ? { position: "fixed", left: columnPickerPosition.left, top: columnPickerPosition.top } : undefined} role="dialog" aria-label="Choose visible columns">
              <p>{t("Columns")}</p>
              {columns.map((column) => (
                <label key={column.key}>
                  <input type="checkbox" checked={visibleColumnKeys.includes(column.key)} onChange={() => toggleColumnVisibility(column.key)} />
                  <span>{t(column.label)}</span>
                </label>
              ))}
            </div>
          )}
          <div className={`common-data-table__scroll-wrap ${isTableFullscreen ? "flex min-h-0 flex-1 flex-col" : "relative"}`}>
          {/* More columns off to the side: a soft fade and a button, so nothing seems to hide under Actions */}
          {moreColumns.right && (
            <button type="button" onClick={() => scrollColumns(1)} aria-label={t("Show more columns")} title={t("More columns")}
              className="common-data-table__more common-data-table__more--right"
              style={{ insetInlineEnd: looseActions ? 0 : actionsWidth }}>
              <ChevronRightIcon style={{ fontSize: 18 }} />
            </button>
          )}
          {moreColumns.left && (
            <button type="button" onClick={() => scrollColumns(-1)} aria-label={t("Show earlier columns")} title={t("Earlier columns")}
              className="common-data-table__more common-data-table__more--left">
              <ChevronLeftIcon style={{ fontSize: 18 }} />
            </button>
          )}
          <div
            ref={scrollAreaRef}
            className={
              isTableFullscreen
                ? "common-data-table__scroll min-h-0 flex-1 overflow-auto"
                : "common-data-table__scroll relative overflow-x-auto overflow-y-visible"
            }
          >
            <table
              className="w-full table-fixed divide-y divide-gray-200 dark:divide-gray-800"
              style={{ minWidth: tableMinWidth }}
            >
              {/* Column widths in proportion to their minimums; extra room on wide screens is shared out */}
              <colgroup>
                {selection && <col style={{ width: proportionalWidth(SELECT_WIDTH) }} />}
                {visibleColumns.map((col) => (
                  <col key={col.key} style={{ width: columnWidth(col) }} />
                ))}
              </colgroup>
              <thead className="bg-[var(--page-wash)] dark:bg-gray-800/70">
                <tr>
                  {selection && (
                    <th className="px-3 py-3 text-left">
                      <input type="checkbox" aria-label={t("Select the rows on this page")}
                        checked={pageIds.length > 0 && pageSelected === pageIds.length}
                        ref={(box) => { if (box) box.indeterminate = pageSelected > 0 && pageSelected < pageIds.length; }}
                        onChange={() => selectRows(pageIds, pageSelected < pageIds.length)}
                        className="h-4 w-4 rounded border-gray-300 text-cyan-600" />
                    </th>
                  )}
                  {visibleColumns.map((col) => (
                    <th
                      key={col.key}
                      onClick={() => col.sortable && handleSort(col.key)}
                      className={[
                        "px-3 py-3 text-xs font-semibold uppercase tracking-wider text-black select-none dark:text-gray-100",
                        align === "center"
                          ? "text-center"
                          : align === "right"
                            ? "text-right"
                            : "text-left",
                        col.sortable
                          ? "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                          : "",
                        col.headerClassName ?? "",
                        actionsHeaderClass(col),
                        col.key === lastShownColumnKey ? "!pr-12" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      <span
                        className={`inline-flex min-w-0 max-w-full items-center gap-1.5 ${align === "center" ? "justify-center w-full" : align === "right" ? "justify-end w-full" : ""}`}
                      >
                        <span className="line-clamp-2 break-normal leading-tight" data-table-tooltip={t(col.label)}>
                          {t(col.label)}
                        </span>
                        {col.sortable &&
                          (sortKey === col.key ? (
                            sortOrder === "asc" ? (
                              <ArrowUpIcon className="h-3.5 w-3.5 text-cyan-600" />
                            ) : (
                              <ArrowDownIcon className="h-3.5 w-3.5 text-cyan-600" />
                            )
                          ) : (
                            <ChevronUpDownIcon className="h-3.5 w-3.5 text-gray-300 dark:text-gray-500" />
                          ))}
                      </span>
                    </th>
                  ))}
                </tr>
                {showColumnFilters && (
                  <tr className="common-data-table__filters">
                    {selection && <th />}
                    {visibleColumns.map((column) => {
                      const options = getFilterOptions(column);
                      const canFilter = column.filterable !== false && column.key !== "actions";
                      return (
                        <th key={`${column.key}-filter`} className={`px-2 py-2 ${isActionsColumn(column) ? "common-data-table__sticky-actions" : ""}`}>
                          {canFilter && options.length > 0 ? (
                            <select value={columnFilters[column.key] ?? ""} onChange={(event) => handleColumnFilter(column.key, event.target.value)} aria-label={`${t("Filter")} ${t(column.label)}`}>
                              <option value="">{t("All")}</option>
                              {options.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
                            </select>
                          ) : canFilter ? (
                            <input type="search" value={columnFilters[column.key] ?? ""} onChange={(event) => handleColumnFilter(column.key, event.target.value)} placeholder={`${t("Search")} ${t(column.label)}`} aria-label={`${t("Search")} ${t(column.label)}`} />
                          ) : null}
                        </th>
                      );
                    })}
                  </tr>
                )}
              </thead>

              {/* Body */}
              <tbody className="bg-[var(--page-paper)] divide-y divide-[var(--page-line)] dark:divide-gray-800 dark:bg-gray-900">
                {isLoading
                  ? Array.from({ length: skeletonRowCount }).map((_, i) => (
                      <SkeletonRow key={i} cols={visibleColumns.length - (hidesActions ? 1 : 0) + (selection ? 1 : 0)} />
                    ))
                  : paginated.map((row, idx) => (
                      <tr
                        key={row.id ?? `row-${idx}`}
                        onClick={(event) => handleRowClick(row, event)}
                        className={[
                          "transition-colors hover:bg-[var(--page-hover)] dark:hover:bg-gray-800/60",
                          onRowClick || enableRowDetails
                            ? "cursor-pointer"
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                        style={{ animationDelay: `${idx * 40}ms` }}
                      >
                        {selection && (
                          // A click beside the box doesn't open the row
                          <td className="px-3 py-2" onClick={(event) => event.stopPropagation()}>
                            {row.id !== undefined && row.id !== null && (
                              <input type="checkbox" aria-label={t("Select this row")} checked={selection.ids.has(row.id)}
                                disabled={!selection.ids.has(row.id) && selection.ids.size >= selection.max}
                                onChange={(event) => selectRows([row.id as number | string], event.target.checked)}
                                className="h-4 w-4 rounded border-gray-300 text-cyan-600" />
                            )}
                          </td>
                        )}
                        {visibleColumns.map((col) =>
                          (() => {
                            const value = getCellValue(row, col.key);
                            const tooltipContent = col.tooltipContent?.(row, value) || (col.render ? getCellTitle(value) : undefined);
                            const cellContent = col.render
                              ? col.render(row, value)
                              : renderDefaultCell(value);
                            return (
                              <td
                                key={col.key}
                                className={[
                                  "px-3 py-2 text-sm text-gray-700 dark:text-gray-300",
                                  isActionsColumn(col)
                                    ? "common-data-table__sticky-actions whitespace-nowrap"
                                    : "overflow-hidden text-ellipsis",
                                  align === "center"
                                    ? "text-center"
                                    : align === "right"
                                      ? "text-right"
                                      : "text-left",
                                  col.className ?? "",
                                ]
                                  .filter(Boolean)
                                  .join(" ")}
                              >
                                <div
                                  className={`min-w-0 max-w-full ${align === "center" ? "flex justify-center text-center items-center" : align === "right" ? "flex justify-end text-right items-center" : ""}`}
                                  data-table-tooltip={tooltipContent}
                                >
                                  {isActionsColumn(col) ? (
                                    <div data-row-actions className={`w-max ${/text-(right|end)/.test(col.className ?? "") ? "ms-auto" : ""}`}
                                      style={{ maxWidth: Math.max(ACTIONS_MAX, col.minWidth ?? 0) }}>
                                      {col.compactActions ? renderRowActions(cellContent, actionRoom) : cellContent}
                                    </div>
                                  ) : cellContent}
                                </div>
                              </td>
                            );
                          })(),
                        )}
                      </tr>
                    ))}
                {showNoMatches && (
                  <tr>
                    <td colSpan={visibleColumns.length - (hidesActions ? 1 : 0) + (selection ? 1 : 0)} className="px-4 py-10 text-center">
                      <p className="text-sm text-gray-500 dark:text-gray-400">{t("No records match the search or filters")}</p>
                      <button type="button" onClick={clearFilters} className="mt-2 text-xs font-medium text-cyan-600 hover:text-cyan-700 hover:underline">
                        {t("Clear filters")}
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          </div>

          {!isLoading && sorted.length > 0 && (
            <div className="flex flex-col items-center justify-between gap-2.5 px-4 py-3 sm:flex-row sm:items-center border-t border-gray-100 dark:border-gray-800">
              <p className="text-xs text-gray-500 shrink-0 dark:text-gray-400">
                {/* "Showing 1–3 of 3 results": the rows on this page, of all of them */}
                {t("Showing")}{" "}
                <span className="font-medium text-gray-700 dark:text-gray-200">
                  {(safePage - 1) * effectivePageSize + 1}–{Math.min(safePage * effectivePageSize, sorted.length)}
                </span>{" "}
                {t("of")}{" "}
                <span className="font-medium text-gray-700 dark:text-gray-200">
                  {sorted.length}
                </span>{" "}
                {t("results")}
              </p>

              <div className="flex max-w-full items-center gap-1 overflow-x-auto pb-0.5">
                {/* First */}
                <button
                  onClick={() => setPage(1)}
                  disabled={safePage === 1}
                  title={t("First page")}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <FirstPageIcon className="rtl:rotate-180" style={{ fontSize: 18 }} />
                </button>

                {/* Previous */}
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  title={t("Previous page")}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <ChevronLeftIcon className="rtl:rotate-180" style={{ fontSize: 18 }} />
                </button>

                {/* Page number buttons */}
                {pageNumbers.map((num) => (
                  <button
                    key={num}
                    onClick={() => setPage(num)}
                    className={[
                      "w-8 h-8 rounded-lg text-xs font-medium transition-colors border",
                      safePage === num
                        ? "border-cyan-500 text-cyan-600 bg-white font-semibold dark:bg-cyan-950/30 dark:text-cyan-300"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800",
                    ].join(" ")}
                  >
                    {num}
                  </button>
                ))}

                {/* Next */}
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  title={t("Next page")}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <ChevronRightIcon className="rtl:rotate-180" style={{ fontSize: 18 }} />
                </button>

                {/* Last */}
                <button
                  onClick={() => setPage(totalPages)}
                  disabled={safePage === totalPages}
                  title={t("Last page")}
                  className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors dark:border-gray-700 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-gray-800"
                >
                  <LastPageIcon className="rtl:rotate-180" style={{ fontSize: 18 }} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <RecordDetailDrawer
        isOpen={Boolean(selectedRow) && !suspendRowDetails}
        title={selectedRowName || detailsOf}
        subtitle={selectedRowSubtitle ?? (selectedRowName && detailsOf)}
        onClose={() => setSelectedRow(null)}
        // Edit (and other actions) sit in the header, right next to the close button.
        headerActions={selectedRow && rowDetailsActions ? rowDetailsActions(selectedRow) : undefined}
        drawerWidth={drawerWidth}
        isResizing={isDrawerResizing}
        resizeHandle={<button type="button" className="record-detail-drawer__resize-handle" onPointerDown={(event) => { event.preventDefault(); setIsDrawerResizing(true); }} aria-label={t("Resize drawer")} />}
      >
      {selectedRow && (
          <div className="record-detail-dashboard">
            {summaryEntries.length > 0 && (
              <section className="record-detail-dashboard__summary" aria-label="Record summary">
                {summaryEntries.map((entry) => (
                  <div key={entry.key} className="record-detail-dashboard__metric">
                    <span>{entry.label}</span>
                    <strong>{renderDetailValue(entry.value, 0, entry.key)}</strong>
                  </div>
                ))}
              </section>
      )}
            {informationEntries.length > 0 && (
              <DrawerSection title={t("Details")}>
                <dl className="record-detail-drawer__details">
                  {informationEntries.map((entry, index) => (
                    <div key={entry.key} className="record-detail-drawer__field" style={{ "--per-row": perRow[index] ?? 1 } as React.CSSProperties}>
                      <dt>{entry.label}</dt>
                      <dd>{renderDetailValue(entry.value, 0, entry.key)}</dd>
                    </div>
                  ))}
                </dl>
              </DrawerSection>
            )}
            {rowDetailsExtra?.(selectedRow)}
          </div>
        )}
      </RecordDetailDrawer>
      <TableExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        data={filtered}
        columns={visibleColumns}
        mode={exportMode}
      />
    </div>
  );
}

// Native tables with mixed text and icon controls can use the same layout.
ReusableTable.renderRowActions = renderRowActions;

export default ReusableTable;
