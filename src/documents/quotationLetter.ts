// A quotation laid out as a business letter on the company's document template (Document Templates → Quotation layout
// → Letter): ref and date, the customer and Attn, the subject, the opening lines, one plain table with only the columns
// in use, the total in words, payment terms, notes and validity, then the closing, the signature and the signer.
// The letterhead (header, footer, background, watermark) is the template's page; this draws inside its content area.
import type { jsPDF } from "jspdf";
import autoTable, { type CellHookData, type RowInput } from "jspdf-autotable";
import type { DocumentFrame } from "./documentPdf";
import { defaultDesign, type QuotationLayout } from "./templateDesign";
import { amountInWords } from "../utils/amountInWords";
import { formatAmount, formatNumber } from "../company/format";

export interface LetterLine {
  /** The client's own item number (a bill of quantities); the column shows only when a line has one */
  item?: string;
  /** A heading above this line, and the total of its section under it */
  heading?: string;
  subtotal?: [label: string, value: number];
  name: string;
  /** More lines under the name (description, code, remarks) */
  detail?: string;
  quantity: number;
  unit?: string;
  rate: number;
  /** As printed, e.g. "5%"; the column shows only when a line has one */
  discount?: string;
  tax?: string;
  amount: number;
}

export interface LetterQuotation {
  number: string;
  /** ISO dates */
  date: string;
  validUntil?: string;
  currency: string;
  customer: { name: string; lines: string[]; attention?: string };
  /** e.g. "Your ref: RFQ-2291 of 2 December 2026" */
  reference?: string;
  subject?: string;
  lines: LetterLine[];
  /** Rows above the total (subtotal, discount, tax), when there is more than the total to show */
  totals: [label: string, value: number][];
  grandTotal: number;
  /** Headed paragraphs after the total (terms and payment, delivery, notes, terms and conditions) */
  sections: [heading: string, text: string][];
  /** Placeholder values for the opening and signer lines: customer, contact, salesPerson, salesPersonEmail, company… */
  values: Record<string, string>;
}

/** The builder's page: 14 mm side margins on A4 width, scaled into the content area by documentPdf. */
const LEFT = 14;
const RIGHT = 196;
const WIDTH = RIGHT - LEFT;
const INDENT = 6;
const INK: [number, number, number] = [17, 17, 17];
const LATIN1 = /^[\x00-\xff]*$/;

/** "5 December 2026" (letters read the month in words). */
export const letterDate = (iso?: string): string => {
  if (!iso) return "";
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? iso : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(date);
};

const daysBetween = (from: string, to: string) =>
  Math.round((new Date(`${to.slice(0, 10)}T00:00:00`).getTime() - new Date(`${from.slice(0, 10)}T00:00:00`).getTime()) / 86_400_000);

/** The lines with {placeholders} filled; a line that only held empty ones is dropped. */
export const fillLetterText = (text: string, values: Record<string, string>): string[] =>
  text.split("\n").flatMap((line) => {
    if (!/\{[a-zA-Z]+\}/.test(line)) return [line];
    const filled = line.replace(/\{([a-zA-Z]+)\}/g, (key, name: string) => values[name] ?? key);
    const tidy = filled.replace(/^[\s·|,]+|[\s·|,]+$/g, "");
    return tidy.trim() ? [tidy] : [];
  });

