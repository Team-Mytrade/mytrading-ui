import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { ClipboardDocumentIcon, SparklesIcon } from "@heroicons/react/24/outline";
import CloseButton from "../../components/common/CloseButton";
import { askConfirm } from "../../Services/dialogs";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import type { PurchaseRecord } from "../Purchase/resource/types";
import { bulletLines, bulletProblems, bytes, letters, Limits, titleProblems } from "./listingChecks";
import { lw } from "./listingWords";

const URL_TEXT = "/v1/api/common/products/listing-text";
const MOST_NOTES = 1500;
const LONGEST_SIDE = 1200;
const NAMES: Record<Limits["marketplace"], string> = { AMAZON: "Amazon", NOON: "noon", STORE: "Own online store" };
const WHY: Record<string, string> = {
  NOT_SET_UP: "AI isn't set up on this server yet.", OFF: "AI features are off for your company.", USED_UP: "This month's AI uses are all used.",
};
const QUIET = { quiet: true } as object;
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "text-xs font-semibold text-slate-600 dark:text-gray-300";
const BUTTON =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-gray-700 dark:bg-[#222222] dark:text-gray-200";
const MAIN_BUTTON = "inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50";

type Language = "english" | "arabic";
interface Written { title: string; bullets: string[]; description: string; search: string; check: string[] }
interface Listing { english: Written; arabic: Written | null; seen: string[]; missing: string[]; usedThisMonth: number; monthlyLimit: number | null }
interface Draft { title: string; bullets: string; description: string; search: string; check: string[] }

const draftOf = (w: Written): Draft => ({ title: w.title, bullets: (w.bullets ?? []).join("\n"), description: w.description ?? "", search: w.search ?? "", check: w.check ?? [] });
const clean = (value: unknown) => String(value ?? "").trim();

/** Smaller, as JPEG on white: quicker to send, and whatever the camera made of it becomes a kind the AI reads. */
const smaller = async (photo: Blob): Promise<Blob> => {
  const picture = await createImageBitmap(photo);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no canvas");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return new Promise((done, failed) => canvas.toBlob((b) => (b ? done(b) : failed(new Error("no picture"))), "image/jpeg", 0.85));
};

interface FieldProps { label: string; value: string; onChange: (value: string) => void; rows: number; arabic: boolean; count: string; over: boolean; problems?: string[] }
function Field({ label, value, onChange, rows, arabic, count, over, problems = [] }: FieldProps) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      ToasterService.error(lw("The text couldn't be copied; select it and copy it yourself."));
    }
  };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className={LABEL}>{label}</span>
        <button type="button" className={BUTTON} disabled={!value.trim()} onClick={copy} aria-label={`${lw("Copy")}: ${label}`}>
          <ClipboardDocumentIcon className="h-3.5 w-3.5" aria-hidden="true" /> {lw(copied ? "Copied" : "Copy")}
        </button>
      </div>
      <textarea rows={rows} dir={arabic ? "rtl" : "ltr"} lang={arabic ? "ar" : "en"} aria-label={label} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)} />
      <p className={`text-xs ${over ? "font-semibold text-rose-600 dark:text-rose-400" : "text-slate-500 dark:text-gray-400"}`}>{count}</p>
      {problems.map((p) => <p key={p} className="text-xs text-rose-600 dark:text-rose-400">{p}</p>)}
    </div>
  );
}

/**
 * Listing text (ecom.listing-writer): a product's title, bullet points and description for a marketplace, in English and
 * Arabic, written by AI from its record, the person's notes and a photo. The person corrects it and copies it to the
 * marketplace; nothing is saved. product: the row, whose record is read in full by load.
 */
