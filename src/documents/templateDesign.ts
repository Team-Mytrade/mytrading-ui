// A document template's design (Settings → Document Templates): the A4 page a company's quotations, invoices and other
// documents print on. The designer edits it as JSON; user-service stores it and, on Finalize, the page rendered from it
// (letterheadCanvas.ts) with its content area. Measures are millimetres, text sizes points.
import type { CompanyProfile } from "../company/companyApi";
import { companyAddressLines, companyTaxLine } from "../company/companyApi";

export const PAGE_WIDTH = 210;
export const PAGE_HEIGHT = 297;

/** The documents a template can be used for (user-service DocumentTemplateService.DOCUMENT_TYPES). */
export const DOCUMENT_TYPES = ["QUOTATION", "PROFORMA", "INVOICE", "CREDIT_NOTE", "PURCHASE_ORDER", "RFQ", "DELIVERY_CHALLAN"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  QUOTATION: "Quotations",
  PROFORMA: "Proforma invoices",
  INVOICE: "Tax invoices",
  CREDIT_NOTE: "Credit notes",
  PURCHASE_ORDER: "Purchase orders",
  RFQ: "Requests for quotation",
  DELIVERY_CHALLAN: "Delivery challans",
};

export type Align = "left" | "center" | "right";

export interface TextBlock {
  /** Lines; {company}, {legalName}, {address}, {phone}, {email}, {website}, {taxNumber} are filled from Company Settings. */
  text: string;
  align: Align;
  size: number;
  color: string;
  bold: "none" | "first" | "all";
}

export interface Rule {
  show: boolean;
  color: string;
  /** mm */
  thickness: number;
}

export interface Band {
  show: boolean;
  color: string;
}

export interface Picture {
  assetId: number | null;
  /** stretch: the whole area; left / center / right: fitted inside the margins */
  align: Align | "stretch";
}

/**
 * How a quotation lays out inside the content area. standard: the app's boxed layout. letter: a business letter (ref and
 * date, the customer and Attn, subject, opening lines, one plain table, total in words, terms, closing and signature).
 */
export interface QuotationLayout {
  layout: "standard" | "letter";
  font: "serif" | "sans";
  /** Lines before the table; {customer} and {contact} fill in */
  opening: string;
  /** Under the terms, e.g. "Thanks & Regards" */
  closing: string;
  /** Under the signature; {salesPerson}, {salesPersonEmail} and the company placeholders fill in */
  signer: string;
  /** A picture never printed on the page itself: the letter places it (mm high) */
  signature: { assetId: number | null; height: number };
}

export interface TemplateDesign {
  version: 1;
  background: { assetId: number | null; fit: "cover" | "contain" | "stretch"; opacity: number; color: string };
  header: { height: number; band: Band; image: Picture; logo: { show: boolean; align: Align; height: number }; text: TextBlock; rule: Rule };
  footer: { height: number; band: Band; image: Picture; text: TextBlock; rule: Rule };
  body: {
    left: number;
    right: number;
    /** Space between the header and the content, and between the content and the footer */
    gapTop: number;
    gapBottom: number;
    watermark: { kind: "none" | "logo" | "text" | "image"; text: string; assetId: number | null; opacity: number; size: number; angle: number };
  };
  quotation: QuotationLayout;
}

export const LETTER_PLACEHOLDERS = ["{customer}", "{contact}", "{salesPerson}", "{salesPersonEmail}", "{company}", "{phone}", "{email}"] as const;

