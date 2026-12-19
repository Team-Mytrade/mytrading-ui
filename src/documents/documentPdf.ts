// Printed documents on the company's document template. A document builder lays its page out as always (A4 width,
// 14 mm side margins) and this module fits that layout into the template's content area: the template's page is drawn
// first on every page, then everything the builder draws is scaled into the content area. Without a finalized template
// the document prints in the standard look, exactly as before.
import type { jsPDF } from "jspdf";
import { createPdf } from "../utils/pdfDocument";
import { brandShade } from "../company/brand";
import { loadLetterhead, type Letterhead } from "./templateApi";
import { PAGE_HEIGHT, PAGE_WIDTH, type DocumentType } from "./templateDesign";

/** The side margin every document builder lays out with. */
const BUILDER_MARGIN = 14;
const MM_TO_PT = 72 / 25.4;

export interface DocumentFrame {
  doc: jsPDF;
  /** The company's template is drawn: the builder leaves out its own coloured band and logo and calls title() instead. */
  letterhead: boolean;
  /** Where tables start below the header on every page (autoTable margin.top), and the space they leave at the bottom. */
  top: number;
  bottom: number;
  /** The page-number line and its text, near the bottom of the page. */
  footerRuleY: number;
  footerTextY: number;
  /** On the template: the document's name, its number lines on the right and an optional warning under the name. */
  title: (title: string, lines: string[], warning?: string) => void;
  /** The template used, for the designer's sample. */
  template: Letterhead | null;
}

type Size = { getHeight: () => number; getWidth: () => number };

/**
 * A new A4 document for this type. Pass `letterhead` to print on a given template (the designer's sample), or null for
 * the standard look; leave it out to use the template the company finalized for the type.
 */
export async function openDocumentPdf(type: DocumentType, letterhead?: Letterhead | null): Promise<DocumentFrame> {
  const template = letterhead === undefined ? await loadLetterhead(type) : letterhead;
  const doc = await createPdf({ unit: "mm", format: "a4" });
  const height = doc.internal.pageSize.getHeight();
  if (!template) {
    return { doc, letterhead: false, top: 37, bottom: 18, footerRuleY: height - 13, footerTextY: height - 8, title: () => undefined, template: null };
  }

  const { top, bottom, left, right } = template.area;
  const contentWidth = PAGE_WIDTH - left - right;
  const contentHeight = PAGE_HEIGHT - top - bottom;
  // The builder's 182 mm between its margins become the content area's width; its page is as tall as the content area
  const scale = contentWidth / (PAGE_WIDTH - 2 * BUILDER_MARGIN);
  const virtualHeight = contentHeight / scale;

  // Builders and autoTable read the page height to break pages; jsPDF itself places text by the real A4 page
  const size = doc.internal.pageSize as unknown as Size & Record<string, unknown>;
  size.getHeight = () => virtualHeight;
  Object.defineProperty(size, "height", { get: () => virtualHeight, set: () => undefined, configurable: true, enumerable: true });

  // A builder point (x, y) lands at (left + (x - 14)·scale, top + y·scale) on the real page. In PDF space (points, y up):
  const e = MM_TO_PT * (left - BUILDER_MARGIN * scale);
  const f = MM_TO_PT * (PAGE_HEIGHT * (1 - scale) - top);
  const out = (doc.internal as unknown as { write: (...parts: string[]) => void }).write;
  const n = (v: number) => (Math.round(v * 100000) / 100000).toString();

  const paint = () => {
    out("q");
    // One image object however many pages (the alias)
    doc.addImage(template.image, template.format, 0, 0, PAGE_WIDTH, PAGE_HEIGHT, `letterhead-${template.templateId}-${template.version}`, "FAST");
    out("Q");
    // Everything after this on the page is the builder's, scaled into the content area
    out(`${n(scale)} 0 0 ${n(scale)} ${n(e)} ${n(f)} cm`);
    doc.setLineWidth(0.2);
    doc.setDrawColor(0, 0, 0);
  };
  paint();
  (doc.internal as unknown as { events: { subscribe: (topic: string, callback: () => void) => void } }).events.subscribe("addPage", paint);

  // Tables paint their cells white (and every other row almost white): on the template that would hide its artwork
  // and watermark, so near-white fills are left out, as on printed letterhead. Coloured heads and totals stay.
  const rect = doc.rect.bind(doc);
  const nearWhite = () => {
    const hex = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(doc.getFillColor()));
    return !!hex && hex.slice(1).every((part) => parseInt(part, 16) >= 246);
  };
  (doc as unknown as { rect: (...args: unknown[]) => jsPDF }).rect = (x: unknown, y: unknown, w: unknown, h: unknown, style?: unknown) => {
    const fill = typeof style === "string" && /f/i.test(style);
    if (!fill || !nearWhite()) return rect(x as number, y as number, w as number, h as number, style as string);
    // Outline only, or nothing when the cell had no border
    return /d|s/i.test(style as string) ? rect(x as number, y as number, w as number, h as number, "S") : doc;
  };

  const title = (name: string, lines: string[], warning?: string) => {
    const right = PAGE_WIDTH - BUILDER_MARGIN;
    doc.setTextColor(...brandShade(600));
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(name, BUILDER_MARGIN, 7);
    if (warning) {
      doc.setTextColor(185, 28, 28);
      doc.setFontSize(8);
      doc.text(warning, BUILDER_MARGIN, 11.5);
    }
    doc.setTextColor(15, 23, 42);
    lines.slice(0, 2).forEach((line, i) => {
      doc.setFont("helvetica", i === 0 ? "bold" : "normal");
      doc.setFontSize(i === 0 ? 8.5 : 8);
      doc.text(line, right, 5 + i * 4.5, { align: "right" });
    });
    doc.setDrawColor(...brandShade(600));
    doc.setLineWidth(0.4);
    doc.line(BUILDER_MARGIN, 13.2, right, 13.2);
    doc.setLineWidth(0.2);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(15, 23, 42);
  };

  return {
    doc,
    letterhead: true,
    top: 16,
    bottom: 12,
    footerRuleY: virtualHeight - 8.5,
    footerTextY: virtualHeight - 4,
    title,
    template,
  };
}