export default function ListingText({ product, load, asksArabic, onClose }: { product: PurchaseRecord; load: (row: PurchaseRecord) => Promise<PurchaseRecord>; asksArabic: boolean; onClose: () => void }) {
  const [limits, setLimits] = useState<Limits[]>([]);
  const [why, setWhy] = useState<string | null>(null);
  const [where, setWhere] = useState<Limits["marketplace"]>("AMAZON");
  const [record, setRecord] = useState<PurchaseRecord | null>(null);
  const [notes, setNotes] = useState("");
  const [arabic, setArabic] = useState(asksArabic);
  const hasPhoto = Boolean(product.imageName);
  const [ownPhoto, setOwnPhoto] = useState(hasPhoto);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  /** The limits it was written for, whatever is chosen since. */
  const [writtenFor, setWrittenFor] = useState<Limits | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<Language, Draft>>>({});
  const [shown, setShown] = useState<Language>("english");
  const [changed, setChanged] = useState(false);
  const live = useRef(true);
  const name = clean(product.productName);

  useEffect(() => {
    live.current = true;
    axios.get<{ ai: { ready: boolean; why: string | null }; limits: Limits[] }>(URL_TEXT, QUIET).then(({ data }) => {
      if (!live.current) return;
      setLimits(data.limits);
      setWhy(data.ai.ready ? null : lw(WHY[data.ai.why ?? ""] ?? "AI can't be used right now; try again shortly."));
    }, (e) => live.current && setWhy(errorText(e, lw("AI can't be used right now; try again shortly."))));
    load(product).then((full) => live.current && setRecord(full), () => live.current && setRecord(product));
    return () => { live.current = false; };
    // Opened anew for each product
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = async () => {
    if (busy) return;
    if (listing && !(await askConfirm(lw("Close and lose this text? It isn't saved here."), t("Close")))) return;
    onClose();
  };
  const closeNow = useRef(close);
  closeNow.current = close;
  useEffect(() => {
    // While the question whether to close is open, Escape is its own (AppDialogs)
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") void closeNow.current();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);

  const picture = async (): Promise<Blob | null> => {
    if (photo) return smaller(photo);
    if (!hasPhoto || !ownPhoto) return null;
    const { data } = await axios.get<Blob>(`/v1/api/common/products/${product.id}/downloadImage`, { responseType: "blob", ...QUIET });
    return smaller(data);
  };

  const write = async () => {
    const chosen = limits.find((l) => l.marketplace === where);
    if (!record || !chosen) return;
    if (changed && !(await askConfirm(lw("Write again and replace your changes?"), lw("Write again")))) return;
    setBusy(true);
    setError(null);
    let sent: Blob | null;
    try {
      sent = await picture();
    } catch {
      setError(lw("The photo couldn't be read; choose a JPEG, PNG or WebP photo."));
      setBusy(false);
      return;
    }
    try {
      const form = new FormData();
      form.append("ask", new Blob([JSON.stringify({
        marketplace: where, name, nameArabic: clean(record.nameArabic), brand: clean(record.brand), modelNo: clean(record.modelNo),
        category: clean(record.productCategory?.categoryName ?? record.categoryName), description: clean(record.description), unit: clean(record.uom),
        weight: Number(record.weightKg) > 0 ? `${Number(record.weightKg)} kg` : "", notes: notes.trim(), arabic,
      })], { type: "application/json" }));
      if (sent) form.append("photo", sent, "photo.jpg");
      const { data } = await axios.post<Listing>(URL_TEXT, form, QUIET);
      if (!live.current) return;
      setListing(data);
      setWrittenFor(chosen);
      setDrafts({ english: draftOf(data.english), ...(data.arabic ? { arabic: draftOf(data.arabic) } : {}) });
      setShown((now) => (data.arabic ? now : "english"));
      setChanged(false);
    } catch (e) {
      if (live.current) setError(t(errorText(e, lw("The text couldn't be written"))));
    } finally {
      if (live.current) setBusy(false);
    }
  };

  const draft = drafts[shown];
  const change = (part: Partial<Draft>) => {
    setDrafts((now) => ({ ...now, [shown]: { ...(now[shown] as Draft), ...part } }));
    setChanged(true);
  };
  const n = (value: number) => formatNumber(value, 0);
  const isArabic = shown === "arabic";
  return (
    <div data-overlay className="fixed inset-0 z-[9990] flex items-center justify-center p-4 text-start" role="dialog" aria-modal="true" aria-labelledby="listing-title" onClick={(e) => e.stopPropagation()}>
      <div data-overlay-dim className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div data-overlay-panel className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-[#191919]">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3 dark:border-gray-800">
          <h2 id="listing-title" className="text-base font-semibold text-slate-900 dark:text-white">{lw("Listing text for {name}", { name })}</h2>
          <CloseButton onClick={() => void close()} />
        </div>
        <div className="space-y-4 overflow-y-auto p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className={`mb-1 block ${LABEL}`}>{lw("Sold on")}</span>
              <select className={INPUT} value={where} disabled={busy} onChange={(e) => setWhere(e.target.value as Limits["marketplace"])}>
                {(Object.keys(NAMES) as Limits["marketplace"][]).map((m) => <option key={m} value={m}>{lw(NAMES[m])}</option>)}
              </select>
            </label>
            <div className="space-y-2 self-end text-sm text-slate-700 dark:text-gray-200">
              <label className="flex items-center gap-2"><input type="checkbox" checked={arabic} disabled={busy} onChange={(e) => setArabic(e.target.checked)} /> {lw("Also in Arabic")}</label>
              {hasPhoto ? (
                <label className="flex items-center gap-2"><input type="checkbox" checked={ownPhoto} disabled={busy} onChange={(e) => setOwnPhoto(e.target.checked)} /> {lw("Send the product's photo")}</label>
              ) : (
                <label className="flex flex-wrap items-center gap-2">{lw("Send a photo")}
                  <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="max-w-full text-xs" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
                </label>
              )}
            </div>
          </div>
          <label className="block"><span className={`mb-1 block ${LABEL}`}>{lw("What the record doesn't say (optional)")}</span>
            <textarea dir="auto" rows={2} maxLength={MOST_NOTES} className={INPUT} value={notes} disabled={busy} onChange={(e) => setNotes(e.target.value)}
              placeholder={lw("For example: stainless steel, black, 2200 W, box holds kettle and base")} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className={MAIN_BUTTON} disabled={busy || !!why || !record || limits.length === 0} onClick={write}>
              <SparklesIcon className="h-4 w-4" aria-hidden="true" /> {lw(busy ? "Writing…" : listing ? "Write again" : "Write with AI")}
            </button>
            <p className="min-w-[14rem] flex-1 text-xs text-slate-500 dark:text-gray-400">
              {why ?? lw("One AI use. The product's names, brand, model, category, description, unit and weight, your notes and the photo go to the AI; never costs or prices.")}
              {listing?.monthlyLimit ? ` ${lw("AI uses this month: {used} of {limit}.", { used: n(listing.usedThisMonth), limit: n(listing.monthlyLimit) })}` : ""}
            </p>
          </div>
          {error && <p className="text-sm text-rose-700 dark:text-rose-300" role="alert">{error}</p>}

          {listing && draft && writtenFor && (
            <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-gray-800" aria-live="polite">
              <p className="text-xs text-slate-500 dark:text-gray-400">{lw("Written by AI: check every fact, then copy it into the marketplace's own page. It isn't saved here or sent anywhere.")}</p>
              {listing.seen.length > 0 && (
                <div className="text-sm text-amber-700 dark:text-amber-300"><span className="font-semibold">{lw("Only seen in the photo, so check it")}:</span> <bdi>{listing.seen.join(" · ")}</bdi></div>
              )}
              {listing.missing.length > 0 && (
                <div className="text-sm text-slate-700 dark:text-gray-200"><span className="font-semibold">{lw("Buyers will also ask for")}:</span> <bdi>{listing.missing.join(" · ")}</bdi>
                  <span className="block text-xs text-slate-500 dark:text-gray-400">{lw("Add what you know to the notes and write again (another AI use).")}</span></div>
              )}
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">{lw(NAMES[writtenFor.marketplace])}</span>
                {listing.arabic && (["english", "arabic"] as Language[]).map((l) => (
                  <button key={l} type="button" aria-pressed={shown === l} onClick={() => setShown(l)}
                    className={`${BUTTON} ${shown === l ? "!border-cyan-500 !bg-cyan-50 !text-cyan-800 dark:!bg-cyan-950 dark:!text-cyan-200" : ""}`}>{lw(l === "english" ? "English" : "Arabic")}</button>
                ))}
              </div>
              {draft.check.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-300">{lw("Check these numbers: they aren't in the record or your notes.")} <bdi dir="ltr">{draft.check.join(" · ")}</bdi></p>}
              <Field label={lw("Title")} rows={2} arabic={isArabic} value={draft.title} onChange={(title) => change({ title: title.replace(/\n/g, " ") })}
                count={lw("{n} of {most} letters", { n: n(letters(draft.title.trim())), most: n(writtenFor.title) })} over={letters(draft.title.trim()) > writtenFor.title}
                problems={titleProblems(draft.title, writtenFor, clean(record?.brand))} />
              <Field label={lw("Bullet points, one a line")} rows={6} arabic={isArabic} value={draft.bullets} onChange={(bullets) => change({ bullets })}
                count={lw("{n} of {most} lines", { n: n(bulletLines(draft.bullets).length), most: n(writtenFor.bullets) })} over={bulletLines(draft.bullets).length > writtenFor.bullets}
                problems={bulletProblems(draft.bullets, writtenFor)} />
              <Field label={lw("Description")} rows={6} arabic={isArabic} value={draft.description} onChange={(description) => change({ description })}
                count={lw("{n} of {most} letters", { n: n(letters(draft.description.trim())), most: n(writtenFor.description) })} over={letters(draft.description.trim()) > writtenFor.description} />
              {writtenFor.searchBytes > 0 && (
                <Field label={lw("Search words (buyers don't see them)")} rows={2} arabic={isArabic} value={draft.search} onChange={(search) => change({ search: search.replace(/\n/g, " ") })}
                  count={lw("{n} of {most} bytes", { n: n(bytes(draft.search.trim())), most: n(writtenFor.searchBytes) })} over={bytes(draft.search.trim()) > writtenFor.searchBytes} />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}