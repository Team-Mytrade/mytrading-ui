// COM-5 (backlog 7.1.8): a designed report, run in the browser on what its source gives the person.
import { CustomField, fieldLabel, findCustomValues, shownValue } from "../../../customfields/customFields";
import type { PeriodPreset } from "../../../company/periods";
import { ColumnKind, Row, Source, SourceColumn } from "./sources";

export type Operator = "contains" | "is" | "not" | "empty" | "filled" | "eq" | "gt" | "lt" | "gte" | "lte" | "before" | "after";
export type Measure = "count" | "sum" | "avg" | "min" | "max";
export type DateUnit = "day" | "month" | "year";

export interface Filter {
  key: string;
  op: Operator;
  value?: string;
}

/** What is saved. Custom fields are "cf:<field number>". */
export interface Design {
  source: string;
  columns: string[];
  filters: Filter[];
  /** none: the rows themselves. */
  groupBy?: string | null;
  dateUnit?: DateUnit;
  measures: { key: string; fn: Measure }[];
  sort?: { key: string; desc: boolean } | null;
  period?: PeriodPreset | "all" | null;
  chart?: boolean;
  limit?: number | null;
}

export interface Column extends SourceColumn {
  custom?: CustomField;
}

export const CF = "cf:";

/** The source's columns and the custom fields of its records. */
export const columnsOf = (source: Source, fields: CustomField[]): Column[] => [
  ...source.columns,
  ...(source.record ? fields.filter((f) => f.recordType === source.record) : []).map((f): Column => ({
    key: `${CF}${f.id}`,
    label: fieldLabel(f),
    kind: f.type === "NUMBER" ? "number" : f.type === "DATE" ? "date" : "text",
    custom: f,
    value: (row) => {
      const v = (row.__cf as Record<string, string> | undefined)?.[f.id];
      if (v === undefined) return null;
      return f.type === "NUMBER" ? Number(v) : f.type === "YES_NO" || f.type === "CHOICE" ? shownValue(f, v) : v;
    },
  })),
];

export const usedKeys = (d: Design) => new Set([
  ...d.columns, ...d.filters.map((f) => f.key), ...(d.groupBy ? [d.groupBy] : []), ...d.measures.map((m) => m.key), ...(d.sort ? [d.sort.key] : []),
]);

/** Reads the source and, when the design uses them, the rows' custom fields. */
export const loadRows = async (source: Source, design: Design, from: string, to: string): Promise<Row[]> => {
  let rows = await source.load(from, to);
  if (source.dateKey && from && to && !source.needsDates) {
    const at = source.columns.find((c) => c.key === source.dateKey)!;
    rows = rows.filter((r) => {
      const v = String(at.value(r) ?? "").slice(0, 10);
      return v >= from && v <= to;
    });
  }
  if (source.record && source.idOf && [...usedKeys(design)].some((k) => k.startsWith(CF))) {
    const ids = [...new Set(rows.map(source.idOf).filter((id): id is number => !!id && Number.isFinite(id)))];
    const values = ids.length ? await findCustomValues(source.record, ids) : {};
    rows = rows.map((r) => {
      const id = source.idOf!(r);
      return id ? { ...r, __cf: values[id] ?? {} } : r;
    });
  }
  return rows;
};

const numberOf = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};
const textOf = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export const OPERATORS: Record<ColumnKind, Operator[]> = {
  text: ["contains", "is", "not", "empty", "filled"],
  number: ["eq", "gt", "lt", "gte", "lte", "empty", "filled"],
  money: ["eq", "gt", "lt", "gte", "lte", "empty", "filled"],
  date: ["is", "before", "after", "empty", "filled"],
};

const passes = (column: Column, f: Filter, row: Row): boolean => {
  const v = column.value(row);
  const empty = v === null || v === undefined || v === "";
  if (f.op === "empty") return empty;
  if (f.op === "filled") return !empty;
  const want = (f.value ?? "").trim();
  if (column.kind === "number" || column.kind === "money") {
    const n = numberOf(v);
    const w = numberOf(want);
    if (n === null || w === null) return false;
    return f.op === "eq" ? n === w : f.op === "gt" ? n > w : f.op === "lt" ? n < w : f.op === "gte" ? n >= w : n <= w;
  }
  const s = textOf(v);
  if (column.kind === "date") {
    const d = s.slice(0, 10);
    if (!d) return false;
    return f.op === "before" ? d < want : f.op === "after" ? d > want : d === want;
  }
  const a = s.toLowerCase();
  const b = want.toLowerCase();
  return f.op === "contains" ? a.includes(b) : f.op === "is" ? a === b : a !== b;
};

export interface Result {
  /** One per group, or the rows themselves. */
  rows: Row[];
  /** What the table shows, in order. */
  columns: Column[];
  /** Totals of the number columns (money in a document currency only when it is one currency). */
  totals: Row | null;
  /** Money of several currencies was split by currency. */
  splitByCurrency: boolean;
  count: number;
}

const groupLabel = (column: Column, v: unknown, unit: DateUnit) => {
  const s = textOf(v);
  if (column.kind !== "date" || !s) return s;
  return unit === "year" ? s.slice(0, 4) : unit === "month" ? s.slice(0, 7) : s.slice(0, 10);
};

export const MEASURE_LABEL: Record<Measure, string> = { count: "Count", sum: "Total", avg: "Average", min: "Lowest", max: "Highest" };

