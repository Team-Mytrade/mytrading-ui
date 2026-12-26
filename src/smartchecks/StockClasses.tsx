import { useState } from "react";
import { Link } from "react-router-dom";
import { formatDate, formatMoney, formatNumber } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { masterLink } from "./masterLinks";
import { st } from "./smartCheckWords";

/**
 * ABC Analysis → items by value (A, B, C) and by how steadily they sell (X, Y, Z) over the last 52 weeks, and how to stock
 * each class. A click on a class shows its items. Shows nothing while the check is off, or without any sales.
 */

interface Item {
  productId: number; productCode: string | null; productName: string | null; abc: string; xyz: string | null; variation: number | null;
  quantitySold: number; value: number; stockQuantity: number; stockValue: number; weeksOfStock: number | null;
}
interface View { on: boolean; from: string; to: string; items: Item[]; total: number }

const VALUES = ["A", "B", "C"];
const SELLS: Record<string, string> = { X: "Steady", Y: "Ups and downs", Z: "Now and then" };
const FIRST = 10;

const policy = (key: string): string | null => {
  switch (key) {
    case "AX": return st("Worth a lot and steady. Keep a small safety stock and order often, by the forecast.");
    case "AY": return st("Worth a lot, with ups and downs. Keep a larger safety stock and look at it every week.");
    case "AZ": return st("Worth a lot but hard to foresee. Stock little: order against customers' orders, or agree quick delivery with the vendor.");
    case "BX": return st("Steady. Let the reorder suggestions order it; a small safety stock is enough.");
    case "BY": return st("Keep a normal safety stock and look at it every month.");
    case "BZ": return st("Hard to foresee. Keep a little, and order the rest when a customer asks.");
    case "CX": return st("Low value and steady. Order rarely and in larger lots.");
    case "CY": return st("Low value. Keep enough for a few months and spend little time on it.");
    case "CZ": return st("Low value and sells now and then. Order only on request, and think about dropping it.");
    case "NEW": return st("On sale for less than 12 weeks, so it can't be said yet how steadily they sell.");
    case "NONE": return st("In stock, but nothing sold in 52 weeks. Sell it off, return it or write it off.");
    default: return null;
  }
};
const cellOf = (i: Item) => (i.abc === "NONE" ? "NONE" : i.xyz ? i.abc + i.xyz : "NEW");
const sum = (items: Item[], of: (i: Item) => number) => items.reduce((s, i) => s + (Number(of(i)) || 0), 0);
const LINK = "text-xs text-cyan-700 underline dark:text-cyan-400";
const NOTE = "text-xs text-slate-500 dark:text-gray-400";

export default function StockClasses() {
  const view = useCheck<View>("/v1/api/inventory/reports/stock-classes");
  const [cell, setCell] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  if (!view?.on || !view.items.some((i) => i.abc !== "NONE")) return null;

  const cells = new Map<string, Item[]>();
  view.items.forEach((i) => cells.set(cellOf(i), [...(cells.get(cellOf(i)) ?? []), i]));
  const pick = (key: string) => { setCell(cell === key ? null : key); setAll(false); };
  // The most money in stock first
  const items = cell ? [...(cells.get(cell) ?? [])].sort((a, b) => Number(b.stockValue) - Number(a.stockValue)) : [];
  const title = (key: string) => (key === "NEW" ? st("Too new") : key === "NONE" ? st("No sales") : st("Class {name}", { name: key }));

  const button = (key: string) => {
    const list = cells.get(key) ?? [];
    return (
      <button type="button" aria-pressed={cell === key} disabled={list.length === 0} onClick={() => pick(key)}
        className={`h-full w-full rounded-lg border px-2 py-1.5 text-start text-xs disabled:opacity-50 ${cell === key ? "border-cyan-500 bg-cyan-50 dark:bg-cyan-950/40" : "border-slate-200 hover:border-cyan-400 dark:border-gray-700"}`}>
        <span className="block font-semibold text-slate-800 dark:text-white">{title(key)}</span>
        <span className="block text-slate-600 dark:text-gray-300">{st("Items: {n}", { n: formatNumber(list.length, 0) })}</span>
        <span className="block text-slate-500 dark:text-gray-400">{st("In stock: {value}", { value: formatMoney(sum(list, (i) => i.stockValue)) })}</span>
      </button>
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="stock-classes" aria-label={st("Stock classes")}>
      <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Stock classes")}</h2>
      <p className={NOTE}>{st("By value and by how steadily they sell, from {from} to {to}, whatever period is chosen above. Click a class to see how to stock it.", { from: formatDate(view.from), to: formatDate(view.to) })}</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[30rem] table-fixed border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="w-14 text-start font-semibold text-slate-500 dark:text-gray-400">{st("Value")}</th>
              {Object.entries(SELLS).map(([key, label]) => <th key={key} scope="col" className="text-start font-semibold text-slate-500 dark:text-gray-400">{key} · {st(label)}</th>)}
            </tr>
          </thead>
          <tbody>
            {VALUES.map((abc) => (
              <tr key={abc}>
                <th scope="row" className="text-start text-sm font-semibold text-slate-700 dark:text-gray-200">{abc}</th>
                {Object.keys(SELLS).map((xyz) => <td key={xyz} className="align-top">{button(abc + xyz)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(cells.has("NEW") || cells.has("NONE")) && (
        <div className="mt-1 flex flex-wrap gap-2">{["NEW", "NONE"].filter((k) => cells.has(k)).map((k) => <div key={k} className="w-44">{button(k)}</div>)}</div>
      )}
      {cell && items.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-2 dark:border-gray-800">
          <p className="text-sm text-slate-700 dark:text-gray-200"><span className="font-semibold">{title(cell)}:</span> {policy(cell)}</p>
          <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
            {(all ? items : items.slice(0, FIRST)).map((i) => {
              const name = i.productName ?? i.productCode ?? `#${i.productId}`;
              return (
                <li key={i.productId} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1 text-xs text-slate-600 dark:text-gray-300">
                  <Link to={masterLink("products", i.productId, name, false)} className="min-w-0 break-words text-sm text-cyan-700 hover:underline dark:text-cyan-400">
                    {i.productCode && i.productName && <><bdi dir="ltr" className="font-semibold">{i.productCode}</bdi> · </>}{name}
                  </Link>
                  <span>
                    {st("In stock: {value}", { value: formatMoney(Number(i.stockValue)) })}
                    {i.weeksOfStock != null && <> · {st("lasts {n} weeks", { n: formatNumber(Number(i.weeksOfStock), 1) })}</>}
                    {i.variation != null && <> · {st("varies by {n}%", { n: i.variation })}</>}
                  </span>
                </li>
              );
            })}
          </ul>
          {items.length > FIRST && <button type="button" className={`mt-1 ${LINK}`} onClick={() => setAll(!all)}>{all ? st("Show fewer") : st("Show {n}", { n: items.length })}</button>}
        </div>
      )}
    </section>
  );
}
