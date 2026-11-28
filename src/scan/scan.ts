import { useEffect, useRef } from "react";

/**
 * Barcode scanning (backlog 9.1.3 / 7.1.2, step 1), shared by the warehouse screens and the till.
 * - A USB or Bluetooth scanner types the code and presses Enter: in a text box the page reads it like typing;
 *   anywhere else on the page useBarcodeScanner catches it (fast keys ending with Enter).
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

const editable = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
};

/**
 * Calls onScan with each code a keyboard-type scanner sends while the cursor isn't in a text box (text boxes get the
 * code themselves). Off while enabled is false (a dialog is open, say).
 */
export function useBarcodeScanner(onScan: (code: string) => void, enabled = true) {
  const handler = useRef(onScan);
  handler.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let last = 0;
    const onKey = (event: KeyboardEvent) => {
      if (editable(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const now = Date.now();
      if (now - last > SCANNER_GAP_MS) buffer = "";
      last = now;
      if (event.key === "Enter") {
        if (buffer.length >= MIN_LENGTH) {
          event.preventDefault();
          handler.current(buffer);
        }
        buffer = "";
      } else if (event.key.length === 1) {
        buffer += event.key;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

// The browser's own barcode reader (Chrome on Android and ChromeOS, Edge on some devices); not in TypeScript's DOM types yet
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

export const detectorClass = (): BarcodeDetectorCtor | null =>
  (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null;

/** Whether this browser can read barcodes with the camera here (it needs the reader and a secure page). */
export const cameraScanAvailable = () => !!detectorClass() && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
