// My Expenses (FIN-6): an employee photographs the receipts of what they paid for the company, fills in the claim (or has
// the receipts read with AI), sends it to finance and follows it until it is paid back. Made for the phone first.
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import axios from "axios";
import { ArrowLeftIcon, CameraIcon, PaperClipIcon, PlusIcon, SparklesIcon, TrashIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ConfirmDialog from "../../components/common/ConfirmDialog";
import { AddButton } from "../../components/common/AddButton";
import { Notice, PHONE_CARD, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY } from "../../components/phone/PhoneUi";
import { ToasterService } from "../../Services/ToasterService";
import { currencyChoices, formatDate, formatMoney, formatMonth, todayIso } from "../../company/format";
import { smallerPhoto } from "../product-catalogue/smallerPhoto";
import { labelOf } from "./invoiceShared";
import { ClaimChip, ReceiptSheet } from "./ExpenseClaimParts";
import { Claim, ClaimDetail, ClaimFile, MY_CLAIMS_API, MyClaims, QUIET, READ_NOTES, ReadLine, problem, say } from "./claimsShared";
import { PolicyCard } from "./ExpensePolicyParts";
import { ExpensePolicy, MY_POLICY_API, PolicyNote, policyNoteText, sayPolicy } from "./policyShared";
import LoadProblem from "../../components/common/LoadProblem";

interface Row {
  key: number;
  date: string;
  category: string;
  description: string;
  currency: string;
  amount: string;
  charged: string;
  fileId: number | null;
  notes: string[];
}

let nextKey = 1;
const blank = (currency: string, fileId: number | null = null): Row =>
  ({ key: nextKey++, date: "", category: "", description: "", currency, amount: "", charged: "", fileId, notes: [] });
const untouched = (r: Row) => !r.date && !r.category && !r.description.trim() && !r.amount;

const rowsOf = (detail: ClaimDetail, base: string): Row[] => [...detail.lines.map((l) => ({
  key: nextKey++, date: l.date ?? "", category: l.category ?? "", description: l.description ?? "", currency: l.currency ?? base,
  amount: l.amount != null ? String(l.amount) : "", charged: l.currency && l.currency !== base && l.rate == null && l.companyAmount != null ? String(l.companyAmount) : "",
  fileId: l.fileId ?? null, notes: [],
})),
// Receipts added but not written up yet
...detail.files.filter((f) => !detail.lines.some((l) => l.fileId === f.id)).map((f) => blank(base, f.id))];

function Editor({ start, mine, onDone }: { start: ClaimDetail | null; mine: MyClaims; onDone: () => void }) {
  const base = mine.currency;
  const [id, setId] = useState<number | null>(start?.claim.id ?? null);
  const [purpose, setPurpose] = useState(start?.claim.purpose ?? say("Expenses, {month}", { month: formatMonth(todayIso()) }));
  const [rows, setRows] = useState<Row[]>(() => (start ? rowsOf(start, base) : []));
  const [files, setFiles] = useState<ClaimFile[]>(start?.files ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ClaimFile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  // What doesn't fit the expense policy, per expense, until that expense is changed; sent as it is on a second press
  const [over, setOver] = useState<Record<number, PolicyNote[]>>(() => Object.fromEntries((start?.lines ?? []).map((l, i) => [rows[i].key, l.policy ?? []])));
  const [told, setTold] = useState<string | null>(null);
  const asOpened = useRef(JSON.stringify([purpose, rows]));
  const leaving = useRef(false);

  const change = (key: number, part: Partial<Row>) => {
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...part } : r)));
    setOver((all) => ({ ...all, [key]: [] }));
  };
  const body = (current: Row[]) => ({
    purpose,
    lines: current.map((r) => ({
      date: r.date || null, category: r.category || null, description: r.description.trim() || null, currency: r.currency,
      amount: r.amount ? Number(r.amount) : null, companyAmount: r.currency !== base && r.charged ? Number(r.charged) : null, fileId: r.fileId,
    })),
  });

  /** Saved, or saved for the first time: receipts need a claim to hang on. */
  const store = async (current: Row[]): Promise<ClaimDetail> => {
    const { data } = id == null ? await axios.post<ClaimDetail>(MY_CLAIMS_API, body(current), QUIET)
      : await axios.put<ClaimDetail>(`${MY_CLAIMS_API}/${id}`, body(current), QUIET);
    setId(data.claim.id);
    return data;
  };

  const working = async (what: string, fallback: string, work: () => Promise<void>) => {
    setBusy(what);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(problem(e, fallback));
    } finally {
      setBusy(null);
    }
  };

  const addFiles = (chosen: File[]) => working("files", "The receipt was not added", async () => {
    const claimId = id ?? (await store(rows)).claim.id;
    for (const file of chosen) {
      const photo = file.type.startsWith("image/") ? await smallerPhoto(file, 1800).catch(() => null) : null;
      const form = new FormData();
      form.append("file", photo ?? file, photo ? `${file.name.replace(/\.[^.]+$/, "")}.jpg` : file.name);
      const { data } = await axios.post<ClaimFile>(`${MY_CLAIMS_API}/${claimId}/files`, form, QUIET);
      setFiles((all) => [...all, data]);
      setRows((all) => [...all, blank(base, data.id)]);
    }
  });

  // Receipts whose expense is still empty: a filled one is the person's own work
  const unread = rows.filter((r) => r.fileId != null && untouched(r));
  const [reading, setReading] = useState(0);
  const readAll = () => working("read", "The receipt could not be read", async () => {
    let n = 0;
    for (const row of unread) {
      setReading(++n);
      const { data } = await axios.post<ReadLine[]>(`${MY_CLAIMS_API}/${id}/files/${row.fileId}/read`, null, QUIET);
      const found: Row[] = data.map((l) => ({
        key: nextKey++, date: l.date ?? "", category: l.category ?? "", description: l.description ?? "", currency: l.currency ?? base,
        amount: l.amount != null ? String(l.amount) : "", charged: "", fileId: row.fileId, notes: l.notes.map((c) => READ_NOTES[c]).filter(Boolean),
      }));
      setRows((all) => all.flatMap((r) => (r.key !== row.key ? [r] : found.length ? found : [{ ...r, notes: ["No receipt was found on it: fill it in yourself"] }])));
    }
  });

  const remove = (row: Row) => working("files", "The receipt was not removed", async () => {
    // Its receipt goes too, unless another expense is on the same photo
    if (row.fileId != null && !rows.some((r) => r.key !== row.key && r.fileId === row.fileId)) {
      await axios.delete(`${MY_CLAIMS_API}/${id}/files/${row.fileId}`, QUIET);
      setFiles((all) => all.filter((f) => f.id !== row.fileId));
    }
    setRows((all) => all.filter((r) => r.key !== row.key));
  });

  const save = () => working("save", "The claim was not saved", async () => {
    await store(rows);
    ToasterService.success(say("Saved as a draft"));
    onDone();
  });
  // Back keeps what was entered; when it can't be saved the reason shows, and a second press leaves
  const leave = () => {
    if (leaving.current || JSON.stringify([purpose, rows]) === asOpened.current || !purpose.trim()) return onDone();
    leaving.current = true;
    void save();
  };
  const asIs = told != null && told === JSON.stringify(body(rows));
  const send = () => working("send", "The claim was not sent", async () => {
    const saved = await store(rows);
    if (!asIs && saved.lines.some((l) => l.policy?.length)) {
      setOver(Object.fromEntries(saved.lines.map((l, i) => [rows[i].key, l.policy ?? []])));
      setTold(JSON.stringify(body(rows)));
      return;
    }
    await axios.post(`${MY_CLAIMS_API}/${saved.claim.id}/submit`, null, QUIET);
    ToasterService.success(say("Sent to finance"));
    onDone();
  });
  const drop = () => working("delete", "The claim was not deleted", async () => {
    setDeleting(false);
    await axios.delete(`${MY_CLAIMS_API}/${id}`, QUIET);
    ToasterService.success(say("The claim was deleted"));
    onDone();
  });

  // Foreign receipts count once they are saved with a rate or typed as charged
  const total = rows.reduce((sum, r) => sum + (r.currency === base ? Number(r.amount) || 0 : Number(r.charged) || 0), 0);
  const foreign = rows.some((r) => r.currency !== base && !r.charged && r.amount);
  const complete = rows.length > 0 && purpose.trim() !== "" && rows.every((r) => r.date && r.category && r.description.trim() && Number(r.amount) > 0);

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-6">
      <button type="button" disabled={busy != null} onClick={leave} className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 dark:text-cyan-300">
        <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" /> {say("Back")}
      </button>
      {start?.claim.status === "REFUSED" && start.claim.answer && <Notice tone="amber">{say("Finance: {answer}", { answer: start.claim.answer })}</Notice>}
      <section className={`${PHONE_CARD} space-y-3`}>
        <label className="block">
          <span className={PHONE_LABEL}>{say("What the claim is for")}</span>
          <input className={PHONE_INPUT} name="purpose" value={purpose} maxLength={300} onChange={(e) => setPurpose(e.target.value)} />
        </label>
        <input ref={picker} type="file" accept="image/*,application/pdf" multiple hidden data-testid="receipts" onChange={(e) => {
          const chosen = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (chosen.length) void addFiles(chosen);
        }} />
        <button type="button" className={PHONE_PRIMARY} disabled={busy != null || !purpose.trim()} onClick={() => picker.current?.click()}>
          <CameraIcon className="h-5 w-5" /> {say("Add receipts")}
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-gray-400">{say("Photos or PDFs, up to 10 MB each")}</p>
        {mine.canRead && unread.length > 0 && (
          <div>
            <button type="button" className={PHONE_PLAIN} disabled={busy != null} onClick={() => void readAll()}>
              <SparklesIcon className="h-5 w-5" />
              {busy === "read" ? say("Reading receipt {n} of {total}…", { n: String(reading), total: String(Math.max(reading, reading + unread.length - 1)) }) : say("Fill in from the receipts")}
            </button>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-gray-400">
              {say("Claude (Anthropic's AI) reads the date, amount and shop. Check each one before you send it.")}
            </p>
          </div>
        )}
      </section>

      {rows.map((row, at) => {
        const file = files.find((f) => f.id === row.fileId);
        return (
          <section key={row.key} className={`${PHONE_CARD} space-y-3`} data-expense>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-gray-100">{say("Expense {n}", { n: String(at + 1) })}</h3>
              <div className="flex items-center gap-1">
                {file
                  ? <button type="button" onClick={() => setViewing(file)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-cyan-700 dark:text-cyan-300">
                      <PaperClipIcon className="h-4 w-4" /> {say("Open the receipt")}</button>
                  : <span className="px-2 text-xs text-amber-700 dark:text-amber-300">{say("No receipt")}</span>}
                <button type="button" disabled={busy != null} onClick={() => void remove(row)} aria-label={say("Remove this expense")} title={say("Remove this expense")}
                  className="rounded-lg p-2 text-slate-400 hover:text-rose-600 disabled:opacity-50">
                  <TrashIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
            {row.notes.map((note) => <Notice key={note} tone="amber">{say(note)}</Notice>)}
            {(over[row.key] ?? []).map((n) => <Notice key={n.code} tone="amber">{policyNoteText(n, base)}</Notice>)}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={PHONE_LABEL}>{say("Date")}</span>
                <input className={PHONE_INPUT} type="date" name="date" max={todayIso()} value={row.date} onChange={(e) => change(row.key, { date: e.target.value })} />
              </label>
              <label className="block">
                <span className={PHONE_LABEL}>{say("Kind of expense")}</span>
                <select className={PHONE_INPUT} name="category" value={row.category} onChange={(e) => change(row.key, { category: e.target.value })}>
                  <option value="">{say("Choose…")}</option>
                  {mine.categories.map((c) => <option key={c} value={c}>{labelOf(c)}</option>)}
                </select>
              </label>
            </div>
            <label className="block">
              <span className={PHONE_LABEL}>{say("What it was for")}</span>
              <input className={PHONE_INPUT} name="description" maxLength={255} value={row.description} onChange={(e) => change(row.key, { description: e.target.value })} />
            </label>
            <div className="grid grid-cols-[1fr_7rem] gap-3">
              <label className="block">
                <span className={PHONE_LABEL}>{say("Amount on the receipt")}</span>
                <input className={PHONE_INPUT} type="number" inputMode="decimal" min="0" step="any" name="amount" value={row.amount}
                  onChange={(e) => change(row.key, { amount: e.target.value })} />
              </label>
              <label className="block">
                <span className={PHONE_LABEL}>{say("Currency")}</span>
                <select className={PHONE_INPUT} name="currency" value={row.currency} onChange={(e) => change(row.key, { currency: e.target.value, charged: "" })}>
                  {currencyChoices(base, row.currency).map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            </div>
            {row.currency !== base && (
              <label className="block">
                <span className={PHONE_LABEL}>{say("Charged to you in {currency}", { currency: base })}</span>
                <input className={PHONE_INPUT} type="number" inputMode="decimal" min="0" step="any" name="charged" value={row.charged}
                  onChange={(e) => change(row.key, { charged: e.target.value })} />
                <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{say("Leave empty to use the company's rate of that day")}</span>
              </label>
            )}
          </section>
        );
      })}

      <button type="button" disabled={busy != null} onClick={() => setRows((all) => [...all, blank(base)])}
        className="mx-auto flex items-center gap-1.5 text-sm font-medium text-cyan-700 disabled:opacity-50 dark:text-cyan-300">
        <PlusIcon className="h-4 w-4" /> {say("Add without a receipt")}
      </button>

      <section className={`${PHONE_CARD} space-y-3`}>
        <p className="flex items-center justify-between text-base font-semibold text-slate-800 dark:text-gray-100">
          <span>{say("Total")}</span><span data-total>{formatMoney(total, base)}{foreign ? " +" : ""}</span>
        </p>
        {asIs && <Notice tone="amber">{sayPolicy("Some of it doesn't fit the expense policy. Correct it, or send it as it is: finance sees the same notes and decides.")}</Notice>}
        {error && <Notice tone="red">{error}</Notice>}
        <button type="button" className={PHONE_PRIMARY} disabled={busy != null || !complete} onClick={() => void send()}>{asIs ? sayPolicy("Send anyway") : say("Send to finance")}</button>
        <button type="button" className={PHONE_PLAIN} disabled={busy != null || !purpose.trim()} onClick={() => void save()}>{say("Save draft")}</button>
        {id != null && (
          <button type="button" disabled={busy != null} onClick={() => setDeleting(true)} className="mx-auto block text-sm font-medium text-rose-700 disabled:opacity-50 dark:text-rose-300">
            {say("Delete claim")}
          </button>
        )}
      </section>
      {viewing && id != null && <ReceiptSheet api={MY_CLAIMS_API} claimId={id} fileId={viewing.id} name={viewing.fileName} onClose={() => setViewing(null)} />}
      <ConfirmDialog isOpen={deleting} title={say("Delete claim")} message={say("Delete this claim and its receipts? This can't be undone.")} confirmLabel={say("Delete")}
        onConfirm={() => void drop()} onCancel={() => setDeleting(false)} />
    </div>
  );
}

