// The monthly management pack (reports.board-pack): the figures the page and the printed pack share, and the A4 PDF. The PDF is in
// the language chosen for the pack, which needn't be the screen's.
import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { fitLogo } from "../../components/common/export";
import { brandShade } from "../../company/brand";
import { companyAddressArabic, companyAddressLines, companyNameArabic, loadCompany, loadCompanyLogo } from "../../company/companyApi";
import { formatMoney, formatNumber, pdfText } from "../../company/format";
import { changeOf } from "../../company/periods";
import { type Language, tIn } from "../../i18n/i18n";
import { RTL_LINE, createPdf } from "../../utils/pdfDocument";
import { niceTicks } from "./trendFigures";

export type FigureKey = "SALES" | "GROSS_PROFIT" | "GROSS_MARGIN" | "EXPENSES" | "NET_PROFIT";

export interface PackFigure {
  key: FigureKey;
  now: number | null;
  lastMonth: number | null;
  lastYear: number | null;
  budget: number | null;
  yearToDate: number | null;
  yearToDateLastYear: number | null;
}

export interface PackWords {
  language: Language;
  words: string | null;
  by: string | null;
  at: string | null;
  version: number | null;
}

export interface Pack {
  // Not for someone who works in some branches only
  visible: boolean;
  month: string;
  from: string;
  to: string;
  currency: string;
  empty: boolean;
  yearFrom: string;
  figures: PackFigure[];
  trend: { month: string; sales: number; grossProfit: number; netProfit: number }[];
  balances: { key: string; now: number; lastMonth: number }[];
  overdue: { asOf: string; receivable: number; receivableOver90: number; payable: number } | null;
  customers: { name: string; amount: number; share: number | null }[];
  products: { name: string; amount: number; share: number | null }[];
  expenses: { name: string; now: number; lastMonth: number }[];
  openSteps: string[];
  missing: string[];
  words: PackWords[];
  monthNotes: string | null;
}

export const FIGURE_NAMES: Record<FigureKey, string> = {
  SALES: "Revenue",
  GROSS_PROFIT: "Gross profit",
  GROSS_MARGIN: "Gross margin",
  EXPENSES: "Expenses",
  NET_PROFIT: "Net profit",
};

export const BALANCE_NAMES: Record<string, string> = {
  BANK: "Cash and bank",
  RECEIVABLES: "Customers owe us",
  STOCK: "Stock",
  PAYABLES: "We owe vendors",
};

export const MISSING_NAMES: Record<string, string> = {
  BUDGET: "the budget",
  YEAR: "the year to date",
  BALANCES: "cash, stock and what is owed",
  OVERDUE: "overdue amounts",
  CUSTOMERS: "the largest customers",
  PRODUCTS: "the best-selling products",
  STEPS: "the closing steps still to do",
};

// The profit trend's colours, checked for colour-blind readers on white too
const COLOURS = { sales: [0, 151, 167], gross: [198, 106, 5], net: [124, 58, 237] } as const;

const known = (value: number | null | undefined): value is number => value !== null && value !== undefined;
const localeOf = (lang: Language) => (lang === "ar" ? "ar-AE-u-nu-latn" : "en-GB");
const dayOf = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
};

export const packMonth = (month: string, lang: Language, style: "long" | "short" = "long") =>
  dayOf(month).toLocaleDateString(localeOf(lang), { month: style, year: style === "long" ? "numeric" : "2-digit" });
