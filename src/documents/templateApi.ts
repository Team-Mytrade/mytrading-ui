// Document templates in user-service (/v1/api/user/company/document-templates): the designer's calls, and the finalized
// template each document prints on (cached briefly per company and document type).
import axios from "axios";
import { decodeAccess, getSelectedTenant } from "../access/access";
import { parseDesign, type ContentArea, type DocumentType, type TemplateDesign } from "./templateDesign";

const BASE = "/v1/api/user/company/document-templates";
// Reads that may find nothing (no template) shouldn't raise the app's error toast
const QUIET = { quiet: true } as object;

export type TemplateStatus = "DRAFT" | "FINAL" | "CHANGED";

export interface TemplateSummary {
  id: number;
  name: string;
  status: TemplateStatus;
  finalVersion: number;
  finalizedAt?: string | null;
  finalizedBy?: string | null;
  documentTypes: DocumentType[];
  defaultTemplate: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
  contentArea?: ContentArea | null;
}

export interface TemplateList {
  templates: TemplateSummary[];
  documentTypes: DocumentType[];
  editable: boolean;
}

export interface TemplateDetail {
  summary: TemplateSummary;
  draftDesign: string;
  finalDesign?: string | null;
}

export interface AssetRef {
  id: number;
  contentType: string;
  size: number;
}

const toNumbers = (area?: ContentArea | null): ContentArea | null =>
  area ? { top: Number(area.top), bottom: Number(area.bottom), left: Number(area.left), right: Number(area.right) } : null;
const summary = (s: TemplateSummary): TemplateSummary => ({ ...s, contentArea: toNumbers(s.contentArea) });
const detail = (d: TemplateDetail): TemplateDetail => ({ ...d, summary: summary(d.summary) });
const list = (l: TemplateList): TemplateList => ({ ...l, templates: l.templates.map(summary) });

/** Pictures by id (they never change), as object URLs for the designer. */
const assetUrls = new Map<number, Promise<string>>();

export const templateApi = {
  list: () => axios.get<TemplateList>(BASE).then((r) => list(r.data)),
  get: (id: number) => axios.get<TemplateDetail>(`${BASE}/${id}`).then((r) => detail(r.data)),
  create: (name: string, design: string) => axios.post<TemplateDetail>(BASE, { name, design }).then((r) => detail(r.data)),
  save: (id: number, change: { name?: string; design?: string }) =>
    axios.put<TemplateDetail>(`${BASE}/${id}`, change).then((r) => detail(r.data)),
  copy: (id: number) => axios.post<TemplateDetail>(`${BASE}/${id}/copy`).then((r) => detail(r.data)),
  discard: (id: number) => axios.post<TemplateDetail>(`${BASE}/${id}/discard`).then((r) => detail(r.data)),
  finalize: (id: number, design: string, area: ContentArea, page: Blob) => {
    const form = new FormData();
    form.append("page", page, page.type === "image/png" ? "page.png" : "page.jpg");
    form.append("design", design);
    form.append("top", String(area.top));
    form.append("bottom", String(area.bottom));
    form.append("left", String(area.left));
    form.append("right", String(area.right));
    return axios.post<TemplateDetail>(`${BASE}/${id}/finalize`, form).then((r) => {
      clearLetterheads();
      return detail(r.data);
    });
  },
  use: (id: number, documentTypes: DocumentType[], defaultTemplate: boolean) =>
    axios.put<TemplateList>(`${BASE}/${id}/use`, { documentTypes, defaultTemplate }).then((r) => {
      clearLetterheads();
      return list(r.data);
    }),
  remove: (id: number) =>
    axios.delete(`${BASE}/${id}`).then(() => {
      clearLetterheads();
    }),
  uploadAsset: (id: number, file: File) => {
    const form = new FormData();
    form.append("file", file);
    return axios.post<AssetRef>(`${BASE}/${id}/assets`, form).then((r) => r.data);
  },
  assetUrl: (assetId: number): Promise<string> => {
    let url = assetUrls.get(assetId);
    if (!url) {
      url = axios.get(`${BASE}/assets/${assetId}`, { responseType: "blob", ...QUIET }).then((r) => URL.createObjectURL(r.data as Blob));
      url.catch(() => assetUrls.delete(assetId));
      assetUrls.set(assetId, url);
    }
    return url;
  },
  finalPageUrl: (id: number) =>
    axios.get(`${BASE}/${id}/page`, { responseType: "blob", params: { at: Date.now() }, ...QUIET }).then((r) => URL.createObjectURL(r.data as Blob)),
};