/** A claim finance has: read only, with where it stands. */
function Sent({ detail, onChanged, onBack }: { detail: ClaimDetail; onChanged: () => void; onBack: () => void }) {
  const { claim } = detail;
  const [viewing, setViewing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const less = claim.approvedTotal != null && Number(claim.approvedTotal) < Number(claim.total);
  const withdraw = async () => {
    setBusy(true);
    try {
      await axios.post(`${MY_CLAIMS_API}/${claim.id}/withdraw`, null, QUIET);
      ToasterService.success(say("Taken back: you can change it"));
      onChanged();
    } catch (e) {
      setError(problem(e, "The claim was not taken back"));
      setBusy(false);
    }
  };
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-6">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-medium text-cyan-700 dark:text-cyan-300">
        <ArrowLeftIcon className="h-4 w-4 rtl:rotate-180" /> {say("Back")}
      </button>
      <section className={`${PHONE_CARD} space-y-2 text-sm text-slate-600 dark:text-gray-300`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-800 dark:text-gray-100">{claim.purpose}</h2>
            <p className="text-xs">{claim.number} · {say("Sent on {date}", { date: formatDate(claim.submittedAt) })}</p>
          </div>
          <ClaimChip status={claim.status} />
        </div>
        {less && <p>{say("{amount} of {total} approved", { amount: formatMoney(claim.approvedTotal, claim.currency ?? undefined), total: formatMoney(claim.total, claim.currency ?? undefined) })}</p>}
        {claim.status === "APPROVED" && <p className="font-medium text-cyan-800 dark:text-cyan-200">{say("{amount} is owed to you", { amount: formatMoney(claim.approvedTotal, claim.currency ?? undefined) })}</p>}
        {claim.status === "PAID" && <p className="font-medium text-emerald-700 dark:text-emerald-300">{say("Paid back on {date}", { date: formatDate(claim.paidOn) })}{claim.paymentReference ? ` · ${claim.paymentReference}` : ""}</p>}
        {claim.answer && <Notice tone={less ? "amber" : "slate"}>{say("Finance: {answer}", { answer: claim.answer })}</Notice>}
      </section>
      <section className={`${PHONE_CARD} divide-y divide-slate-100 dark:divide-gray-800`}>
        {detail.lines.map((l) => (
          <div key={l.id} className="flex items-start justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="font-medium text-slate-800 dark:text-gray-100">{l.description}</p>
              <p className="text-xs text-slate-500 dark:text-gray-400">{formatDate(l.date)} · {labelOf(l.category)}</p>
              {l.fileId != null
                ? <button type="button" onClick={() => setViewing(l.fileId ?? null)} className="mt-1 text-xs font-medium text-cyan-700 dark:text-cyan-300">{say("Open the receipt")}</button>
                : <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">{say("No receipt")}</p>}
              {(l.policy ?? []).map((n) => <p key={n.code} className="mt-1 text-xs text-amber-700 dark:text-amber-300">{policyNoteText(n, claim.currency)}</p>)}
            </div>
            <div className="shrink-0 text-end">
              <p className="font-semibold text-slate-800 dark:text-gray-100">{formatMoney(l.approvedAmount ?? l.companyAmount, claim.currency ?? undefined)}</p>
              {l.approvedAmount != null && Number(l.approvedAmount) < Number(l.companyAmount) &&
                <p className="text-xs text-slate-500 line-through dark:text-gray-400">{formatMoney(l.companyAmount, claim.currency ?? undefined)}</p>}
              {l.currency !== claim.currency && <p className="text-xs text-slate-500 dark:text-gray-400">{formatMoney(l.amount, l.currency ?? undefined)}</p>}
            </div>
          </div>
        ))}
        <p className="flex justify-between pt-2.5 text-sm font-semibold text-slate-800 dark:text-gray-100">
          <span>{say("Total")}</span><span>{formatMoney(claim.approvedTotal ?? claim.total, claim.currency ?? undefined)}</span>
        </p>
      </section>
      {error && <Notice tone="red">{error}</Notice>}
      {claim.status === "SUBMITTED" && <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={() => void withdraw()}>{say("Take it back")}</button>}
      {viewing != null && <ReceiptSheet api={MY_CLAIMS_API} claimId={claim.id} fileId={viewing} name={detail.files.find((f) => f.id === viewing)?.fileName} onClose={() => setViewing(null)} />}
    </div>
  );
}

export default function MyExpenses() {
  const [params, setParams] = useSearchParams();
  const [mine, setMine] = useState<MyClaims | null>(null);
  const [open, setOpen] = useState<ClaimDetail | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<ExpensePolicy | null>(null);
  // Without it the page works as before; the server still says what doesn't fit
  useEffect(() => {
    axios.get<ExpensePolicy>(MY_POLICY_API, QUIET).then((r) => setPolicy(r.data)).catch(() => setPolicy(null));
  }, []);

  const load = useCallback(async () => {
    try {
      setMine((await axios.get<MyClaims>(MY_CLAIMS_API, QUIET)).data);
      setError(null);
    } catch (e) {
      setError(problem(e, "Your claims could not be loaded"));
    }
  }, []);
  const show = useCallback(async (id: number) => {
    try {
      setOpen((await axios.get<ClaimDetail>(`${MY_CLAIMS_API}/${id}`, QUIET)).data);
      setError(null);
    } catch (e) {
      setOpen(null);
      setError(problem(e, "The claim could not be opened"));
    }
  }, []);
  useEffect(() => void load(), [load]);

  // From an alert: straight to that claim, once
  const asked = Number(params.get("claim")) || null;
  useEffect(() => {
    if (asked == null) return;
    void show(asked);
    setParams({}, { replace: true });
  }, [asked, show, setParams]);

  const back = () => {
    setOpen(null);
    void load();
  };
  const editable = open && open !== "new" && (open.claim.status === "DRAFT" || open.claim.status === "REFUSED");
  const amount = (c: Claim) => formatMoney(c.approvedTotal ?? c.total, c.currency ?? mine?.currency);

  return (
    <>
      <PageMeta title={say("My Expenses")} description="Claim back what you paid for the company" />
      <PageBreadcrumb pageTitle={say("My Expenses")} actions={mine && !open ? <AddButton onClick={() => setOpen("new")} label={say("New claim")} /> : undefined} />
      <div className="py-4">
<<<<<<< Updated upstream
        {error && <div className="mx-auto mb-4 max-w-2xl"><Notice tone="red">{error}</Notice></div>}
        {policy?.set && (!open || open === "new" || editable) && <div className="mx-auto mb-4 max-w-2xl"><PolicyCard policy={policy} /></div>}
=======
        {error && !mine ? <LoadProblem message={error} onRetry={load} size="page" card /> : error && <div className={`mb-4 ${width}`}><Notice tone="red">{error}</Notice></div>}
        {policy?.set && (!open || open === "new" || editable) && <div className={`mb-4 ${width}`}><PolicyCard policy={policy} /></div>}
>>>>>>> Stashed changes
        {open && mine && (open === "new" || editable)
          ? <Editor key={open === "new" ? "new" : open.claim.id} start={open === "new" ? null : open} mine={mine} onDone={back} />
          : open && open !== "new"
            ? <Sent key={open.claim.id} detail={open} onBack={back} onChanged={() => void show(open.claim.id)} />
            : (
              <div className="mx-auto max-w-2xl space-y-3">
                {!mine && !error && [1, 2, 3].map((n) => <div key={n} className="h-20 animate-pulse rounded-2xl bg-white dark:bg-gray-900" />)}
                {mine?.claims.length === 0 && (
                  <div className={`${PHONE_CARD} py-8 text-center`}>
                    <p className="font-medium text-slate-800 dark:text-gray-100">{say("No claims yet")}</p>
                    <p className="mt-1 text-sm text-slate-500 dark:text-gray-400">{say("Add a photo of each receipt, say what it was for, and send it to finance.")}</p>
                  </div>
                )}
                {mine?.claims.map((c) => (
                  <button key={c.id} type="button" onClick={() => void show(c.id)} className={`${PHONE_CARD} flex w-full items-center justify-between gap-3 text-start hover:ring-1 hover:ring-cyan-500`} data-claim>
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-800 dark:text-gray-100">{c.purpose}</span>
                      <span className="block text-xs text-slate-500 dark:text-gray-400">
                        {c.number ? `${c.number} · ` : ""}{c.status === "DRAFT" ? say("Not sent yet") : c.status === "PAID" ? say("Paid back on {date}", { date: formatDate(c.paidOn) }) : say("Sent on {date}", { date: formatDate(c.submittedAt) })}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold text-slate-800 dark:text-gray-100">{amount(c)}</span>
                      <ClaimChip status={c.status} />
                    </span>
                  </button>
                ))}
              </div>
            )}
      </div>
    </>
  );
}
