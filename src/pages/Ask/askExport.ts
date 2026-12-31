// Ask MyTrade's answers as a PDF to read or an Excel sheet to work with, in the same parts as on the page.
import * as XLSX from "xlsx";
import { stampCompany } from "../../company/pdfStamp";
import { brandShade } from "../../company/brand";
import { formatDateTime, pdfText, todayIso } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { RTL_LINE, createPdf } from "../../utils/pdfDocument";
import { textLanguage } from "../../voice/speechText";
import { answerParts, usedReports, type AnsweredTurn } from "./answerParts";

const fileName = (ending: string) => `Ask_MyTrade_${todayIso()}.${ending}`;
const reportNames = (turn: AnsweredTurn) => [...new Set(usedReports(turn.answer.sources).map((s) => t(s.title)))];

export const saveExcel = (turns: AnsweredTurn[]): void => {
  const rows: string[][] = [[t("Date"), t("Your question"), t("Part"), t("Name"), t("Text")]];
  turns.forEach((turn) => {
    const p = answerParts(turn.answer.answer);
    const add = (part: string, name: string, text: string) => rows.push([formatDateTime(turn.at), turn.question, t(part), name, text]);
    if (p.summary) add("Summary", "", p.summary);
    p.figures.forEach((f) => add("Key figures", f.name, f.value));
    p.points.forEach((d) => add("Details", d.name ?? "", d.text));
    p.more.forEach((x) => add("Details", "", x));
    p.next.forEach((x) => add("Next step", "", x));
    p.notes.forEach((x) => add("Good to know", "", x));
    reportNames(turn).forEach((x) => add("Reports used", "", x));
  });
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet["!cols"] = [{ wch: 20 }, { wch: 45 }, { wch: 16 }, { wch: 30 }, { wch: 80 }];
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
  const part = (name: string, lines: string[], dot = true) => {
    if (!lines.length) return;
    y += 1;
    write(t(name), { size: 8, colour: MUTED, bold: true, after: 0.8, keep: 6 });
    lines.forEach((line) => write(line, { dot }));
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
    part("Key figures", p.figures.map((f) => `${f.name}: ${f.value}`));
    part("Details", p.points.map((d) => (d.name ? `${d.name}: ${d.text}` : d.text)));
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