/* ---------------------------------------------------------------- what documents print on */

/** A picture ready for jsPDF: a PNG data: URL and its pixel size. */
export interface PdfPicture {
  dataUrl: string;
  width: number;
  height: number;
}

/** The finalized template a document prints on: its page (a data: URL for jsPDF) and content area. */
export interface Letterhead {
  documentType: DocumentType;
  templateId: number;
  name: string;
  version: number;
  area: ContentArea;
  image: string;
  format: "PNG" | "JPEG";
  /** The finalized design (its quotation layout); absent from a server that doesn't send it */
  design?: TemplateDesign | null;
  /** The letter layout's signature, when it has one */
  signature?: PdfPicture | null;
}

interface LetterheadInfo {
  documentType: DocumentType;
  templateId: number;
  name: string;
  version: number;
  imageType: string;
  contentArea: ContentArea;
  design?: string | null;
}

/** Any picture the browser can show, as a PNG for jsPDF (transparency kept); null when it can't be read. */
export const pictureForPdf = async (src: string | Blob): Promise<PdfPicture | null> => {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("picture"));
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx || !canvas.width || !canvas.height) return null;
    ctx.drawImage(image, 0, 0);
    return { dataUrl: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
};

// A template finalized by someone else reaches documents within this long
const FRESH_MS = 2 * 60 * 1000;
const infos = new Map<string, { at: number; info: Promise<LetterheadInfo | null> }>();
const pages = new Map<string, Promise<string>>();
const signatures = new Map<string, Promise<PdfPicture | null>>();

const companyKey = () => {
  let token: string | null = null;
  try {
    token = localStorage.getItem("accessToken");
  } catch {
    token = null;
  }
  return `${decodeAccess(token).tenantId ?? ""}|${getSelectedTenant() ?? ""}`;
};

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Forget what was read, after the templates change (Finalize, Use for, Delete). */
export const clearLetterheads = () => infos.clear();

/**
 * The template a document of this type prints on, or null for the standard look (none finalized for it, or it can't be
 * read: the document still prints).
 */
export const loadLetterhead = async (documentType: DocumentType): Promise<Letterhead | null> => {
  const key = `${companyKey()}|${documentType}`;
  let entry = infos.get(key);
  if (!entry || Date.now() - entry.at > FRESH_MS) {
    const info = axios
      .get<LetterheadInfo | "">(`${BASE}/for/${documentType}`, QUIET)
      .then((r) => (r.status === 204 || !r.data ? null : (r.data as LetterheadInfo)))
      .catch(() => null);
    entry = { at: Date.now(), info };
    infos.set(key, entry);
  }
  const info = await entry.info;
  if (!info?.contentArea) return null;
  const pageKey = `${companyKey()}|${info.templateId}|${info.version}`;
  let page = pages.get(pageKey);
  if (!page) {
    page = axios.get(`${BASE}/for/${documentType}/page`, { responseType: "blob", ...QUIET }).then((r) => blobToDataUrl(r.data as Blob));
    page.catch(() => pages.delete(pageKey));
    pages.set(pageKey, page);
  }
  try {
    const image = await page;
    const design = info.design ? parseDesign(info.design) : null;
    // A quotation in the letter layout signs with the template's picture (a missing one just leaves the space)
    let signature: PdfPicture | null = null;
    const signatureId = design?.quotation.signature.assetId;
    if (documentType === "QUOTATION" && design?.quotation.layout === "letter" && signatureId) {
      const signatureKey = `${companyKey()}|${documentType}|${signatureId}`;
      let loading = signatures.get(signatureKey);
      if (!loading) {
        loading = axios
          .get(`${BASE}/for/${documentType}/assets/${signatureId}`, { responseType: "blob", ...QUIET })
          .then((r) => pictureForPdf(r.data as Blob))
          .catch(() => null);
        signatures.set(signatureKey, loading);
      }
      signature = await loading;
      if (!signature) signatures.delete(signatureKey);
    }
    return {
      documentType,
      templateId: info.templateId,
      name: info.name,
      version: info.version,
      area: toNumbers(info.contentArea)!,
      image,
      format: info.imageType === "image/png" ? "PNG" : "JPEG",
      design,
      signature,
    };
  } catch {
    return null;
  }
};