/** Where a document prints: distances from the page edges (mm). */
export interface ContentArea {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/** Limits user-service checks on Finalize (DocumentTemplateService). */
export const LIMITS = { minSide: 5, maxSide: 40, minEdge: 5, minWidth: 140, minHeight: 150, maxHeader: 120, maxFooter: 80 };

export const PLACEHOLDERS = ["{company}", "{legalName}", "{address}", "{phone}", "{email}", "{website}", "{taxNumber}"] as const;

export const defaultDesign = (brand = "#0891B2"): TemplateDesign => ({
  version: 1,
  background: { assetId: null, fit: "cover", opacity: 100, color: "#FFFFFF" },
  header: {
    height: 34,
    band: { show: false, color: brand },
    image: { assetId: null, align: "stretch" },
    logo: { show: true, align: "left", height: 16 },
    text: { text: "{legalName}\n{address}\n{phone}  ·  {email}\n{taxNumber}", align: "right", size: 8.5, color: "#334155", bold: "first" },
    rule: { show: true, color: brand, thickness: 0.6 },
  },
  footer: {
    height: 16,
    band: { show: false, color: brand },
    image: { assetId: null, align: "stretch" },
    text: { text: "{company}  ·  {website}\nThank you for your business", align: "center", size: 7.5, color: "#64748B", bold: "none" },
    rule: { show: true, color: "#CBD5E1", thickness: 0.3 },
  },
  body: {
    left: 15,
    right: 15,
    gapTop: 6,
    gapBottom: 4,
    watermark: { kind: "none", text: "", assetId: null, opacity: 6, size: 60, angle: -30 },
  },
  quotation: {
    layout: "standard",
    font: "serif",
    opening: "Dear Sir / Madam,\nWith reference to your enquiry, we are pleased to submit our best price as below.",
    closing: "Thanks & Regards",
    signer: "{salesPerson}\n{company}",
    signature: { assetId: null, height: 14 },
  },
});

const num = (value: unknown, fallback: number, min: number, max: number) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const colour = (value: unknown, fallback: string) => (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toUpperCase() : fallback);
const asset = (value: unknown) => (Number.isInteger(value) && Number(value) > 0 ? Number(value) : null);
const ALIGNS = ["left", "center", "right"] as const;

/** A stored design read back with every field present and in range (older or hand-made designs included). */
export const normalizeDesign = (raw: unknown, brand?: string): TemplateDesign => {
  const d = defaultDesign(brand);
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const text = (v: any, f: TextBlock): TextBlock => ({
    text: typeof v?.text === "string" ? v.text.slice(0, 1000) : f.text,
    align: pick(v?.align, ALIGNS, f.align),
    size: num(v?.size, f.size, 5, 24),
    color: colour(v?.color, f.color),
    bold: pick(v?.bold, ["none", "first", "all"] as const, f.bold),
  });
  const rule = (v: any, f: Rule): Rule => ({ show: v?.show ?? f.show, color: colour(v?.color, f.color), thickness: num(v?.thickness, f.thickness, 0.1, 3) });
  const band = (v: any, f: Band): Band => ({ show: Boolean(v?.show ?? f.show), color: colour(v?.color, f.color) });
  const picture = (v: any, f: Picture): Picture => ({ assetId: asset(v?.assetId), align: pick(v?.align, [...ALIGNS, "stretch"] as const, f.align) });
  return {
    version: 1,
    background: {
      assetId: asset(r.background?.assetId),
      fit: pick(r.background?.fit, ["cover", "contain", "stretch"] as const, d.background.fit),
      opacity: num(r.background?.opacity, d.background.opacity, 0, 100),
      color: colour(r.background?.color, d.background.color),
    },
    header: {
      height: num(r.header?.height, d.header.height, 0, LIMITS.maxHeader),
      band: band(r.header?.band, d.header.band),
      image: picture(r.header?.image, d.header.image),
      logo: {
        show: Boolean(r.header?.logo?.show ?? d.header.logo.show),
        align: pick(r.header?.logo?.align, ALIGNS, d.header.logo.align),
        height: num(r.header?.logo?.height, d.header.logo.height, 4, 60),
      },
      text: text(r.header?.text, d.header.text),
      rule: rule(r.header?.rule, d.header.rule),
    },
    footer: {
      height: num(r.footer?.height, d.footer.height, 0, LIMITS.maxFooter),
      band: band(r.footer?.band, d.footer.band),
      image: picture(r.footer?.image, d.footer.image),
      text: text(r.footer?.text, d.footer.text),
      rule: rule(r.footer?.rule, d.footer.rule),
    },
    body: {
      left: num(r.body?.left, d.body.left, LIMITS.minSide, LIMITS.maxSide),
      right: num(r.body?.right, d.body.right, LIMITS.minSide, LIMITS.maxSide),
      gapTop: num(r.body?.gapTop, d.body.gapTop, 0, 40),
      gapBottom: num(r.body?.gapBottom, d.body.gapBottom, 0, 40),
      watermark: {
        kind: pick(r.body?.watermark?.kind, ["none", "logo", "text", "image"] as const, d.body.watermark.kind),
        text: typeof r.body?.watermark?.text === "string" ? r.body.watermark.text.slice(0, 60) : "",
        assetId: asset(r.body?.watermark?.assetId),
        opacity: num(r.body?.watermark?.opacity, d.body.watermark.opacity, 1, 60),
        size: num(r.body?.watermark?.size, d.body.watermark.size, 10, 100),
        angle: num(r.body?.watermark?.angle, d.body.watermark.angle, -90, 90),
      },
    },
    quotation: {
      layout: pick(r.quotation?.layout, ["standard", "letter"] as const, d.quotation.layout),
      font: pick(r.quotation?.font, ["serif", "sans"] as const, d.quotation.font),
      opening: typeof r.quotation?.opening === "string" ? r.quotation.opening.slice(0, 600) : d.quotation.opening,
      closing: typeof r.quotation?.closing === "string" ? r.quotation.closing.slice(0, 120) : d.quotation.closing,
      signer: typeof r.quotation?.signer === "string" ? r.quotation.signer.slice(0, 300) : d.quotation.signer,
      signature: {
        assetId: asset(r.quotation?.signature?.assetId),
        height: num(r.quotation?.signature?.height, d.quotation.signature.height, 6, 40),
      },
    },
  };
};

export const parseDesign = (json: string | null | undefined, brand?: string): TemplateDesign => {
  try {
    return normalizeDesign(json ? JSON.parse(json) : null, brand);
  } catch {
    return defaultDesign(brand);
  }
};

const round = (n: number) => Math.round(n * 100) / 100;

export const contentArea = (d: TemplateDesign): ContentArea => ({
  top: round(d.header.height + d.body.gapTop),
  bottom: round(d.footer.height + d.body.gapBottom),
  left: round(d.body.left),
  right: round(d.body.right),
});

/** What would stop Finalize (the same rules user-service applies), in words for the designer; empty when none. */
export const contentAreaProblems = (d: TemplateDesign): string[] => {
  const area = contentArea(d);
  const problems: string[] = [];
  if (PAGE_HEIGHT - area.top - area.bottom < LIMITS.minHeight) {
    problems.push(`The content area must be at least ${LIMITS.minHeight} mm high: make the header or footer smaller.`);
  }
  if (PAGE_WIDTH - area.left - area.right < LIMITS.minWidth) {
    problems.push(`The content area must be at least ${LIMITS.minWidth} mm wide: make the side margins smaller.`);
  }
  if (area.top < LIMITS.minEdge || area.bottom < LIMITS.minEdge) {
    problems.push(`Leave at least ${LIMITS.minEdge} mm above and below the content.`);
  }
  return problems;
};

/** The picture ids a design uses. */
export const designAssets = (d: TemplateDesign): number[] =>
  [d.background.assetId, d.header.image.assetId, d.footer.image.assetId, d.body.watermark.kind === "image" ? d.body.watermark.assetId : null]
    .filter((id): id is number => typeof id === "number");

/** The text with its placeholders filled from Company Settings; lines that only held empty placeholders are dropped. */
export const fillPlaceholders = (text: string, company: CompanyProfile | null): string[] => {
  const values: Record<string, string> = {
    "{company}": company?.companyName ?? "",
    "{legalName}": company?.legalName || company?.companyName || "",
    "{address}": companyAddressLines(company).join(", "),
    "{phone}": company?.phone ?? "",
    "{email}": company?.email ?? "",
    "{website}": company?.website ?? "",
    "{taxNumber}": companyTaxLine(company),
  };
  return text.split("\n").flatMap((line) => {
    if (!/\{[a-zA-Z]+\}/.test(line)) return [line];
    const filled = line.replace(/\{[a-zA-Z]+\}/g, (key) => values[key] ?? key);
    // "{phone}  ·  {email}" without an email: no dangling separator
    const tidy = filled.replace(/^[\s·|,]+|[\s·|,]+$/g, "").replace(/(\s*[·|]\s*){2,}/g, "  ·  ");
    return tidy.trim() ? [tidy] : [];
  });
};
