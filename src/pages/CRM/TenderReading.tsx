// project.tender-reading: the client's tender document (PDF, photo or pasted text) read with AI into the tender form and
// its checklist. Reading saves nothing: the person ticks what to take, it fills in the form above the Save button, and
// saving goes through the same rules as a tender typed by hand (crm-service TenderDocumentReader).
import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ExclamationTriangleIcon, InformationCircleIcon, SparklesIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, formatDateTime } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { apiError, fieldErrorOf } from "./crmShared";

const AR: Record<string, string> = {
  "Fill in from the tender document": "التعبئة من مستند المناقصة",
  "Upload the tender document (PDF or photo) or paste its text. Claude (Anthropic's AI) reads the dates, the bid bond and what the client requires. Nothing is saved until you tick what to take and save the tender.":
    "ارفع مستند المناقصة (PDF أو صورة) أو الصق نصه. يقرأ Claude (الذكاء الاصطناعي من Anthropic) التواريخ وضمان العطاء ومتطلبات العميل. لا يُحفظ شيء حتى تختار ما تأخذه وتحفظ المناقصة.",
  "The document is sent to Anthropic to be read and isn't kept in MyTrade.": "يُرسل المستند إلى Anthropic لقراءته ولا يُحفظ في MyTrade.",
  "Tender document": "مستند المناقصة",
  "Or paste its text here": "أو الصق نصه هنا",
  "Read it": "اقرأه",
  "Reading…": "جارٍ القراءة…",
  "{used} of {limit} AI uses this month.": "{used} من {limit} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "{used} AI uses this month.": "{used} استخدامات للذكاء الاصطناعي هذا الشهر.",
  "The tender document couldn't be read": "تعذّرت قراءة مستند المناقصة",
  "Please try again.": "يرجى المحاولة مرة أخرى.",
  "Read from {source}. Check each value against the document.": "قُرئ من {source}. تحقق من كل قيمة في المستند.",
  "For the form": "للنموذج",
  "Nothing new for the form was found.": "لم يُعثر على جديد للنموذج.",
  "page {n}": "صفحة {n}",
  "Now: {value}": "الآن: {value}",
  "Customer: {name}": "عميل: {name}",
  "Lead: {name}": "عميل محتمل: {name}",
  "Not in the CRM yet: {name}": "ليس في إدارة العملاء بعد: {name}",
  "Couldn't be read with confidence: {fields}": "تعذّرت قراءته بثقة: {fields}",
  "Requirements for the checklist": "متطلبات لقائمة التحقق",
  "MyTrade doesn't decide whether you meet these. Each one you take becomes a checklist item to tick once you have checked it.":
    "لا يقرر MyTrade ما إذا كنت تستوفي هذه المتطلبات. كل ما تأخذه يصبح بندًا في قائمة التحقق تعلّمه بعد التأكد منه.",
  "No requirements were found.": "لم يُعثر على متطلبات.",
  "Who may bid": "من يحق له التقديم",
  "To hand in": "للتسليم",
  "Technical": "فني",
  "Commercial": "تجاري",
  "optional": "اختياري",
  "already on the checklist": "موجود في قائمة التحقق",
  "Only {n} more items fit on the checklist.": "تتسع قائمة التحقق لـ {n} بنود أخرى فقط.",
  "Adding to the checklist needs the right to change tenders, while the tender is being prepared.": "تتطلب الإضافة إلى قائمة التحقق صلاحية تعديل المناقصات، أثناء إعداد المناقصة.",
  "Read another": "قراءة مستند آخر",
  "Fill in the form": "تعبئة النموذج",
  "Filled in. Check the form and save the tender.": "تمت التعبئة. راجع النموذج واحفظ المناقصة.",
  "{n} requirements will be added to the checklist when you save.": "سيُضاف {n} من المتطلبات إلى قائمة التحقق عند الحفظ.",
  "Don't add them": "عدم إضافتها",
  "The tender is saved, but its requirements couldn't be added to the checklist": "حُفظت المناقصة، لكن تعذّرت إضافة متطلباتها إلى قائمة التحقق",
  "Upload a PDF or a photo (JPG, PNG, WebP or GIF); save a Word file as PDF first": "ارفع ملف PDF أو صورة (JPG أو PNG أو WebP أو GIF)؛ احفظ ملف Word بصيغة PDF أولًا",
  "The file is over 10 MB; upload only the pages with the instructions and conditions": "حجم الملف أكبر من 10 ميغابايت؛ ارفع صفحات التعليمات والشروط فقط",
  "The pasted text is too long; paste only the instructions and conditions": "النص الملصق طويل جدًا؛ الصق التعليمات والشروط فقط",
  "This month's AI uses are used up.": "استُنفدت استخدامات الذكاء الاصطناعي لهذا الشهر.",
  "Your plan doesn't include AI features.": "لا تشمل باقتك ميزات الذكاء الاصطناعي.",
};
export const readingText = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  const filled = own ?? t(text);
  return vars ? filled.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : filled;
};
const qt = readingText;