const aggregate = (fn: Measure, values: number[]) => {
  if (fn === "count") return values.length;
  if (!values.length) return null;
  if (fn === "sum") return values.reduce((a, b) => a + b, 0);
  if (fn === "avg") return values.reduce((a, b) => a + b, 0) / values.length;
  return fn === "min" ? Math.min(...values) : Math.max(...values);
};

export const run = (all: Column[], design: Design, input: Row[]): Result => {
  const byKey = new Map(all.map((c) => [c.key, c]));
  const filters = design.filters.filter((f) => byKey.has(f.key));
  const rows = input.filter((r) => filters.every((f) => passes(byKey.get(f.key)!, f, r)));
  const group = design.groupBy ? byKey.get(design.groupBy) : undefined;
  let result: Result;

  if (!group) {
    const columns = design.columns.map((k) => byKey.get(k)).filter((c): c is Column => !!c);
    const totals: Row = {};
    let any = false;
    for (const c of columns) {
      if (c.kind !== "number" && c.kind !== "money") continue;
      if (c.kind === "money" && c.currency && new Set(rows.map((r) => c.currency!(r) ?? "")).size > 1) continue;
      totals[c.key] = rows.reduce((sum, r) => sum + (numberOf(c.value(r)) ?? 0), 0);
      any = true;
    }
    result = { rows: rows.map((r, i) => ({ ...r, __id: i })), columns, totals: any ? totals : null, splitByCurrency: false, count: rows.length };
  } else {
    const unit = design.dateUnit ?? "month";
    const measures = design.measures.filter((m) => m.fn === "count" || byKey.has(m.key));
    // Amounts in different currencies are never added together: each currency gets its own line
    const currencyOf = measures.map((m) => byKey.get(m.key)).find((c) => c?.kind === "money" && c.currency)?.currency;
    const split = !!currencyOf && new Set(rows.map((r) => currencyOf(r) ?? "")).size > 1;
    const groups = new Map<string, { label: string; currency: string; rows: Row[] }>();
    for (const r of rows) {
      const label = groupLabel(group, group.value(r), unit);
      const currency = split ? textOf(currencyOf!(r)) : "";
      const key = `${label}\u0000${currency}`;
      if (!groups.has(key)) groups.set(key, { label, currency, rows: [] });
      groups.get(key)!.rows.push(r);
    }
    const measureColumns: Column[] = measures.map((m) => {
      const source = byKey.get(m.key);
      const kind: ColumnKind = m.fn === "count" ? "number" : source?.kind === "money" ? "money" : "number";
      return {
        key: `${m.fn}:${m.key}`, kind, label: m.fn === "count" ? MEASURE_LABEL.count : `${MEASURE_LABEL[m.fn]} · ${source?.label ?? m.key}`,
        currency: kind === "money" && source?.currency && split ? (row: Row) => row.__currency as string : undefined,
        value: (row: Row) => row[`${m.fn}:${m.key}`],
      };
    });
    const out: Row[] = [...groups.values()].map((g, i) => {
      const row: Row = { __id: i, __group: g.label, __currency: g.currency };
      measures.forEach((m) => {
        const source = byKey.get(m.key);
        const values = m.fn === "count" ? g.rows.map(() => 1) : g.rows.map((r) => numberOf(source!.value(r))).filter((n): n is number => n !== null);
        row[`${m.fn}:${m.key}`] = aggregate(m.fn, values);
      });
      return row;
    });
    const groupColumn: Column = { ...group, key: "__group", value: (row) => row.__group, kind: group.kind === "date" ? "text" : group.kind };
    const currencyColumn: Column[] = split ? [{ key: "__currency", label: "Currency", kind: "text", value: (row) => row.__currency }] : [];
    const totals: Row = {};
    measures.forEach((m) => {
      const c = measureColumns.find((x) => x.key === `${m.fn}:${m.key}`)!;
      if ((m.fn === "count" || m.fn === "sum") && !(c.kind === "money" && split)) {
        totals[c.key] = out.reduce((sum, r) => sum + (numberOf(r[c.key]) ?? 0), 0);
      }
    });
    result = { rows: out, columns: [groupColumn, ...currencyColumn, ...measureColumns], totals: Object.keys(totals).length ? totals : null, splitByCurrency: split, count: rows.length };
  }

  const sortKey = design.sort?.key;
  const sortColumn = result.columns.find((c) => c.key === sortKey || (sortKey && c.key.endsWith(`:${sortKey}`)))
    ?? (group ? result.columns[0] : undefined);
  if (sortColumn) {
    const desc = design.sort?.desc ?? false;
    const numeric = sortColumn.kind === "number" || sortColumn.kind === "money";
    result.rows.sort((a, b) => {
      const x = sortColumn.value(a);
      const y = sortColumn.value(b);
      const order = numeric ? (numberOf(x) ?? -Infinity) - (numberOf(y) ?? -Infinity) : textOf(x).localeCompare(textOf(y));
      return desc ? -order : order;
    });
  }
  if (design.limit && design.limit > 0) result.rows = result.rows.slice(0, design.limit);
  return result;
};

export const emptyDesign = (source: Source): Design => ({
  source: source.id,
  columns: source.columns.slice(0, 6).map((c) => c.key),
  filters: [],
  groupBy: null,
  dateUnit: "month",
  measures: [{ key: "", fn: "count" }],
  sort: null,
  period: source.dateKey ? "this-month" : "all",
  chart: true,
  limit: null,
});
