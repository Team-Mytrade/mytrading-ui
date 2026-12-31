import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import CloseButton from "../../components/common/CloseButton";
import { errorText } from "../../access/accessApi";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import type { PurchaseRecord } from "../Purchase/resource/types";
import { formValues, PhotoProduct, toCheck } from "./photoProducts";
import { pw } from "./photoWords";
import { smallerPhoto } from "./smallerPhoto";

const URL_PHOTO = "/v1/api/common/products/from-photo";
/** Small print on a catalogue page must stay readable. */
const LONGEST_SIDE = 2000;
const MOST_PDF_BYTES = 5 * 1024 * 1024;
const WHY: Record<string, string> = {
  NOT_SET_UP: "AI isn't set up on this server yet.", OFF: "AI features are off for your company.", USED_UP: "This month's AI uses are all used.",
};
const HAVE = {
  BARCODE: "You have a product with this barcode: {name} ({code})", MODEL: "You have a product with this model number: {name} ({code})",
  NAME: "You have a product with this name: {name} ({code})",
};
const QUIET = { quiet: true } as object;
const MAIN_BUTTON = "inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50";
const BUTTON =
  "inline-flex h-9 shrink-0 items-center rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200";

interface Reading { onePhoto: boolean; products: PhotoProduct[]; more: boolean; usedThisMonth: number; monthlyLimit: number | null }
interface Props {
  open: boolean;
  asksArabic: boolean;
  onClose: () => void;
  /** Opens the product form with it. picture: a photo of just this product. */
  onUse: (values: PurchaseRecord, check: string[], picture: File | null) => void;
}

/**
 * From a photo (master.product-from-photo): AI reads a photo of a product or a page of a vendor's catalogue, and the person
 * opens the usual product form with what was read. It stays mounted while closed, so the other products of a page are still
 * there after the first was added.
 */
export default function ProductFromPhoto({ open, asksArabic, onClose, onUse }: Props) {
  const [why, setWhy] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [opened, setOpened] = useState<number[]>([]);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    if (!open) return;
    const cantSay = pw("AI can't be used right now; try again shortly.");
    axios.get<{ ready: boolean; why: string | null }>(URL_PHOTO, QUIET).then(
      ({ data }) => live.current && setWhy(data.ready ? null : WHY[data.why ?? ""] ? pw(WHY[data.why ?? ""]) : cantSay),
      (e) => live.current && setWhy(errorText(e, cantSay)));
  }, [open]);

  useEffect(() => {
    if (!open || busy) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open, busy, onClose]);

  const read = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (isPdf && file.size > MOST_PDF_BYTES) {
        setError(pw("The PDF is larger than 5 MB; save only the page you need."));
        return;
      }
      let sent: File;
      try {
        sent = isPdf ? file : new File([await smallerPhoto(file, LONGEST_SIDE)], "photo.jpg", { type: "image/jpeg" });
      } catch {
        if (live.current) setError(pw("The photo couldn't be read; choose a JPEG, PNG or WebP photo, or a PDF."));
        return;
      }
      const form = new FormData();
      form.append("photo", sent);
      const { data } = await axios.post<Reading>(URL_PHOTO, form, QUIET);
      if (!live.current) return;
      setReading(data);
      setPicture(data.onePhoto && !isPdf ? sent : null);
      setOpened([]);
    } catch (e) {
      if (live.current) setError(t(errorText(e, pw("The photo couldn't be read by AI"))));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  if (!open) return null;
  const n = (value: number) => formatNumber(value, 0);
  return (
    <div data-overlay className="fixed inset-0 z-[9990] flex items-center justify-center p-4 text-start" role="dialog" aria-modal="true" aria-labelledby="from-photo-title">
      <div data-overlay-dim className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div data-overlay-panel className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-[#191919]">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 dark:border-gray-800">
          <h2 id="from-photo-title" className="text-base font-semibold text-slate-900 dark:text-white">{pw("Add a product from a photo")}</h2>
          <CloseButton onClick={() => { if (!busy) onClose(); }} />
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <p className="text-sm text-slate-700 dark:text-gray-200">{pw("Take a photo of the product, its box or its label, or choose a page of a vendor's catalogue (a photo, or a PDF of up to 5 pages).")}</p>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={busy} aria-label={pw("Photo or catalogue page")}
            className="block w-full text-sm text-slate-600 dark:text-gray-300" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setError(null); }} />
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={MAIN_BUTTON} disabled={busy || !!why || !file} onClick={() => void read()}>
              <SparklesIcon className="h-4 w-4" aria-hidden="true" /> {pw(busy ? "Reading…" : "Read with AI")}
            </button>
            <p className="min-w-[14rem] flex-1 text-xs text-slate-500 dark:text-gray-400">
              {why ?? pw("One AI use. The photo or page goes to the AI; nothing is saved until you save the product.")}
              {reading?.monthlyLimit ? ` ${pw("AI uses this month: {used} of {limit}.", { used: n(reading.usedThisMonth), limit: n(reading.monthlyLimit) })}` : ""}
            </p>
          </div>
          {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}

          {reading && (
            <div className="border-t border-slate-200 pt-4 dark:border-gray-800" aria-live="polite">
              {reading.products.length === 0 ? (
                <p className="text-sm text-slate-700 dark:text-gray-200">{pw("No product could be made out. Try a sharper photo, closer to the label.")}</p>
              ) : (
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{pw("Products found: {n}", { n: n(reading.products.length) })}</p>
              )}
              <ul>
                {reading.products.map((p, i) => {
                  const check = toCheck(p);
                  const facts = [
                    [pw("Brand"), p.brand], [pw("Model"), p.modelNo], [pw("Barcode"), p.barcode], [pw("Weight"), p.weightKg ? `${p.weightKg} kg` : ""],
                    [pw("Printed price (not filled in)"), p.price],
                  ].filter(([, value]) => value);
                  return (
                    <li key={i} className="flex flex-wrap items-start gap-3 border-b border-slate-200 py-3 last:border-b-0 dark:border-gray-800">
                      <div className="min-w-[14rem] flex-1 space-y-0.5 text-sm text-slate-700 dark:text-gray-200">
                        <p className="font-medium text-slate-900 dark:text-white"><bdi>{p.name}</bdi>{asksArabic && p.nameArabic && <span className="block font-normal"><bdi lang="ar">{p.nameArabic}</bdi></span>}</p>
                        {facts.length > 0 && <p className="text-xs">{facts.map(([label, value], at) => <span key={label}>{at > 0 && " · "}{label}: <bdi>{value}</bdi></span>)}</p>}
                        {p.description && <p className="text-xs text-slate-500 dark:text-gray-400"><bdi>{p.description}</bdi></p>}
                        {check.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{pw("Check")}: {check.join(", ")}</p>}
                        {p.have && <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{pw(HAVE[p.have.by], { name: p.have.name, code: p.have.code })}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {opened.includes(i) && <span className="text-xs text-emerald-700 dark:text-emerald-300">{pw("Opened")}</span>}
                        <button type="button" className={BUTTON} disabled={busy} aria-label={pw("Open the form for {name}", { name: p.name })}
                          onClick={() => { setOpened((now) => [...now, i]); onUse(formValues(p, asksArabic), check, picture); }}>{pw("Open the form")}</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {reading.more && <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{pw("The page shows more products than these. For the others, take a photo of that part of the page.")}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}