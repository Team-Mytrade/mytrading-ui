// Draws a document template's design on a canvas: the designer's live preview, and the page Finalize stores (rendered
// at print resolution). The browser draws the text, so every language the screen shows (Arabic joined and right to
// left included) prints on the template.
import type { CompanyLogo, CompanyProfile } from "../company/companyApi";
import {
  PAGE_HEIGHT, PAGE_WIDTH, contentArea, designAssets, fillPlaceholders, type Align, type Picture, type TemplateDesign, type TextBlock,
} from "./templateDesign";
import { templateApi } from "./templateApi";

export interface LetterheadInputs {
  design: TemplateDesign;
  company: CompanyProfile | null;
  logo: CompanyLogo | null;
  /** The design's pictures by asset id (loadDesignImages) */
  images: Map<number, HTMLImageElement>;
}

const PT_TO_MM = 25.4 / 72;
const RTL = /[֐-ࣿיִ-﷿ﹰ-ﻼ]/;
/** Print resolution of the finalized page. */
export const PRINT_DPI = 200;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Picture could not be read"));
    img.src = src;
  });

const logoImages = new Map<string, Promise<HTMLImageElement>>();

/** The design's pictures (and the company logo under key 0), loaded for drawing; a picture that fails is left out. */
export async function loadDesignImages(design: TemplateDesign, logo: CompanyLogo | null): Promise<Map<number, HTMLImageElement>> {
  const images = new Map<number, HTMLImageElement>();
  await Promise.all(designAssets(design).map(async (id) => {
    try {
      images.set(id, await loadImage(await templateApi.assetUrl(id)));
    } catch {
      /* drawn without it */
    }
  }));
  if (logo) {
    let img = logoImages.get(logo.dataUrl);
    if (!img) {
      img = loadImage(logo.dataUrl);
      logoImages.set(logo.dataUrl, img);
    }
    try {
      images.set(0, await img);
    } catch {
      /* no logo */
    }
  }
  return images;
}

const fontFamily = () => {
  try {
    return getComputedStyle(document.body).fontFamily || "sans-serif";
  } catch {
    return "sans-serif";
  }
};

type Box = { x: number; y: number; w: number; h: number };

/** Draws a picture into a box: cover (fills, cropped), contain (whole picture, aligned) or stretch (fills exactly). */
const drawPicture = (ctx: CanvasRenderingContext2D, img: HTMLImageElement, box: Box, fit: "cover" | "contain" | "stretch", align: Align = "center") => {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih || box.w <= 0 || box.h <= 0) return;
  if (fit === "stretch") {
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
    return;
  }
  const scale = fit === "cover" ? Math.max(box.w / iw, box.h / ih) : Math.min(box.w / iw, box.h / ih);
  const w = iw * scale;
  const h = ih * scale;
  const x = fit === "cover" || align === "center" ? box.x + (box.w - w) / 2 : align === "left" ? box.x : box.x + box.w - w;
  const y = box.y + (box.h - h) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
};

const areaPicture = (ctx: CanvasRenderingContext2D, picture: Picture, images: Map<number, HTMLImageElement>, full: Box, inner: Box) => {
  const img = picture.assetId ? images.get(picture.assetId) : undefined;
  if (!img) return;
  if (picture.align === "stretch") drawPicture(ctx, img, full, "cover");
  else drawPicture(ctx, img, inner, "contain", picture.align);
};

/** Lines of text in a box, centred top to bottom; x is the left, centre or right edge by the alignment. */
const drawLines = (ctx: CanvasRenderingContext2D, lines: string[], block: TextBlock, x: number, top: number, family: string) => {
  const size = block.size * PT_TO_MM;
  const lineHeight = size * 1.35;
  ctx.fillStyle = block.color;
  ctx.textAlign = block.align;
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    const bold = block.bold === "all" || (block.bold === "first" && i === 0);
    ctx.font = `${bold ? 700 : 400} ${size}px ${family}`;
    ctx.direction = RTL.test(line) ? "rtl" : "ltr";
    ctx.fillText(line, x, top + lineHeight * (i + 0.5));
  });
  ctx.direction = "ltr";
};

const blockHeight = (lines: string[], block: TextBlock) => lines.length * block.size * PT_TO_MM * 1.35;

/**
 * Draws the page in millimetres on a context already scaled to the canvas (ctx.scale(pxPerMm, pxPerMm)).
 * showGuides: the content area as a dashed frame (the designer's preview only, never on the finalized page).
 */
