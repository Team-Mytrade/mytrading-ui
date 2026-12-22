// The yearly CO2 statement (LEAD-17 step 3): the figures and sentences the page, the one-page PDF and the Excel file share, so
// all three say the same, in the screen language.
import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { fitLogo } from "../../../components/common/export";
import { brandShade } from "../../../company/brand";
import { companyAddressLines, loadCompany, loadCompanyLogo } from "../../../company/companyApi";
import { formatDate, formatMonth, formatNumber, pdfText } from "../../../company/format";
import { changeOf, daysBetween } from "../../../company/periods";
import { language } from "../../../i18n/i18n";
import { RTL_LINE, createPdf } from "../../../utils/pdfDocument";
import { num } from "./reportKit";
import { Co2Factor, Co2StatementData, Co2Unit, basisShort, fuelTypeText, kmText, tc, unitText, withoutTripCount, withoutTripText } from "./fuelCo2Shared";

/** A year whose first trip came later than this is only covered in part: its total says nothing beside a whole year's. */
const LATE_START_DAYS = 31;
const startsLate = (year: { from: string; firstTrip: string | null }) => !!year.firstTrip && daysBetween(year.from, year.firstTrip) > LATE_START_DAYS;

export interface KeyFigure {
  key: string;
  label: string;
  now: number | null;
  before: number | null;
  decimals: number;
  /** null: nothing to compare with */
  percent: number | null;
  /** CO2 and fuel: less is better. Distance and deliveries are neither. */
  lessIsBetter: boolean;
}

export const keyFigures = (s: Co2StatementData): KeyFigure[] => {
  const now = s.year.summary;
  const then = s.before?.summary;
  const partOnly = !!s.before && startsLate(s.before);
  const line = (key: string, label: string, a: number | null | undefined, b: number | null | undefined, decimals: number, lessIsBetter: boolean, total = true): KeyFigure => {
    const x = a == null ? null : num(a);
    const y = b == null ? null : num(b);
    return { key, label, now: x, before: y, decimals, lessIsBetter, percent: x == null || !y || (total && partOnly) ? null : changeOf(x, y).percent };
  };
  const units = (["L", "KG", "KWH"] as Co2Unit[]).filter((u) => num(now.fuel?.[u]) > 0 || num(then?.fuel?.[u]) > 0);
  return [
    // A year whose trips could not be worked out has no CO2, not zero
    line("co2", tc("CO2 (kg)"), now.countedTrips ? now.kgCo2 : null, then?.countedTrips ? then.kgCo2 : null, 1, true),
    line("km", tc("Distance (km)"), now.km, then?.km, 1, false),
    ...units.map((u) => line(`fuel-${u}`, tc("Fuel used ({unit})", { unit: unitText(u) }), now.fuel?.[u] ?? 0, then ? then.fuel?.[u] ?? 0 : null, 1, true)),
    line("deliveries", tc("Deliveries"), now.deliveries, then?.deliveries, 0, false),
    line("perDelivery", tc("kg CO2 / delivery"), now.kgPerDelivery, then?.kgPerDelivery, 2, true, false),
    line("perKm", tc("kg CO2 / km"), now.kgPerKm, then?.kgPerKm, 3, true, false),
  ];
};

export const percentText = (percent: number | null) => (percent == null ? "—" : `${percent > 0 ? "+" : ""}${formatNumber(percent, 1)}%`);

export const yearDates = (year: { from: string; to: string }) => tc("{from} to {to}", { from: formatDate(year.from), to: formatDate(year.to) });

/** Whose statement it is. */
export const statementOf = (s: Co2StatementData) => (s.customerId == null ? tc("Whole company") : s.customerName ?? `#${s.customerId}`);

