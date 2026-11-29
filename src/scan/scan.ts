import { useEffect, useRef } from "react";

/**
 * Barcode scanning (backlog 9.1.3 / 7.1.2, step 1), shared by the warehouse screens and the till.
 * - A USB or Bluetooth scanner types the code and presses Enter: in a text box the page reads it like typing;
 *   on the rest of the page, and in quantity boxes, useBarcodeScanner catches it (fast keys ending with Enter).
 * - CameraScanButton (CameraScan.tsx) reads a barcode with the phone's camera where the browser can (Chrome on Android,
 *   over https).
 * - matchScan finds the product a code belongs to: its barcode or code, or one of its units' own barcodes (a carton).
 */

export interface ScanUnit {
  unitCode: string;
  factor: number;
  barcode?: string | null;
}

export interface ScanProduct {
  id: number;
  productCode?: string | null;
  productName?: string | null;
  barcode?: string | null;
  uom?: string | null;
  units?: ScanUnit[] | null;
}

/** What a scan found: the product, and the unit scanned (null = the product's own barcode or code: its base unit). */
export interface ScanMatch<P extends ScanProduct> {
  product: P;
  unitCode: string | null;
  factor: number;
}

const same = (a: unknown, b: string) => String(a ?? "").trim().toLowerCase() === b;

export function matchScan<P extends ScanProduct>(products: P[], code: string): ScanMatch<P> | null {
  const q = code.trim().toLowerCase();
  if (!q) return null;
  const own = products.find((p) => same(p.barcode, q)) ?? products.find((p) => same(p.productCode, q));
  if (own) return { product: own, unitCode: null, factor: 1 };
  for (const product of products) {
    const unit = (product.units ?? []).find((u) => same(u.barcode, q));
    if (unit) return { product, unitCode: unit.unitCode, factor: Number(unit.factor) || 1 };
  }
  return null;
}

// A scanner sends its keys far faster than anyone types
const SCANNER_GAP_MS = 50;
const MIN_LENGTH = 3;
// In a quantity box only a longer run counts as a scan, so a quickly typed number never does
const MIN_LENGTH_IN_NUMBER = 6;

const isNumberBox = (el: HTMLElement | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "number";

const editable = (el: HTMLElement | null) =>
  !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

/**
 * Calls onScan with each code a keyboard-type scanner sends. Text boxes get the code themselves, as if typed. In a
 * quantity box the digits would change the quantity, so with a snapshot (which returns how to put things back as they
 * were before the scan's first key) they're undone and the code is scanned instead; without one, number boxes are left
 * alone. Off while enabled is false (a dialog is open, say).
 */
export function useBarcodeScanner(onScan: (code: string) => void, enabled = true, snapshot?: () => () => void) {
  const handler = useRef(onScan);
  handler.current = onScan;
  const before = useRef(snapshot);
  before.current = snapshot;
  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;
    let putBack: (() => void) | null = null;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const number = isNumberBox(target);
      if ((editable(target) && !(number && before.current)) || event.ctrlKey || event.metaKey || event.altKey) {
        buffer = "";
        return;
      }
      const now = Date.now();
      if (now - last > SCANNER_GAP_MS) buffer = "";
      last = now;
      if (event.key === "Enter") {
        const code = buffer;
        buffer = "";
        if (code.length < (number ? MIN_LENGTH_IN_NUMBER : MIN_LENGTH)) return;
        // Not for the form or the focused button: the Enter belongs to the scan
        event.preventDefault();
        event.stopPropagation();
        if (number) {
          putBack?.();
          target?.blur();
        }
        // After the page has drawn what was put back, so the scan adds to that
        window.setTimeout(() => handler.current(code), 0);
      } else if (event.key.length === 1) {
        if (!buffer) putBack = number ? before.current?.() ?? null : null;
        buffer += event.key;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled]);
}

// The browser's own barcode reader (Chrome on Android and ChromeOS, Edge on some devices); not in TypeScript's DOM types yet
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export const detectorClass = (): BarcodeDetectorCtor | null =>
  (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null;

/** Whether this browser can read barcodes with the camera here (it needs the reader and a secure page). */
export const cameraScanAvailable = () => !!detectorClass() && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