/** Draws one quotation from the document's current page on; its pages are numbered on their own. */
export function drawQuotationLetter(frame: DocumentFrame, quotation: LetterQuotation, layout?: QuotationLayout) {
  const { doc } = frame;
  const settings = layout ?? frame.template?.design?.quotation ?? defaultDesign().quotation;
  const serif = settings.font === "serif";
  const firstPage = doc.getNumberOfPages();
  // Continuation pages start near the top of the content area (no title block in a letter)
  const pageTop = frame.letterhead ? 4 : frame.top;
  const limit = frame.footerRuleY - 1;
  const size = serif ? 10.5 : 9.5;
  const lineHeight = size * 0.47;
  const font = (text: string, style: "normal" | "bold" = "normal") => {
    // jsPDF's serif knows Latin only; Arabic and other scripts print in the app's font
    doc.setFont(serif && LATIN1.test(text) ? "times" : "helvetica", style);
  };
  const values = { contact: "Sir / Madam", ...quotation.values };

  let y = pageTop + 1;
  const ensure = (height: number) => {
    if (y + height > limit) {
      doc.addPage();
      y = pageTop + 1;
    }
  };
  const underline = (text: string, x: number, at: number) => {
    doc.setLineWidth(0.25);
    doc.setDrawColor(...INK);
    doc.line(x, at + 0.9, x + doc.getTextWidth(text), at + 0.9);
  };
  /** Wrapped text; returns the height used. */
  const paragraph = (text: string, x: number, style: "normal" | "bold" = "normal", width = RIGHT - x) => {
    font(text, style);
    const lines = doc.splitTextToSize(text, width) as string[];
    lines.forEach((line) => {
      ensure(lineHeight);
      doc.text(line, x, y);
      y += lineHeight;
    });
  };

  doc.setTextColor(...INK);
  doc.setFontSize(size);

  // Ref and date, top right
  const refLine = `Ref: ${quotation.number}`;
  const dateLine = `Date: ${letterDate(quotation.date)}`;
  font(refLine, "bold");
  doc.text(refLine, RIGHT, y + 3, { align: "right" });
  font(dateLine, "bold");
  doc.text(dateLine, RIGHT, y + 3 + lineHeight, { align: "right" });
  y += 3 + lineHeight * 2 + 4;

  // To
  const label = "M/S: ";
  font(label);
  doc.text(label, LEFT, y);
  const nameX = LEFT + doc.getTextWidth(label);
  paragraph(quotation.customer.name, nameX, "bold");
  quotation.customer.lines.filter(Boolean).forEach((line) => paragraph(line, nameX));
  if (quotation.customer.attention) paragraph(`Attn: ${quotation.customer.attention}`, LEFT);
  if (quotation.reference) paragraph(quotation.reference, LEFT);
  y += 1.5;

  // Subject, bold and underlined
  if (quotation.subject?.trim()) {
    const subject = `Sub: ${quotation.subject.trim()}`;
    font(subject, "bold");
    (doc.splitTextToSize(subject, WIDTH) as string[]).forEach((line) => {
      ensure(lineHeight);
      doc.text(line, LEFT, y);
      underline(line, LEFT, y);
      y += lineHeight;
    });
    y += 1.5;
  }

  // Opening: the first line is the greeting, the rest are indented paragraphs
  fillLetterText(settings.opening, values).forEach((line, index) => paragraph(line, index === 0 ? LEFT : LEFT + INDENT));
  y += 1;

  // The table: discount and tax columns only when a line has them
  const showDiscount = quotation.lines.some((line) => line.discount);
  const showTax = quotation.lines.some((line) => line.tax);
  const cur = quotation.currency;
  const showItem = quotation.lines.some((line) => line.item);
  const head = ["SN", ...(showItem ? ["Item"] : []), "Description", "Qty", `Rate (${cur})`, ...(showDiscount ? ["Disc."] : []), ...(showTax ? ["Tax"] : []), `Amount (${cur})`];
  const amountColumn = head.length - 1;
  const body: RowInput[] = quotation.lines.flatMap((line, index): RowInput[] => [
    ...(line.heading ? [[{ content: line.heading, colSpan: head.length, styles: { fontStyle: "bold" as const, halign: "left" as const } }]] : []), [
    `${index + 1}.`,
    ...(showItem ? [line.item || ""] : []),
    [line.name, line.detail].filter(Boolean).join("\n"),
    [formatNumber(line.quantity, 3), line.unit].filter(Boolean).join(" "),
    formatAmount(line.rate, cur),
    ...(showDiscount ? [line.discount || ""] : []),
    ...(showTax ? [line.tax || ""] : []),
    formatAmount(line.amount, cur),
  ], ...(line.subtotal ? [[
    { content: line.subtotal[0], colSpan: amountColumn, styles: { halign: "right" as const, fontStyle: "bold" as const } },
    { content: formatAmount(line.subtotal[1], cur), styles: { fontStyle: "bold" as const } },
  ]] : [])]);
  const foot: RowInput[] = [
    ...quotation.totals.map(([text, value]) => [
      { content: text, colSpan: amountColumn, styles: { halign: "right" as const, fontStyle: "normal" as const } },
      { content: formatAmount(value, cur), styles: { fontStyle: "normal" as const } },
    ]),
    [{ content: "Total", colSpan: amountColumn, styles: { halign: "center" as const } }, formatAmount(quotation.grandTotal, cur)],
  ];
  const columnStyles: Record<number, { cellWidth?: number | "auto"; halign?: "left" | "center" | "right" }> = {
    0: { cellWidth: 12, halign: "center" },
  };
  let column = 1;
  if (showItem) columnStyles[column++] = { cellWidth: 17, halign: "center" };
  columnStyles[column++] = { cellWidth: "auto" };
  columnStyles[column++] = { cellWidth: 17, halign: "center" };
  columnStyles[column++] = { cellWidth: 26, halign: "right" };
  if (showDiscount) columnStyles[column++] = { cellWidth: 17, halign: "right" };
  if (showTax) columnStyles[column++] = { cellWidth: 14, halign: "right" };
  columnStyles[column] = { cellWidth: 30, halign: "right" };

  ensure(lineHeight * 4);
  autoTable(doc, {
    startY: y,
    theme: "grid",
    head: [head],
    body,
    foot,
    showHead: "everyPage",
    showFoot: "lastPage",
    margin: { left: LEFT, right: LEFT, top: pageTop, bottom: frame.bottom },
    styles: {
      font: serif ? "times" : "helvetica",
      fontSize: serif ? 10 : 8.8,
      textColor: INK,
      lineColor: INK,
      lineWidth: 0.2,
      cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 },
      fillColor: false,
      valign: "middle",
    },
    headStyles: { fontStyle: "bold", halign: "center", fillColor: false, textColor: INK },
    footStyles: { fontStyle: "bold", halign: "right", fillColor: false, textColor: INK },
    columnStyles,
    didParseCell: (data: CellHookData) => {
      if (data.section === "head" && data.column.index === amountColumn) data.cell.styles.halign = "center";
      const text = (data.cell.text ?? []).join(" ");
      if (serif && !LATIN1.test(text)) data.cell.styles.font = "helvetica";
    },
  });
  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 7;

  // Amount in words
  const words = amountInWords(quotation.grandTotal, cur);
  if (words) {
    const heading = "Amount in words:";
    ensure(lineHeight * 2);
    font(heading, "bold");
    doc.text(heading, LEFT, y);
    underline(heading, LEFT, y);
    const x = LEFT + doc.getTextWidth(heading) + 2;
    paragraph(words, x, "bold");
    y += 3;
  }

  // Headed paragraphs, then how long the price holds
  const sections = [...quotation.sections];
  if (quotation.validUntil) {
    const days = daysBetween(quotation.date, quotation.validUntil);
    sections.push(["Quotation validity", `Valid until ${letterDate(quotation.validUntil)}${days > 0 ? ` (${days} days from the date of quotation)` : ""}`]);
  }
  sections.filter(([, text]) => text?.trim()).forEach(([heading, text]) => {
    const title = `${heading}:`;
    ensure(lineHeight * 2.2);
    font(title, "bold");
    doc.text(title, LEFT, y);
    underline(title, LEFT, y);
    y += lineHeight + 0.6;
    text.trim().split("\n").forEach((line) => paragraph(line, LEFT + INDENT));
    y += 3;
  });

  // Closing, signature and signer: kept together on one page
  const signature = frame.template?.signature;
  const signatureHeight = signature ? settings.signature.height : 8;
  const signer = fillLetterText(settings.signer, values);
  ensure(lineHeight * (2.6 + signer.length) + signatureHeight + 3);
  y += 2;
  if (settings.closing.trim()) paragraph(settings.closing.trim(), LEFT, "bold");
  if (signature) {
    const width = Math.min(70, (signature.width / signature.height) * signatureHeight);
    doc.addImage(signature.dataUrl, "PNG", LEFT, y - 1, width, (width * signature.height) / signature.width, "quotation-signature", "FAST");
  }
  // The next line's letters rise above its baseline: leave room so they clear the signature's foot
  y += signatureHeight + lineHeight * 0.6 + 1;
  signer.forEach((line) => paragraph(line, LEFT));

  // Page numbers when it runs onto more pages
  const lastPage = doc.getNumberOfPages();
  if (lastPage > firstPage) {
    for (let page = firstPage; page <= lastPage; page += 1) {
      doc.setPage(page);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`${quotation.number}  ·  Page ${page - firstPage + 1} of ${lastPage - firstPage + 1}`, RIGHT, frame.footerTextY, { align: "right" });
    }
    doc.setPage(lastPage);
  }
  doc.setTextColor(...INK);
}