/** What the figures cover and what they leave out. */
export const coverage = (s: Co2StatementData): string[] => {
  const { summary } = s.year;
  const lines: string[] = [];
  if (s.soFar) lines.push(tc(s.before ? "The year isn't over: it is compared with the same days a year earlier." : "The year isn't over."));
  if (!s.before) lines.push(tc("There is nothing to compare with: no trip or delivery was recorded in the year before."));
  else if (startsLate(s.before)) {
    lines.push(tc("The year before has trips only from {date}, so the totals are not compared: compare the figures per delivery and per km.", { date: formatDate(s.before.firstTrip) }));
  }
  if (startsLate(s.year)) lines.push(tc("Trips are recorded only from {date} in this year.", { date: formatDate(s.year.firstTrip) }));
  if (s.customerId != null) lines.push(tc("Only this customer's part of each trip is counted."));
  if (summary.trips > 0) lines.push(tc("{n} of {m} trips are counted.", { n: summary.countedTrips, m: summary.trips }));
  // The short reasons: the long ones tell our own staff what to fix, and this page is sent to others
  s.year.notCounted.forEach((n) => lines.push(tc("Left out: {n} trip(s), {km}. {reason}", { n: n.trips, km: kmText(n.km), reason: `${basisShort(n.reason)}.` })));
  const without = withoutTripCount(s.year.withoutTrip);
  if (without > 0) lines.push(`${tc("{n} deliveries have no recorded trip, so no CO2 here: {list}", { n: without, list: withoutTripText(s.year.withoutTrip) })}.`);
  if (num(summary.countedKm) > 0) {
    lines.push(tc("{percent}% of the counted km use the vehicles' real use, measured from full tank to full tank; the rest use the expected use set on the vehicle or fewer than three full tanks.",
      { percent: Math.min(100, Math.floor((num(s.year.measuredKm) / num(summary.countedKm)) * 100 + 1e-6)) }));
  }
  if (s.before) lines.push(tc("Both years use the same CO2 factors, so a change comes from the driving and the vehicles, not from the factors."));
  return lines;
};

export const method = (): string[] => [
  tc("Estimates: the GPS km of each trip × the vehicle's fuel use per 100 km × the CO2 factor of its fuel. Burning the fuel only (tank to wheel). Trips driven with Driver Mode only: deliveries by transporters, or without a trip, are not included."),
  tc("A trip's total is shared over its run's deliveries by the km to each stop; without a run, or without map pins, equally over the deliveries made while it was on the road."),
  tc("An estimate for information, not a certified or audited carbon footprint."),
];

export const factorSource = (f?: Co2Factor) =>
  !f || f.kgPerUnit == null ? tc("No factor") : `${tc(f.own ? "Company's own" : "Built in")}${f.source ? `: ${f.own ? f.source : tc(f.source)}` : ""}${f.year ? ` (${f.year})` : ""}`;

/** The fuels burnt this year with their factors. */
export const fuelLines = (s: Co2StatementData) => s.year.fuels.map((f) => ({ ...f, name: fuelTypeText(f.fuelType), source: factorSource(s.factors.find((x) => x.fuelType === f.fuelType)) }));

/** Always with its decimals, so a column lines up. */
export const shown = (value: number | null | undefined, decimals: number) => (value == null ? "—" : formatNumber(value, decimals, decimals));
const fileName = (s: Co2StatementData) =>
  `CO2_Statement_${s.from}_${s.to}${s.customerId == null ? "" : `_${(s.customerName ?? String(s.customerId)).replace(/[^\p{L}\p{N}-]+/gu, "_")}`}`;

/* ================= PDF ================= */

type Cell = string | { content: string; colSpan?: number; styles?: object };
type Side = "start" | "end";
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [226, 232, 240];