export function drawLetterhead(ctx: CanvasRenderingContext2D, inputs: LetterheadInputs, showGuides = false) {
  const { design, company, images } = inputs;
  const family = fontFamily();
  const W = PAGE_WIDTH;
  const H = PAGE_HEIGHT;
  const L = design.body.left;
  const R = design.body.right;
  const area = contentArea(design);

  // Page colour and background picture
  ctx.save();
  ctx.fillStyle = design.background.color;
  ctx.fillRect(0, 0, W, H);
  const background = design.background.assetId ? images.get(design.background.assetId) : undefined;
  if (background) {
    ctx.globalAlpha = design.background.opacity / 100;
    drawPicture(ctx, background, { x: 0, y: 0, w: W, h: H }, design.background.fit);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Watermark in the middle of the content area
  const mark = design.body.watermark;
  const content: Box = { x: area.left, y: area.top, w: W - area.left - area.right, h: H - area.top - area.bottom };
  if (mark.kind !== "none") {
    ctx.save();
    ctx.globalAlpha = mark.opacity / 100;
    ctx.translate(content.x + content.w / 2, content.y + content.h / 2);
    ctx.rotate((mark.angle * Math.PI) / 180);
    const width = (content.w * mark.size) / 100;
    if (mark.kind === "text" && mark.text.trim()) {
      ctx.font = `700 10px ${family}`;
      const measured = ctx.measureText(mark.text).width || 1;
      const size = Math.min(80, (10 * width) / measured);
      ctx.font = `700 ${size}px ${family}`;
      ctx.fillStyle = "#0F172A";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.direction = RTL.test(mark.text) ? "rtl" : "ltr";
      ctx.fillText(mark.text, 0, 0);
    } else {
      const img = mark.kind === "logo" ? images.get(0) : mark.assetId ? images.get(mark.assetId) : undefined;
      if (img) {
        const h = (width * (img.naturalHeight || 1)) / (img.naturalWidth || 1);
        ctx.drawImage(img, -width / 2, -h / 2, width, h);
      }
    }
    ctx.restore();
  }

  // Header
  const header = design.header;
  if (header.height > 0) {
    const full: Box = { x: 0, y: 0, w: W, h: header.height };
    const inner: Box = { x: L, y: 2, w: W - L - R, h: Math.max(0, header.height - 4) };
    if (header.band.show) {
      ctx.fillStyle = header.band.color;
      ctx.fillRect(0, 0, W, header.height);
    }
    areaPicture(ctx, header.image, images, full, inner);
    const lines = fillPlaceholders(header.text.text, company).filter((line) => line.trim());
    const textHeight = blockHeight(lines, header.text);
    const logo = header.logo.show ? images.get(0) : undefined;
    let logoW = 0;
    let logoH = 0;
    if (logo) {
      logoH = Math.min(header.logo.height, inner.h);
      logoW = (logoH * (logo.naturalWidth || 1)) / (logo.naturalHeight || 1);
      if (logoW > inner.w / 2) {
        logoW = inner.w / 2;
        logoH = (logoW * (logo.naturalHeight || 1)) / (logo.naturalWidth || 1);
      }
    }
    const stacked = logo && header.logo.align === "center" && header.text.align === "center" && lines.length > 0;
    if (logo) {
      const x = header.logo.align === "left" ? L : header.logo.align === "right" ? W - R - logoW : (W - logoW) / 2;
      const y = stacked ? (header.height - (logoH + 2 + textHeight)) / 2 : (header.height - logoH) / 2;
      ctx.drawImage(logo, x, y, logoW, logoH);
    }
    if (lines.length) {
      const beside = logo && header.logo.align === header.text.align && !stacked ? logoW + 4 : 0;
      const x = header.text.align === "left" ? L + beside : header.text.align === "right" ? W - R - beside : W / 2;
      const top = stacked ? (header.height - (logoH + 2 + textHeight)) / 2 + logoH + 2 : (header.height - textHeight) / 2;
      drawLines(ctx, lines, header.text, x, top, family);
    }
    if (header.rule.show) {
      ctx.strokeStyle = header.rule.color;
      ctx.lineWidth = header.rule.thickness;
      ctx.beginPath();
      ctx.moveTo(L, header.height - header.rule.thickness / 2);
      ctx.lineTo(W - R, header.height - header.rule.thickness / 2);
      ctx.stroke();
    }
  }

  // Footer
  const footer = design.footer;
  if (footer.height > 0) {
    const y0 = H - footer.height;
    const full: Box = { x: 0, y: y0, w: W, h: footer.height };
    const inner: Box = { x: L, y: y0 + 1.5, w: W - L - R, h: Math.max(0, footer.height - 3) };
    if (footer.band.show) {
      ctx.fillStyle = footer.band.color;
      ctx.fillRect(0, y0, W, footer.height);
    }
    areaPicture(ctx, footer.image, images, full, inner);
    const lines = fillPlaceholders(footer.text.text, company).filter((line) => line.trim());
    if (lines.length) {
      const x = footer.text.align === "left" ? L : footer.text.align === "right" ? W - R : W / 2;
      drawLines(ctx, lines, footer.text, x, y0 + (footer.height - blockHeight(lines, footer.text)) / 2, family);
    }
    if (footer.rule.show) {
      ctx.strokeStyle = footer.rule.color;
      ctx.lineWidth = footer.rule.thickness;
      ctx.beginPath();
      ctx.moveTo(L, y0 + footer.rule.thickness / 2);
      ctx.lineTo(W - R, y0 + footer.rule.thickness / 2);
      ctx.stroke();
    }
  }

  if (showGuides) {
    ctx.save();
    ctx.strokeStyle = "rgba(8, 145, 178, 0.9)";
    ctx.lineWidth = 0.35;
    ctx.setLineDash([2, 1.5]);
    ctx.strokeRect(content.x, content.y, content.w, content.h);
    ctx.fillStyle = "rgba(8, 145, 178, 0.05)";
    ctx.fillRect(content.x, content.y, content.w, content.h);
    ctx.restore();
  }
}

/** The page at print resolution, as Finalize stores it: JPEG, kept small enough to send with every document. */
export async function renderLetterheadPage(inputs: LetterheadInputs): Promise<Blob> {
  const pxPerMm = PRINT_DPI / 25.4;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(PAGE_WIDTH * pxPerMm);
  canvas.height = Math.round(PAGE_HEIGHT * pxPerMm);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't draw the template");
  ctx.scale(canvas.width / PAGE_WIDTH, canvas.height / PAGE_HEIGHT);
  drawLetterhead(ctx, inputs, false);
  const toBlob = (quality: number) =>
    new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The page could not be made"))), "image/jpeg", quality));
  // The page goes into every document the company prints or sends: keep it under about 900 KB
  let blob = await toBlob(0.92);
  for (const quality of [0.85, 0.75, 0.65]) {
    if (blob.size <= 900_000) break;
    blob = await toBlob(quality);
  }
  return blob;
}

/** Pictures user-service keeps for a template: PNG, JPEG or WebP, up to 2 MB. */
export const STORED_PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_STORED_PICTURE_BYTES = 2 * 1024 * 1024;
/** A4 at 300 DPI on its long side: more never shows, at the page's 200 DPI. */
const MAX_PICTURE_SIDE = 3508;

/**
 * A picture ready to upload: as it is when user-service can keep it, else redrawn smaller (a scanned letterhead, a
 * phone photo) or in a kept format (GIF, BMP). Transparent pictures stay PNG or WebP; others become JPEG.
 * Null when the browser can't read it.
 */
export async function fitPicture(file: File): Promise<{ file: File; changed: boolean } | null> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const longSide = Math.max(bitmap.width, bitmap.height);
  if (STORED_PICTURE_TYPES.includes(file.type) && file.size <= MAX_STORED_PICTURE_BYTES && longSide <= MAX_PICTURE_SIDE) {
    bitmap.close();
    return { file, changed: false };
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const draw = (scale: number) => {
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  };
  let scale = Math.min(1, MAX_PICTURE_SIDE / longSide);
  draw(scale);
  // Any see-through pixel (a logo or signature on transparent ground) keeps transparency
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  let transparent = false;
  for (let i = 3; i < pixels.length; i += 16) {
    if (pixels[i] < 250) {
      transparent = true;
      break;
    }
  }
  const encode = (type: string, quality?: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
  const tries: [string, number | undefined][] = transparent
    ? [["image/png", undefined], ["image/webp", 0.92], ["image/webp", 0.82]]
    : [["image/jpeg", 0.92], ["image/jpeg", 0.85], ["image/jpeg", 0.75]];
  for (let round = 0; round < 4; round += 1) {
    for (const [type, quality] of tries) {
      const blob = await encode(type, quality);
      // A browser that can't write WebP gives PNG instead: only a kept type counts
      if (blob && STORED_PICTURE_TYPES.includes(blob.type) && blob.size <= MAX_STORED_PICTURE_BYTES) {
        bitmap.close();
        const extension = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
        const name = `${file.name.replace(/\.[^.]+$/, "") || "picture"}.${extension}`;
        return { file: new File([blob], name, { type: blob.type }), changed: true };
      }
    }
    scale *= 0.75;
    draw(scale);
  }
  bitmap.close();
  return null;
}

/** The same page as a data: URL, for a sample document printed on the draft before it is finalized. */
export const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