const API = "/v1/api/crm/tenders/document-reading";
const QUIET = { quiet: true } as object;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.gif,application/pdf,image/jpeg,image/png,image/webp,image/gif";
const MAX_BYTES = 10 * 1024 * 1024;
/** The most items a checklist takes, and those a new tender starts with (crm-service TenderService). */
const MAX_CHECKS = 40;
const STANDARD_CHECKS = ["Tender documents bought", "Site visit attended", "Questions sent to the client", "BOQ priced", "Bid bond arranged", "Technical offer ready",
  "Commercial offer ready", "Signed and stamped"];

interface Status { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Proposal {
  title: string | null; reference: string | null; clientName: string | null; issuedBy: string | null; currencyCode: string | null; issuedOn: string | null;
  siteVisitAt: string | null; questionsBy: string | null; submissionAt: string | null; validityDays: number | null; estimatedValue: number | null;
  bondAmount: number | null; note: string | null;
}
interface Requirement { name: string; kind: string; mandatory: boolean; page: number | null }
interface Check { code: string; level: "WARN" | "INFO"; field: string | null; message: string; params: Record<string, string> }
interface Reading {
  source: string; proposal: Proposal; requirements: Requirement[]; pages: Record<string, number>; checks: Check[]; unreadable: string[]; usedThisMonth: number;
}
/** The tender form's fields a reading can fill in. */
export interface TenderFields {
  clientKind: "customer" | "lead" | "typed"; customerId: string; leadId: string; clientName: string; title: string; reference: string; issuedBy: string;
  currencyCode: string; issuedOn: string; siteVisitAt: string; questionsBy: string; submissionAt: string; validityDays: string; estimatedValue: string;
  bondAmount: string; note: string;
}
interface Party { id: number; name: string }

const LABELS: Record<string, string> = {
  title: "Tender title", reference: "Client's tender number", clientName: "Client", issuedBy: "Issued by", issuedOn: "Issued on", submissionAt: "Submission deadline",
  questionsBy: "Questions by", siteVisitAt: "Site visit", validityDays: "Bid valid for (days)", estimatedValue: "Estimated value", bondAmount: "Bid bond",
  currencyCode: "Currency", note: "Note",
};
const KINDS: Record<string, string> = { ELIGIBILITY: "Who may bid", DOCUMENT: "To hand in", TECHNICAL: "Technical", COMMERCIAL: "Commercial" };
const MOMENTS = ["submissionAt", "questionsBy", "siteVisitAt"];

function arabic(c: Check): string | null {
  const p = c.params ?? {};
  switch (c.code) {
    case "NOT_A_TENDER": return "لا يبدو هذا مناقصة أو طلب عروض. تحقق قبل استخدامه.";
    case "ALREADY_REGISTERED": return `المناقصة ${p.tender} مسجلة برقم العميل ${p.reference}.`;
    case "NO_DEADLINE": return "لم يُعثر على موعد نهائي للتقديم؛ أدخله من المستند.";
    case "DEADLINE_PASSED": return "الموعد النهائي في المستند قد مضى. تحقق مما إذا كان العميل قد مدّده.";
    case "DEADLINE_SOON": return `الموعد النهائي قريب: الأيام المتبقية ${p.days}.`;
    case "QUESTIONS_AFTER_DEADLINE": return "آخر يوم للأسئلة بعد الموعد النهائي للتقديم، لذلك لم يُعبأ. تحقق من التاريخين.";
    case "QUESTIONS_PASSED": return "آخر يوم للأسئلة قد مضى.";
    case "SITE_VISIT_PASSED": return "موعد زيارة الموقع قد مضى. اسأل العميل إن كان حضورها شرطًا.";
    case "ISSUED_AFTER_DEADLINE": return "تاريخ الطرح بعد الموعد النهائي للتقديم، لذلك لم يُعبأ. تحقق من التاريخين.";
    case "VALIDITY": return `مدة صلاحية العرض المقروءة ${p.days} يومًا، لذلك لم تُعبأ. تحقق من المستند.`;
    case "BOND_CURRENCY": return `ضمان العطاء ${p.amount} ${p.bondCurrency} والمناقصة بعملة ${p.currency}، لذلك لم يُعبأ.`;
    case "BOND_PERCENT": return `ضمان العطاء ${p.percent}% من قيمة العرض. أدخل مبلغه بعد تسعير العرض.`;
    case "NO_TIME": return `يذكر المستند هذا التاريخ بلا وقت يمكن قراءته؛ عُبئت الساعة ${p.time}. تحقق منها.`;
    default: return null;
  }
}

/** Names compared without punctuation, case or the company's legal form. */
export const nameKey = (v: string) => v.toLowerCase().replace(/\b(l\.?l\.?c|ltd|limited|pvt|w\.?l\.?l|fzco|fze|est|co|company)\b\.?/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/** The document's client among our customers, then leads; else its name as typed. */
export function clientOf(name: string, customers: Party[], leads: Party[]): Pick<TenderFields, "clientKind" | "customerId" | "leadId" | "clientName"> {
  const key = nameKey(name);
  const only = (found: Party[]) => (key && found.length === 1 ? found[0] : undefined);
  const customer = only(customers.filter((c) => nameKey(c.name) === key));
  if (customer) return { clientKind: "customer", customerId: String(customer.id), leadId: "", clientName: "" };
  // A lead is listed as "Company (Person)"
  const lead = only(leads.filter((l) => nameKey(l.name.replace(/\s*\([^()]*\)$/, "")) === key));
  if (lead) return { clientKind: "lead", customerId: "", leadId: String(lead.id), clientName: "" };
  return { clientKind: "typed", customerId: "", leadId: "", clientName: name };
}

interface Row { key: string; patch: Partial<TenderFields>; text: string; now: string; ticked: boolean }

export default function TenderReading({ form, untouched, tenderId, lockClient, customers, leads, checklist, canChecklist, onTake, onReview }: {
  form: TenderFields; untouched: TenderFields | null; tenderId?: number; lockClient: boolean; customers: Party[]; leads: Party[]; checklist: string[];
  canChecklist: boolean; onTake: (patch: Partial<TenderFields>, requirements: string[]) => void;
  /** Told while a reading waits to be taken or left, so the form isn't saved without it by mistake. */
  onReview: (waiting: boolean) => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [wanted, setWanted] = useState<Record<number, boolean>>({});

  useEffect(() => {
    let here = true;
    axios.get<Status>(`${API}/status`, QUIET).then((r) => { if (here) setStatus(r.data); }).catch(() => undefined);
    return () => { here = false; };
  }, []);

  const waiting = !!reading;
  useEffect(() => { onReview(waiting); }, [waiting, onReview]);

  const listed = useMemo(() => (tenderId ? checklist : [...STANDARD_CHECKS, ...checklist]), [checklist, tenderId]);
  const have = useMemo(() => new Set(listed.map(nameKey)), [listed]);
  const room = MAX_CHECKS - listed.length;

  const clientText = (f: Pick<TenderFields, "clientKind" | "customerId" | "leadId" | "clientName">) => {
    if (f.clientKind === "customer") return f.customerId ? qt("Customer: {name}", { name: customers.find((c) => String(c.id) === f.customerId)?.name ?? `#${f.customerId}` }) : "";
    if (f.clientKind === "lead") return f.leadId ? qt("Lead: {name}", { name: leads.find((c) => String(c.id) === f.leadId)?.name ?? `#${f.leadId}` }) : "";
    return f.clientName.trim() ? qt("Not in the CRM yet: {name}", { name: f.clientName }) : "";
  };
  const show = (key: string, value: string) => (!value ? "" : MOMENTS.includes(key) ? formatDateTime(value) : key === "issuedOn" ? formatDate(value)
    : key === "estimatedValue" || key === "bondAmount" ? Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 }) : value);

  /** What the reading would change in the form as it is now; ticked where the person has entered nothing yet. */
  const rows = useMemo<Row[]>(() => {
    if (!reading) return [];
    const p = reading.proposal;
    const list: Row[] = [];
    for (const key of Object.keys(LABELS)) {
      const read = p[key as keyof Proposal];
      if (read == null || read === "") continue;
      if (key === "clientName") {
        if (lockClient) continue;
        const patch = clientOf(String(read), customers, leads);
        const now = clientText(form);
        if (now !== clientText(patch)) list.push({ key, patch, text: clientText(patch), now, ticked: !now });
        continue;
      }
      if (key === "note") {
        if (form.note.includes(String(read))) continue;
        const note = form.note.trim() ? `${form.note.trim()}\n${read}` : String(read);
        list.push({ key, patch: { note: note.slice(0, 1000) }, text: String(read), now: "", ticked: true });
        continue;
      }
      const field = key as keyof TenderFields;
      const value = MOMENTS.includes(key) ? String(read).slice(0, 16) : String(read);
      const now = form[field];
      const numeric = typeof read === "number";
      if (now === value || (numeric && now !== "" && Number(now) === read)) continue;
      const own = now !== "" && now !== untouched?.[field];
      list.push({ key, patch: { [field]: value }, text: show(key, value), now: show(key, now), ticked: !own });
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reading, form, untouched, lockClient, customers, leads]);

  if (!status?.configured || !status.enabled) return null;

  const reset = () => { setReading(null); setFile(null); setText(""); setChosen({}); setWanted({}); };
  const read = async () => {
    if (file && file.size > MAX_BYTES) {
      ToasterService.error(qt("The tender document couldn't be read"), qt("The file is over 10 MB; upload only the pages with the instructions and conditions"));
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (text.trim()) body.append("text", text.trim());
      if (tenderId) body.append("tenderId", String(tenderId));
      const { data } = await axios.post<Reading>(`${API}/read`, body, { ...QUIET, headers: { "Content-Type": "multipart/form-data" } });
      setReading(data);
      setChosen({});
      let left = canChecklist ? room : 0;
      setWanted(Object.fromEntries(data.requirements.map((r, i) => [i, r.mandatory && !have.has(nameKey(r.name)) && left-- > 0])));
      setStatus((s) => (s ? { ...s, usedThisMonth: data.usedThisMonth } : s));
    } catch (err) {
      const message = apiError(err, "Please try again.");
      ToasterService.error(qt("The tender document couldn't be read"), qt(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };

  const ticked = (r: Row) => chosen[r.key] ?? r.ticked;
  const taken = (reading?.requirements ?? []).filter((r, i) => wanted[i] && !have.has(nameKey(r.name))).map((r) => r.name);
  const count = rows.filter(ticked).length + taken.length;
  const take = () => {
    onTake(Object.assign({}, ...rows.filter(ticked).map((r) => r.patch)), taken);
    reset();
    setOpen(false);
    ToasterService.success(qt("Filled in. Check the form and save the tender."));
  };

  const note = (c: Check) => {
    const Icon = c.level === "WARN" ? ExclamationTriangleIcon : InformationCircleIcon;
    return (
      <p key={c.code + (c.field ?? "")} className={`flex items-start gap-1.5 text-xs ${c.level === "WARN" ? "text-amber-700 dark:text-amber-400" : "text-slate-500"}`} data-reading-check={c.code}>
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>{c.field && LABELS[c.field] ? `${t(LABELS[c.field])}: ` : ""}{(language() === "ar" ? arabic(c) : null) ?? c.message}</span>
      </p>
    );
  };
  const page = (n?: number | null) => n && <span className="whitespace-nowrap text-xs text-slate-500">{qt("page {n}", { n })}</span>;
  const button = "h-9 rounded-lg px-4 text-sm disabled:cursor-not-allowed disabled:opacity-50";

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} data-tender-reading-open
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-4 text-sm font-medium text-cyan-800 hover:bg-cyan-100 dark:border-cyan-900 dark:bg-cyan-950/40 dark:text-cyan-200">
        <SparklesIcon className="h-4 w-4" />{qt("Fill in from the tender document")}
      </button>
    );
  }
  return (
    <section className="space-y-3 rounded-xl border border-cyan-200 p-3 dark:border-cyan-900" data-tender-reading>
      <h4 className="flex items-center gap-2 text-sm font-semibold text-gray-900 dark:text-white"><SparklesIcon className="h-4 w-4 text-cyan-600" />{qt("Fill in from the tender document")}</h4>
      {!reading ? (<>
        <p className="text-xs text-slate-600 dark:text-gray-300">
          {qt("Upload the tender document (PDF or photo) or paste its text. Claude (Anthropic's AI) reads the dates, the bid bond and what the client requires. Nothing is saved until you tick what to take and save the tender.")}
        </p>
        {status.message ? <p className="text-sm text-amber-700">{qt(status.message)}</p> : (<>
          <input type="file" accept={ACCEPT} disabled={busy} aria-label={qt("Tender document")} data-tender-reading-file
            className="block w-full text-sm text-gray-700 file:me-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm dark:text-gray-200" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <textarea rows={3} maxLength={60000} disabled={busy} value={text} placeholder={qt("Or paste its text here")} aria-label={qt("Or paste its text here")} data-tender-reading-text
            onChange={(e) => setText(e.target.value)} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white" />
          <p className="text-xs text-slate-500">
            {qt("The document is sent to Anthropic to be read and isn't kept in MyTrade.")}{" "}
            {status.monthlyLimit != null ? qt("{used} of {limit} AI uses this month.", { used: status.usedThisMonth, limit: status.monthlyLimit }) : qt("{used} AI uses this month.", { used: status.usedThisMonth })}
          </p>
        </>)}
        <div className="flex justify-end gap-2">
          <button type="button" className={`${button} border border-gray-200 dark:border-gray-700`} disabled={busy} onClick={() => { reset(); setOpen(false); }}>{t("Cancel")}</button>
          {!status.message && <button type="button" className={`${button} bg-cyan-600 font-semibold text-white hover:bg-cyan-700`} disabled={busy || (!file && !text.trim())} onClick={read} data-tender-reading-read>{qt(busy ? "Reading…" : "Read it")}</button>}
        </div>
      </>) : (<>
        <p className="text-xs text-slate-600 dark:text-gray-300">{qt("Read from {source}. Check each value against the document.", { source: reading.source })}</p>
        <div className="space-y-1">{reading.checks.map(note)}</div>
        {reading.unreadable.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">{qt("Couldn't be read with confidence: {fields}", { fields: reading.unreadable.map((f) => t(LABELS[f] ?? f)).join(language() === "ar" ? "، " : ", ") })}</p>}
        <div>
          <h5 className="mb-1 text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("For the form")}</h5>
          {rows.length === 0 && <p className="text-sm text-slate-500">{qt("Nothing new for the form was found.")}</p>}
          {rows.map((r) => (
            <label key={r.key} className="flex items-start gap-2 border-t border-gray-100 py-1.5 text-sm dark:border-gray-800" data-reading-field={r.key}>
              <input type="checkbox" className="mt-1" checked={ticked(r)} onChange={(e) => setChosen({ ...chosen, [r.key]: e.target.checked })} />
              <span className="w-36 shrink-0 text-slate-500">{t(LABELS[r.key])}</span>
              <span className="min-w-0 flex-1 text-gray-800 dark:text-gray-100"><bdi className="whitespace-pre-wrap">{r.text}</bdi>
                {r.now && <span className="block text-xs text-slate-500">{qt("Now: {value}", { value: r.now })}</span>}</span>
              {page(reading.pages[r.key])}
            </label>
          ))}
        </div>
        <div>
          <h5 className="text-xs font-semibold text-slate-600 dark:text-gray-300">{qt("Requirements for the checklist")}</h5>
          {reading.requirements.length === 0 ? <p className="text-sm text-slate-500">{qt("No requirements were found.")}</p> : (
            <p className="mb-1 text-xs text-slate-500">{qt(canChecklist ? "MyTrade doesn't decide whether you meet these. Each one you take becomes a checklist item to tick once you have checked it."
              : "Adding to the checklist needs the right to change tenders, while the tender is being prepared.")}</p>
          )}
          {reading.requirements.map((r, i) => {
            const there = have.has(nameKey(r.name));
            return (
              <label key={i} className="flex items-start gap-2 border-t border-gray-100 py-1.5 text-sm dark:border-gray-800" data-reading-requirement>
                <input type="checkbox" className="mt-1" checked={!there && !!wanted[i]} disabled={!canChecklist || there || (!wanted[i] && taken.length >= room)} onChange={(e) => setWanted({ ...wanted, [i]: e.target.checked })} />
                <span className="w-36 shrink-0 text-slate-500">{qt(KINDS[r.kind] ?? "To hand in")}</span>
                <span className="min-w-0 flex-1 text-gray-800 dark:text-gray-100"><bdi>{r.name}</bdi>
                  {(there || !r.mandatory) && <span className="ms-1 text-xs text-slate-500">({qt(there ? "already on the checklist" : "optional")})</span>}</span>
                {page(r.page)}
              </label>
            );
          })}
          {canChecklist && taken.length >= room && <p className="text-xs text-amber-700">{qt("Only {n} more items fit on the checklist.", { n: Math.max(0, room) })}</p>}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={`${button} border border-gray-200 dark:border-gray-700`} onClick={reset}>{qt("Read another")}</button>
          <button type="button" className={`${button} border border-gray-200 dark:border-gray-700`} onClick={() => { reset(); setOpen(false); }}>{t("Cancel")}</button>
          <button type="button" className={`${button} bg-cyan-600 font-semibold text-white hover:bg-cyan-700`} disabled={count === 0} onClick={take} data-tender-reading-take>{qt("Fill in the form")}</button>
        </div>
      </>)}
    </section>
  );
}
