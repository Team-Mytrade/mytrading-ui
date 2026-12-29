import type { ReactNode } from "react";
import { type ColumnDef, formatBooleanFor, formatDisplayText, formatMoney, isMoneyLikeKey } from "../../../components/common/Table";
import { formatNumber } from "../../../company/format";
import { RecordLink, StatusPill } from "./cells";
import type { PurchaseRecord, PurchaseResourceConfig, ResourceColumn } from "./types";
import { columnValue, formatCellValue, getValue } from "./values";

const ACTIVE_FILTER = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
];

const isText = (value: unknown): value is string | number => typeof value === "string" || typeof value === "number";

const exportValue = (row: PurchaseRecord, column: ResourceColumn) => {
  if (column.exportValue) return column.exportValue(row);
  const shown = column.render?.(row);
  if (isText(shown)) return shown;
  const value = getValue(row, column.key);
  if (value == null || value === "") return "--";
  if (typeof value === "boolean") return formatBooleanFor(column.key, value);
  if (typeof value === "number") return isMoneyLikeKey(column.key) ? formatMoney(value) : formatNumber(value);
  if (typeof value === "object") return Array.isArray(value) ? value.length : formatCellValue(value);
  return formatDisplayText(String(value));
};

/** The text as shown, not the raw value (a date in the company's format, a status by name). */
const tooltipText = (row: PurchaseRecord, column: ResourceColumn) => {
  const text = String(exportValue(row, column));
  return text === "--" ? undefined : text;
};

const filterValue = (row: PurchaseRecord, column: ResourceColumn) => {
  const value = getValue(row, column.key);
  if (column.key === "active") return value ? "active" : "inactive";
  if (typeof value === "boolean") return value ? "yes" : "no";
  return columnValue(row, column);
};

const filterOptionsOf = (config: PurchaseResourceConfig, column: ResourceColumn) => {
  if (column.filterOptions) return column.filterOptions;
  if (column.key === "active") return ACTIVE_FILTER;
  return config.statusActions
    ?.find((field) => field.name === column.key)
    ?.options.map((option) => ({ label: option.label, value: String(option.value) }));
};

const plainCell = (row: PurchaseRecord, column: ResourceColumn): ReactNode => {
  const value = getValue(row, column.key);
  const shown = column.render?.(row);
  const link = column.link?.(row);
  if (link) return <RecordLink {...link} text={isText(shown) ? shown : formatCellValue(value)} />;
  if (column.render) return shown;
  if (typeof value === "boolean") return <StatusPill active={value} />;
  return <span className="text-sm text-gray-700">{formatCellValue(value)}</span>;
};

/** The config's columns for the table. renderCell draws the cells with controls, or returns undefined for a plain one. */
export const tableColumns = (
  config: PurchaseResourceConfig,
  renderCell: (row: PurchaseRecord, column: ResourceColumn) => ReactNode | undefined
): ColumnDef<PurchaseRecord>[] =>
  config.columns.map((column) => ({
    key: column.key,
    label: column.label,
    sortable: column.sortable ?? true,
    className: column.className,
    headerClassName: column.headerClassName,
    minWidth: column.minWidth,
    detailFormatter: column.detailFormatter ?? column.render,
    sortValueGetter: column.sortValueGetter ?? ((row) => columnValue(row, column)),
    exportValueGetter: (row) => exportValue(row, column),
    tooltipContent: (row) => tooltipText(row, column),
    filterOptions: filterOptionsOf(config, column),
    filterValueGetter: (row) => filterValue(row, column),
    render: (row) => renderCell(row, column) ?? plainCell(row, column),
  }));
