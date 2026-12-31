// Ask MyTrade's answers as a PDF or an Excel sheet, laid out in the same parts as on the page.
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { stampCompany } from "../../company/pdfStamp";
import { brandShade } from "../../company/brand";
import { formatDateTime, pdfText, todayIso } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { RTL_LINE, createPdf } from "../../utils/pdfDocument";
import { textLanguage } from "../../voice/speechText";
import { answerParts, daysLate, figureColumns, isTotal, usedReports, type AnsweredTurn, type Table } from "./answerParts";

const fileName = (ending: string) => `Ask_MyTrade_${todayIso()}.${ending}`;
const reportNames = (turn: AnsweredTurn) => [...new Set(usedReports(turn.answer.sources).map((s) => t(s.title)))];

type Cell = string | XLSX.CellObject;
const bare = (text: string) => text.replace(/,/g, "").replace(/−/g, "-");
/** A figure as a number Excel can add up; anything else, a code like 000012 included, stays text. */
const excelCell = (text: string): Cell => {
  if (!/^[-+−]?(?:\d{1,3}(?:,\d{2,3})+|0|[1-9]\d{0,14})(?:\.\d+)?$/.test(text)) return text;
  const places = text.split(".")[1]?.length ?? 0;
  return { t: "n", v: Number(bare(text)), z: `#,##0${places ? `.${"0".repeat(places)}` : ""}` };
};

/** One sheet, each answer laid out as on the page: question, answer, key figures, details, next step. */
export const saveExcel = (turns: AnsweredTurn[]): void => {
  const rows: Cell[][] = [];
  const part = (name: string | null, lines: Cell[][]) => { if (lines.length) rows.push(...(name ? [[t(name)]] : []), ...lines, []); };
  turns.forEach((turn) => {
    const p = answerParts(turn.answer.answer);
    rows.push([t("Your question"), turn.question], [t("Date"), formatDateTime(turn.at)], [t("Answer"), p.summary], []);
    part("Key figures", p.figures.map((f) => [f.name, excelCell(f.value)]));
    p.tables.forEach((table, n) => {
      const figures = figureColumns(table);
      part(n ? null : "Details", [table.head, ...table.rows.map((row) => row.map((cell, i) => (figures[i] ? excelCell(cell) : cell)))]);
    });
    part(p.tables.length ? null : "Details", [...p.points.map((d) => (d.name ? [d.name, d.text] : [d.text])), ...p.more.map((x) => [x])]);
    part("Next step", p.next.map((x) => [x]));
    part("Good to know", p.notes.map((x) => [x]));
    part("Reports used", reportNames(turn).map((x) => [x]));
    rows.push([]);
  });
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 34 }, { wch: 26 }, { wch: 22 }, { wch: 40 }];
  const book = XLSX.utils.book_new();
  if (language() === "ar") book.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(book, sheet, "Ask MyTrade");
  XLSX.writeFile(book, fileName("xlsx"));
};

type Rgb = [number, number, number];
const INK: Rgb = [15, 23, 42];
const BODY: Rgb = [51, 65, 85];
const MUTED: Rgb = [100, 116, 139];