export const packDate = (iso: string, lang: Language) => dayOf(iso).toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });
export const monthsBefore = (month: string, back: number) => {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 - back, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** A figure as the pack shows it: a margin as a percentage, an amount in whole units without the currency. */
export const figureText = (key: FigureKey, value: number | null | undefined): string =>
  !known(value) ? "—" : key === "GROSS_MARGIN" ? `${formatNumber(value, 1, 1)}%` : formatNumber(value, 0);

/** "+25.0%"; for a margin the points it moved. "" where there is nothing to compare with. */
export const changeText = (key: FigureKey | null, now: number | null, then: number | null, lang: Language): string => {
  if (!known(now) || !known(then)) return "";
  if (key === "GROSS_MARGIN") {
    const points = Math.round((now - then) * 10) / 10;
    return tIn(lang, "{n} points", { n: `${points > 0 ? "+" : ""}${formatNumber(points, 1, 1)}` });
  }
  const { percent } = changeOf(now, then);
  return percent === null ? "" : `${percent > 0 ? "+" : ""}${formatNumber(percent, 1, 1)}%`;
};

/** Is the change good news? null for expenses, which grow with sales, and where nothing moved. */
export const goodNews = (key: FigureKey, now: number | null, then: number | null): boolean | null =>
  key === "EXPENSES" || !known(now) || !known(then) || now === then ? null : now > then;

/** What the pack leaves out and what may still change, for the foot of the pack. */
export const packRemarks = (pack: Pack, lang: Language): string[] => [
  ...(pack.overdue ? [tIn(lang, "Overdue amounts are as of {date}, not the end of the month.", { date: packDate(pack.overdue.asOf, lang) })] : []),
  ...(pack.openSteps.length ? [`${tIn(lang, "Figures may still change. Still to do:")} ${pack.openSteps.map((s) => tIn(lang, s)).join(lang === "ar" ? "، " : ", ")}`] : []),
  ...(pack.missing.length ? [`${tIn(lang, "Could not be read, so not in this pack:")} ${pack.missing.map((m) => tIn(lang, MISSING_NAMES[m] ?? m)).join(lang === "ar" ? "، " : ", ")}`] : []),
];

export const packFileName = (pack: Pack, lang: Language) => `Management_Pack_${pack.month}_${lang}.pdf`;

/* ================= PDF ================= */

type Rgb = [number, number, number];
type Side = "start" | "end";
type Cell = string | { content: string; styles?: object };
const INK: Rgb = [15, 23, 42];
const MUTED: Rgb = [100, 116, 139];
const LINE: Rgb = [226, 232, 240];
const SOFT: Rgb = [248, 250, 252];
const GOOD: Rgb = [4, 120, 87];
const BAD: Rgb = [185, 28, 28];

/** The pack on A4; in Arabic it reads from the right. words: the commentary, none = the pack goes without. */
export async function packPdf(pack: Pack, lang: Language, words: string): Promise<Blob> {
  const [company, logo] = await Promise.all([loadCompany(), loadCompanyLogo()]);
  const doc = await createPdf({ unit: "mm", format: "a4" });
  const rtl = lang === "ar";
  const say = (text: string, vars?: Record<string, string | number>) => tIn(lang, text, vars);
  const p = (text: string) => pdfText(text);
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 14;
  const inner = width - margin * 2;
  const bottom = height - 15;
  const startX = rtl ? width - margin : margin;
  const endX = rtl ? margin : width - margin;
  const start = rtl ? ("right" as const) : ("left" as const);
  const end = rtl ? ("left" as const) : ("right" as const);
  const inward = rtl ? -1 : 1;
  const line = (text: string) => (rtl ? RTL_LINE + p(text) : p(text));
  const font = (size: number, colour: Rgb, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(...colour);
  };
  const companyName = (rtl && companyNameArabic(company)) || company?.legalName || company?.companyName || "My Trading";

  // Heading
  doc.setFillColor(...brandShade(600));
  doc.rect(0, 0, width, 27, "F");
  if (logo) {
    const size = fitLogo(logo, 38, 9);
    const boxX = rtl ? width - margin - 42 : margin;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(boxX, 7.5, 42, 12, 2, 2, "F");
    doc.addImage(logo.dataUrl, logo.format, boxX + 2 + (38 - size.width) / 2, 9 + (9 - size.height) / 2, size.width, size.height);
  } else {
    font(13, [255, 255, 255], true);
    doc.text(line(companyName), startX, 15, { align: start });
  }
  font(16, [255, 255, 255], true);
  doc.text(line(say("Management Pack")), endX, 13, { align: end });
  font(10, [255, 255, 255]);
  doc.text(line(packMonth(pack.month, lang)), endX, 20, { align: end });

  let y = 33;
  const room = (needed: number) => {
    if (y + needed > bottom) {
      doc.addPage();
      y = 16;
    }
  };
  const title = (text: string, x = startX) => {
    font(10, INK, true);
    doc.text(line(text), x, y + 3, { align: start });
  };

  // The month in five figures
  const gap = 2.5;
  const tile = (inner - gap * 4) / 5;
  pack.figures.forEach((f, i) => {
    const left = rtl ? width - margin - (i + 1) * tile - i * gap : margin + i * (tile + gap);
    const x = rtl ? left + tile - 2.5 : left + 2.5;
    doc.setFillColor(...SOFT);
    doc.setDrawColor(...LINE);
    doc.roundedRect(left, y, tile, 22, 1.5, 1.5, "FD");
    font(7.5, MUTED);
    doc.text(line(say(FIGURE_NAMES[f.key])), x, y + 5.5, { align: start });
    font(12, INK, true);
    doc.text(p(f.key === "GROSS_MARGIN" || !known(f.now) ? figureText(f.key, f.now) : formatMoney(f.now, { currency: pack.currency, compact: true })), x, y + 12.5, { align: start });
    const change = changeText(f.key, f.now, f.lastMonth, lang);
    const good = goodNews(f.key, f.now, f.lastMonth);
    font(7, change && good !== null ? (good ? GOOD : BAD) : MUTED);
    doc.text(change ? line(say("{change} on last month", { change })) : "—", x, y + 18.5, { align: start });
  });
  y += 27;

  const table = (head: string[], body: Cell[][], widths: number[], sides: Side[], at?: { left: number; width: number; y: number }): number => {
    const order = <T,>(cells: T[]) => (rtl ? [...cells].reverse() : cells);
    // Figures stand on the right in Arabic too, so their digits line up
    const aligned = order(sides.map((s) => (s === "end" ? ("right" as const) : start)));
    const cell = (c: Cell): Cell => (typeof c === "string" ? p(c) : { ...c, content: p(c.content) });
    autoTable(doc, {
      startY: at?.y ?? y,
      theme: "plain",
      margin: { left: at?.left ?? margin, right: at ? width - at.left - at.width : margin, top: 16, bottom: 17 },
      tableWidth: at?.width ?? inner,
      rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 8, cellPadding: { top: 1.3, bottom: 1.3, left: 1.5, right: 1.5 }, textColor: INK, lineColor: LINE, lineWidth: { bottom: 0.15 }, valign: "middle" },
      headStyles: { textColor: MUTED, fontStyle: "bold", fontSize: 7.5 },
      head: [order(head).map(cell)],
      body: body.map((row) => order(row).map(cell)),
      columnStyles: Object.fromEntries(order(widths).map((cellWidth, i) => [i, { cellWidth, halign: aligned[i] }])),
      didParseCell: (data) => {
        if (data.section === "head") data.cell.styles.halign = aligned[data.column.index] ?? start;
      },
      // Lines after the first can start with a Latin word
      willDrawCell: (data) => {
        if (rtl && data.cell.text.length > 1) data.cell.text = data.cell.text.map((text) => RTL_LINE + text);
      },
    });
    return (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  };

  // Against last month, last year, the budget; the year to date
  title(say("Key figures"));
  font(7.5, MUTED);
  doc.text(line(say("Amounts in {currency}", { currency: pack.currency })), endX, y + 3, { align: end });
  y += 5;
  const budget = pack.figures.some((f) => known(f.budget));
  const heads = ["", packMonth(pack.month, lang), say("Last month"), say("Same month last year"), ...(budget ? [say("Budget")] : []), say("Year to date"), say("Same months last year")];
  const nameWidth = 30;
  const each = (inner - nameWidth) / (heads.length - 1);
  y = table(heads, pack.figures.map((f) => {
    const then = (value: number | null) => {
      const change = changeText(f.key, f.now, value, lang);
      return `${figureText(f.key, value)}${change ? `\n${change}` : ""}`;
    };
    const result = f.key === "NET_PROFIT" ? { fontStyle: "bold" } : {};
    return [{ content: say(FIGURE_NAMES[f.key]), styles: result }, { content: figureText(f.key, f.now), styles: { fontStyle: "bold" } }, then(f.lastMonth), then(f.lastYear),
      ...(budget ? [then(f.budget)] : []), figureText(f.key, f.yearToDate), figureText(f.key, f.yearToDateLastYear)];
  }), [nameWidth, ...heads.slice(1).map(() => each)], heads.map((_, i) => (i ? "end" : "start")));
  y += 7;

  // The commentary: a line before bullets is a heading
  if (words.trim()) {
    title(say("Commentary"));
    y += 8;
    const lines = words.trim().split(/\r?\n/);
    lines.forEach((raw, i) => {
      const text = raw.trim();
      if (!text) {
        y += 1.5;
        return;
      }
      const bullet = /^[•\-*]\s+/.test(text);
      const heading = !bullet && /^\s*[•\-*]\s+/.test(lines[i + 1] ?? "");
      font(9, heading ? INK : [51, 65, 85], heading);
      const parts = doc.splitTextToSize(p(text.replace(/^[•\-*]\s+/, "")), inner - (bullet ? 5 : 0)) as string[];
      // A heading stays with its first point
      room(parts.length * 4.3 + (heading ? 6 : 0));
      font(9, heading ? INK : [51, 65, 85], heading);
      if (bullet) {
        doc.setFillColor(...brandShade(600));
        doc.circle(startX + inward * 1.5, y - 1.1, 0.6, "F");
      }
      parts.forEach((part) => {
        doc.text(rtl ? RTL_LINE + part : part, startX + inward * (bullet ? 5 : 0), y, { align: start });
        y += 4.3;
      });
      y += 0.6;
    });
    y += 4;
  }

  // Twelve months: time runs from left to right in both languages
  const chart = (left: number, w: number, top: number, name: string, series: { label: string; colour: readonly [number, number, number]; values: (number | null)[] }[], tick: (v: number) => string) => {
    font(8.5, INK, true);
    doc.text(line(name), rtl ? left + w : left, top + 3, { align: start });
    font(7, MUTED);
    let at = rtl ? left + w : left;
    series.forEach((s) => {
      doc.setFillColor(...(s.colour as Rgb));
      doc.circle(at + inward, top + 7.5, 0.9, "F");
      doc.text(line(s.label), at + inward * 3, top + 8.4, { align: start });
      at += inward * (doc.getTextWidth(p(s.label)) + 7);
    });
    const ticks = niceTicks(series.flatMap((s) => s.values).filter(known));
    const low = ticks[0];
    const high = ticks[ticks.length - 1];
    const plotTop = top + 13;
    const plotBottom = top + 50;
    const plotLeft = left + Math.max(...ticks.map((v) => doc.getTextWidth(p(tick(v))))) + 2;
    const plotRight = left + w - 2;
    const px = (i: number) => plotLeft + 3 + ((plotRight - plotLeft - 5) * i) / Math.max(1, pack.trend.length - 1);
    const py = (v: number) => plotBottom - ((v - low) / (high - low || 1)) * (plotBottom - plotTop);
    ticks.forEach((v) => {
      doc.setDrawColor(...(v === 0 ? ([148, 163, 184] as Rgb) : LINE));
      doc.setLineWidth(0.15);
      doc.line(plotLeft, py(v), plotRight, py(v));
      doc.text(p(tick(v)), plotLeft - 1.5, py(v) + 0.9, { align: "right" });
    });
    // The month itself is always named
    const step = w > 100 ? 2 : 3;
    font(6.5, MUTED);
    pack.trend.forEach((m, i) => {
      if ((pack.trend.length - 1 - i) % step === 0) doc.text(line(packMonth(m.month, lang, "short")), px(i), plotBottom + 4, { align: "center" });
    });
    series.forEach((s) => {
      doc.setDrawColor(...(s.colour as Rgb));
      doc.setLineWidth(0.5);
      doc.setLineCap("round");
      s.values.forEach((v, i) => {
        const before = s.values[i - 1];
        if (known(v) && known(before)) doc.line(px(i - 1), py(before), px(i), py(v));
      });
      s.values.forEach((v, i) => {
        if (!known(v)) return;
        doc.setFillColor(255, 255, 255);
        doc.circle(px(i), py(v), 1.1, "F");
        doc.setFillColor(...(s.colour as Rgb));
        doc.circle(px(i), py(v), 0.75, "F");
      });
    });
    doc.setLineWidth(0.2);
  };
  if (pack.trend.length > 1) {
    room(64);
    title(say("The last twelve months"));
    y += 6;
    const wide = inner * 0.6 - 4;
    const narrow = inner - wide - 8;
    const share = (part: number, sales: number) => (sales > 0 ? Math.round((part / sales) * 1000) / 10 : null);
    chart(rtl ? margin + narrow + 8 : margin, wide, y, say("Revenue and profit"), [
      { label: say("Revenue"), colour: COLOURS.sales, values: pack.trend.map((m) => Number(m.sales)) },
      { label: say("Gross profit"), colour: COLOURS.gross, values: pack.trend.map((m) => Number(m.grossProfit)) },
      { label: say("Net profit"), colour: COLOURS.net, values: pack.trend.map((m) => Number(m.netProfit)) },
    ], (v) => formatMoney(v, { currency: pack.currency, compact: true }));
    chart(rtl ? margin : margin + wide + 8, narrow, y, say("Margins"), [
      { label: say("Gross margin"), colour: COLOURS.gross, values: pack.trend.map((m) => share(Number(m.grossProfit), Number(m.sales))) },
      { label: say("Net margin"), colour: COLOURS.net, values: pack.trend.map((m) => share(Number(m.netProfit), Number(m.sales))) },
    ], (v) => `${formatNumber(v, 1)}%`);
    y += 59;
  }

  // Two tables beside each other; the first stands where reading starts
  const half = (inner - 8) / 2;
  const besides = (tables: { name: string; head: string[]; rows: Cell[][]; widths: number[] }[]) => {
    const shown = tables.filter((x) => x.rows.length > 0);
    if (shown.length === 0) return;
    // Names can take two lines
    room(12 + Math.max(...shown.map((x) => x.rows.length)) * 9);
    const top = y;
    y = Math.max(...shown.map((x, i) => {
      const left = (i === 0) === rtl ? margin + half + 8 : margin;
      y = top;
      title(x.name, rtl ? left + half : left);
      return table(x.head, x.rows, x.widths, x.head.map((_, n) => (n ? "end" : "start")), { left, width: half, y: top + 5 });
    })) + 8;
  };
  const moved = (now: number, then: number) => changeText(null, now, then, lang) || "—";
  const amount = (v: number) => formatNumber(v, 0);
  besides([
    {
      name: say("Money at the end of the month"), head: ["", say("Month end"), say("A month before"), say("Change")], widths: [30, 20, 21, half - 71],
      rows: [
        ...pack.balances.map((b): Cell[] => [say(BALANCE_NAMES[b.key] ?? b.key), amount(b.now), amount(b.lastMonth), moved(b.now, b.lastMonth)]),
        ...(pack.overdue ? ([
          [say("Overdue from customers today"), amount(pack.overdue.receivable), "", ""],
          [say("of it over 90 days"), amount(pack.overdue.receivableOver90), "", ""],
          [say("Overdue to vendors today"), amount(pack.overdue.payable), "", ""],
        ] as Cell[][]) : []),
      ],
    },
    {
      name: say("Largest expenses"), head: ["", packMonth(pack.month, lang, "short"), say("Last month"), say("Change")], widths: [32, 19, 20, half - 71],
      rows: pack.expenses.map((e) => [e.name, amount(e.now), amount(e.lastMonth), moved(e.now, e.lastMonth)]),
    },
  ]);
  const sold = (rows: Pack["customers"]): Cell[][] => rows.map((r) => [r.name, amount(r.amount), known(r.share) ? `${formatNumber(r.share, 1, 1)}%` : "—"]);
  besides([
    { name: say("Largest customers"), head: ["", say("Sales before tax"), say("Share")], widths: [half - 43, 26, 17], rows: sold(pack.customers) },
    { name: say("Best-selling products"), head: ["", say("Sales before tax"), say("Share")], widths: [half - 43, 26, 17], rows: sold(pack.products) },
  ]);

  font(7.5, MUTED);
  packRemarks(pack, lang).forEach((remark) => {
    const parts = doc.splitTextToSize(p(remark), inner) as string[];
    room(parts.length * 3.6);
    font(7.5, MUTED);
    parts.forEach((part) => {
      doc.text(rtl ? RTL_LINE + part : part, startX, y, { align: start });
      y += 3.6;
    });
    y += 0.8;
  });

  const pages = doc.getNumberOfPages();
  const address = (rtl && companyAddressArabic(company)) || companyAddressLines(company).join(", ");
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.line(margin, height - 11, width - margin, height - 11);
    font(7, MUTED);
    doc.text(line([companyName, address].filter(Boolean).join(" · ")), startX, height - 7, { align: start });
    doc.text(line(say("Page {n} of {m}", { n: page, m: pages })), endX, height - 7, { align: end });
  }
  return doc.output("blob");
}