/** The statement on one A4 page; in Arabic it reads from the right. */
export async function statementPdf(s: Co2StatementData): Promise<Blob> {
  const [company, logo] = await Promise.all([loadCompany(), loadCompanyLogo()]);
  const doc = await createPdf({ unit: "mm", format: "a4" });
  const rtl = language() === "ar";
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 14;
  const inner = width - margin * 2;
  const p = (value: string) => pdfText(value);
  const startX = rtl ? width - margin : margin;
  const endX = rtl ? margin : width - margin;
  const start = rtl ? ("right" as const) : ("left" as const);
  const end = rtl ? ("left" as const) : ("right" as const);
  const companyName = company?.legalName || company?.companyName || "My Trading";

  doc.setFillColor(...brandShade(600));
  doc.rect(0, 0, width, 27, "F");
  if (logo) {
    const size = fitLogo(logo, 38, 9);
    const boxX = rtl ? width - margin - 42 : margin;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(boxX, 7, 42, 12, 2, 2, "F");
    doc.addImage(logo.dataUrl, logo.format, boxX + 2 + (38 - size.width) / 2, 8.5 + (9 - size.height) / 2, size.width, size.height);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  if (!logo) {
    doc.setFontSize(13);
    doc.text(p(companyName), startX, 15, { align: start });
  }
  doc.setFontSize(15);
  doc.text(p(tc("CO2 Statement")), endX, 11.5, { align: end });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(p(statementOf(s)), endX, 17, { align: end });
  doc.setFontSize(8);
  doc.text(p(yearDates(s.year)), endX, 22, { align: end });

  let y = 32;
  const table = (head: Cell[], body: Cell[][], widths: number[], sides: Side[]) => {
    const order = <T,>(cells: T[]) => (rtl ? [...cells].reverse() : cells);
    const columnStyles = Object.fromEntries(order(widths.map((cellWidth, i) => ({ cellWidth, halign: sides[i] === "end" ? end : start }))).map((style, i) => [i, style]));
    const halign = order(sides.map((side) => (side === "end" ? end : start)));
    const cell = (c: Cell): Cell => (typeof c === "string" ? p(c) : { ...c, content: p(c.content) });
    autoTable(doc, {
      startY: y,
      theme: "grid",
      margin: { left: margin, right: margin, top: 14, bottom: 15 },
      tableWidth: inner,
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: { top: 1, bottom: 1, left: 1.8, right: 1.8 }, textColor: INK, lineColor: LINE, lineWidth: 0.15, valign: "middle" },
      headStyles: { fillColor: brandShade(700), textColor: [255, 255, 255], fontStyle: "bold" },
      head: [order(head).map(cell)],
      body: body.map((row) => order(row).map(cell)),
      columnStyles,
      didParseCell: (data) => {
        if (data.section === "head") data.cell.styles.halign = halign[data.column.index] ?? start;
      },
      // Lines after the first can start with a Latin word
      willDrawCell: (data) => {
        if (rtl && data.cell.text.length > 1) data.cell.text = data.cell.text.map((line) => RTL_LINE + line);
      },
    });
    y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 3.5;
  };
  const bold = (content: string) => ({ content, styles: { fontStyle: "bold" } });

  const before = s.before ? yearDates(s.before) : tc("Year before");
  table(
    [tc("Key figures"), yearDates(s.year), before, tc("Change")],
    keyFigures(s).map((k) => [k.key === "co2" ? bold(k.label) : k.label, k.key === "co2" ? bold(shown(k.now, k.decimals)) : shown(k.now, k.decimals),
      shown(k.before, k.decimals), percentText(k.percent)]),
    [56, 50, 50, inner - 156], ["start", "end", "end", "end"]);

  table(
    [tc("Month"), tc("CO2 (kg)"), tc("Deliveries"), `${tc("CO2 (kg)")} · ${tc("Year before")}`, `${tc("Deliveries")} · ${tc("Year before")}`],
    s.months.map((m) => [formatMonth(m.month), shown(m.kgCo2, 1), formatNumber(m.deliveries, 0),
      shown(s.before && m.kgCo2Before, 1), s.before ? formatNumber(m.deliveriesBefore, 0) : "—"]),
    [30, 34, 34, 42, inner - 140], ["start", "end", "end", "end", "end"]);

  if (s.year.fuels.length > 0) {
    table(
      [tc("Fuel type"), tc("Fuel used"), tc("Factor (kg CO2 per unit)"), tc("CO2 (kg)"), tc("Where the factor comes from")],
      fuelLines(s).map((f) => [f.name, `${shown(f.fuel, 1)} ${unitText(f.unit)}`, f.factor == null ? "—" : formatNumber(f.factor, 4),
        shown(f.kgCo2, 1), { content: f.source, styles: { fontSize: 6.5 } }]),
      [28, 25, 25, 22, inner - 100], ["start", "end", "end", "end", "start"]);
  }

  const section = (title: string, lines: string[], bullets: boolean) => {
    doc.setFontSize(7);
    const wrapped = lines.map((line) => doc.splitTextToSize(p(line), inner - (bullets ? 4 : 0)) as string[]);
    const tall = 4 + wrapped.reduce((sum, w) => sum + w.length * 3.1 + 0.5, 0);
    if (y + tall > height - 14) {
      doc.addPage();
      y = 16;
    }
    doc.setTextColor(...INK);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text(p(title), startX, y + 1.5, { align: start });
    y += 5.2;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    wrapped.forEach((part) => {
      if (bullets) {
        doc.setFillColor(...MUTED);
        doc.circle(startX + (rtl ? -1 : 1), y - 0.9, 0.45, "F");
      }
      part.forEach((text) => {
        doc.text(rtl ? RTL_LINE + text : text, startX + (bullets ? (rtl ? -4 : 4) : 0), y, { align: start });
        y += 3.1;
      });
      y += 0.5;
    });
    y += 1.5;
  };
  section(tc("What the figures cover"), coverage(s), true);
  section(tc("Method"), method(), false);

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.line(margin, height - 11, width - margin, height - 11);
    doc.setTextColor(...MUTED);
    doc.setFontSize(7);
    doc.text(p([companyName, companyAddressLines(company).join(", ")].filter(Boolean).join(" · ")), startX, height - 7, { align: start });
    if (pages > 1) doc.text(p(tc("Page {n} of {m}", { n: page, m: pages })), endX, height - 7, { align: end });
  }
  return doc.output("blob");
}