export const pdfOf = async (turns: AnsweredTurn[]) => {
  const doc = await createPdf({ unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const bottom = doc.internal.pageSize.getHeight() - 16;
  const margin = 14;
  let y = 16;
  const room = (needed: number) => {
    if (y + needed > bottom) {
      doc.addPage();
      y = 16;
    }
  };
  // Each text runs in its own direction: an Arabic answer in an English PDF still reads from the right
  const write = (text: string, { size = 9.5, colour = BODY, bold = false, dot = false, after = 1.2, keep = 0, wide = width - margin * 2 } = {}) => {
    const rtl = textLanguage(text) === "ar" || (language() === "ar" && !/[A-Za-z]/.test(text));
    const style = () => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(...colour);
    };
    style();
    const step = size * 0.48;
    const indent = dot ? 4.5 : 0;
    const lines = doc.splitTextToSize(pdfText(text), wide - indent) as string[];
    room(Math.min(lines.length, 3) * step + keep);
    lines.forEach((line, i) => {
      room(step);
      style();
      if (dot && i === 0) {
        doc.setFillColor(...brandShade(600));
        doc.circle(rtl ? width - margin - 1.5 : margin + 1.5, y - size * 0.11, 0.6, "F");
      }
      doc.text(rtl ? RTL_LINE + line : line, rtl ? width - margin - indent : margin + indent, y, { align: rtl ? "right" : "left" });
      y += step;
    });
    y += after;
  };
  const part = (name: string | null, lines: string[], dot = true) => {
    if (!lines.length) return;
    y += 1;
    if (name) write(t(name), { size: 8, colour: MUTED, bold: true, after: 0.8, keep: 6 });
    lines.forEach((line) => write(line, { dot }));
  };

  const tiles = (figures: { name: string; value: string }[], rtl: boolean) => {
    if (!figures.length) return;
    y += 1;
    write(t("Key figures"), { size: 8, colour: MUTED, bold: true, after: 0.2, keep: 18 });
    const across = Math.min(figures.length, 4);
    const gap = 3;
    const wide = (width - margin * 2 - gap * (across - 1)) / across;
    figures.forEach((f, i) => {
      const column = i % across;
      if (column === 0) room(16);
      const left = rtl ? width - margin - wide - column * (wide + gap) : margin + column * (wide + gap);
      const x = rtl ? left + wide - 3 : left + 3;
      const align = rtl ? ("right" as const) : ("left" as const);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(left, y, wide, 14, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text((doc.splitTextToSize(pdfText(f.name), wide - 6) as string[])[0], x, y + 5, { align });
      doc.setFont("helvetica", "bold");
      doc.setTextColor(...INK);
      // A long figure gets smaller rather than cut
      let size = 11;
      do doc.setFontSize(size); while (doc.getTextWidth(pdfText(f.value)) > wide - 6 && (size -= 0.5) > 6);
      doc.text(pdfText(f.value), x, y + 11, { align });
      if (column === across - 1 || i === figures.length - 1) y += 17;
    });
    y += 2;
  };
  const grid = (table: Table, rtl: boolean, titled: boolean) => {
    y += 1;
    if (titled) write(t("Details"), { size: 8, colour: MUTED, bold: true, after: 0, keep: 16 });
    const order = <T,>(cells: T[]) => (rtl ? [...cells].reverse() : cells);
    const figures = order(figureColumns(table));
    const side = (i: number) => (figures[i] || rtl ? ("right" as const) : ("left" as const));
    autoTable(doc, {
      startY: y - 1,
      theme: "plain",
      margin: { left: margin, right: margin, top: 16, bottom: 18 },
      rowPageBreak: "avoid",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: 1.8, textColor: BODY, lineColor: [226, 232, 240], lineWidth: { bottom: 0.15 } },
      headStyles: { fillColor: [241, 245, 249], textColor: MUTED, fontStyle: "bold", fontSize: 8 },
      head: [order(table.head).map(pdfText)],
      body: table.rows.map((row) => order(row).map(pdfText)),
      didParseCell: ({ section, cell, column, row }) => {
        cell.styles.halign = side(column.index);
        if (section !== "body") return;
        const late = daysLate(cell.raw as string);
        if (late != null) cell.styles.textColor = late > 30 ? [190, 18, 60] : [146, 64, 14];
        if (isTotal(table.rows[row.index])) {
          cell.styles.fontStyle = "bold";
          cell.styles.fillColor = [248, 250, 252];
        }
      },
      willDrawCell: ({ cell }) => {
        if (rtl && cell.text.length > 1) cell.text = cell.text.map((text) => RTL_LINE + text);
      },
    });
    y = ((doc as typeof doc & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
  };

  // The company's logo stands at the top right
  write(t("Ask MyTrade"), { size: 15, colour: INK, bold: true, wide: 120 });
  write(t("Answers can be wrong: check the figures in the report."), { size: 8, colour: MUTED, after: 5, wide: 120 });
  turns.forEach((turn, i) => {
    if (i) {
      room(30);
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, width - margin, y);
      y += 7;
    }
    const p = answerParts(turn.answer.answer);
    write(turn.question, { size: 11, colour: brandShade(700) as Rgb, bold: true, after: 0.6, keep: 14 });
    write(formatDateTime(turn.at), { size: 7.5, colour: MUTED, after: 2 });
    p.summary.split("\n").filter(Boolean).forEach((line) => write(line, { size: 10, colour: INK }));
    const rtl = textLanguage(turn.answer.answer) === "ar";
    tiles(p.figures, rtl);
    p.tables.forEach((table, n) => grid(table, rtl, n === 0));
    part(p.tables.length ? null : "Details", p.points.map((d) => (d.name ? `${d.name}: ${d.text}` : d.text)));
    p.more.forEach((line) => write(line));
    part("Next step", p.next, false);
    part("Good to know", p.notes, false);
    const reports = reportNames(turn);
    part("Reports used", reports.length ? [reports.join(" · ")] : [], false);
    y += 3;
  });
  await stampCompany(doc);
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(`${page} / ${pages}`, width / 2, bottom + 8, { align: "center" });
  }
  return doc;
};

export const savePdf = async (turns: AnsweredTurn[]): Promise<void> => {
  (await pdfOf(turns)).save(fileName("pdf"));
};