export async function downloadStatementPdf(s: Co2StatementData): Promise<void> {
  const url = URL.createObjectURL(await statementPdf(s));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName(s)}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ================= Excel ================= */

type Value = string | number;

/** The same statement as rows; numbers stay numbers. */
export const statementSheet = (s: Co2StatementData): Value[][] => {
  const cell = (value: number | null | undefined, decimals: number): Value => (value == null ? "" : Number(num(value).toFixed(decimals)));
  return [
    [tc("CO2 Statement")],
    [statementOf(s)],
    [yearDates(s.year)],
    [],
    [tc("Key figures"), yearDates(s.year), s.before ? yearDates(s.before) : tc("Year before"), `${tc("Change")} (%)`],
    ...keyFigures(s).map((k): Value[] => [k.label, cell(k.now, k.decimals), cell(k.before, k.decimals), cell(k.percent, 1)]),
    [],
    [tc("Month"), tc("CO2 (kg)"), tc("Deliveries"), `${tc("CO2 (kg)")} · ${tc("Year before")}`, `${tc("Deliveries")} · ${tc("Year before")}`],
    ...s.months.map((m): Value[] => [formatMonth(m.month), cell(m.kgCo2, 2), m.deliveries, s.before ? cell(m.kgCo2Before, 2) : "", s.before ? m.deliveriesBefore : ""]),
    [],
    [tc("Fuel type"), tc("Fuel used"), "", tc("Factor (kg CO2 per unit)"), tc("CO2 (kg)"), tc("Where the factor comes from")],
    ...fuelLines(s).map((f): Value[] => [f.name, cell(f.fuel, 2), unitText(f.unit), cell(f.factor, 4), cell(f.kgCo2, 2), f.source]),
    [],
    [tc("What the figures cover")],
    ...coverage(s).map((line) => [line]),
    [],
    [tc("Method")],
    ...method().map((line) => [line]),
  ];
};

export const downloadStatementExcel = (s: Co2StatementData) => {
  const sheet = XLSX.utils.aoa_to_sheet(statementSheet(s));
  sheet["!cols"] = [{ wch: 30 }, { wch: 26 }, { wch: 26 }, { wch: 24 }, { wch: 24 }, { wch: 60 }];
  const book = XLSX.utils.book_new();
  if (language() === "ar") book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, tc("CO2 Statement").slice(0, 31));
  XLSX.writeFile(book, `${fileName(s)}.xlsx`);
};
