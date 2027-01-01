import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { PlusIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import { ToasterService } from "../../Services/ToasterService";
import { formatDate, todayIso } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import PrivacyRequestDialog, { PrivacyChip, PrivacyFrame } from "../../privacy/PrivacyRequestDialog";
import { CAME_BY, PRIVACY_API, PrivacyDraft, PrivacyLine, PrivacyRequest, PrivacyType, TYPES, TYPE_LABELS, linesOf, standOf } from "../../privacy/privacyApi";
import LoadProblem from "../../components/common/LoadProblem";

// Settings → Privacy requests (backlog 8.5.2): company administrators.

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const CARD = "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]";

/** A request from a person's page comes with them: in the browser's history, never in the address. */
const draftIn = (state: unknown): PrivacyDraft | null => (state as { privacyDraft?: PrivacyDraft } | null)?.privacyDraft ?? null;

function NewRequest({ draft, onClose, onSaved }: { draft: PrivacyDraft | null; onClose: () => void; onSaved: (id: number) => void }) {
  const [type, setType] = useState<PrivacyType>(draft?.type ?? "ACCESS");
  const [name, setName] = useState(draft?.name ?? "");
  const [emails, setEmails] = useState((draft?.emails ?? []).join("\n"));
  const [phones, setPhones] = useState((draft?.phones ?? []).join("\n"));
  const [receivedOn, setReceivedOn] = useState(todayIso());
  const [cameBy, setCameBy] = useState("");
  const [identity, setIdentity] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const records = draft?.records ?? {};
  const ready = linesOf(emails).length + linesOf(phones).length + Object.values(records).flat().length > 0 && !!receivedOn;
  const save = async () => {
    try {
      setBusy(true);
      const { data } = await axios.post<PrivacyRequest>(PRIVACY_API, { type, name, emails: linesOf(emails), phones: linesOf(phones), records, receivedOn, cameBy: cameBy || null, note, identityCheck: identity });
      onSaved(data.id);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The request could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <PrivacyFrame id="privacy-new" title={t("New privacy request")} onClose={onClose} footer={(
      <>
        <button type="button" disabled={busy} onClick={onClose} className="h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200">{t("Cancel")}</button>
        <button type="button" disabled={busy || !ready} onClick={save} className="h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
          {t(busy ? "Saving…" : "Save and look")}
        </button>
      </>
    )}>
      <fieldset>
        <legend className={LABEL}>{t("They ask for")}</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {TYPES.map((x) => (
            <label key={x} className="flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
              <input type="radio" name="privacy-type" checked={type === x} onChange={() => setType(x)} className="h-4 w-4 border-gray-300 text-cyan-600" /> {t(TYPE_LABELS[x])}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className={LABEL}>{t("Name")}</span>
        <input className={INPUT} maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Email addresses, one a line")}</span>
          <textarea dir="ltr" className={INPUT} rows={3} value={emails} onChange={(e) => setEmails(e.target.value)} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Phone numbers, one a line")}</span>
          <textarea dir="ltr" className={INPUT} rows={3} value={phones} onChange={(e) => setPhones(e.target.value)} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Received on")}</span>
          <input type="date" className={INPUT} value={receivedOn} max={todayIso()} onChange={(e) => setReceivedOn(e.target.value)} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("How it came")}</span>
          <select className={INPUT} value={cameBy} onChange={(e) => setCameBy(e.target.value)}>
            <option value="">{t("Choose…")}</option>
            {CAME_BY.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </select>
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>{t("How you made sure that it is them")}</span>
        <textarea className={INPUT} rows={2} maxLength={500} value={identity} onChange={(e) => setIdentity(e.target.value)} placeholder={t("e.g. called back on the number we have")} />
        <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">{t("It can wait, but nothing is given out, changed or erased before.")}</span>
      </label>
      <label className="block">
        <span className={LABEL}>{t("Note")}</span>
        <textarea className={INPUT} rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
    </PrivacyFrame>
  );
}

export default function PrivacyRequestsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [lines, setLines] = useState<PrivacyLine[] | null | "failed">(null);
  const [adding, setAdding] = useState<{ draft: PrivacyDraft | null } | null>(() => {
    const draft = draftIn(location.state);
    return draft ? { draft } : null;
  });
  const [shown, setShown] = useState<number | null>(() => {
    const id = Number(new URLSearchParams(location.search).get("show"));
    return Number.isInteger(id) && id > 0 ? id : null;
  });

  const load = useCallback(() => {
    let live = true;
    axios.get<PrivacyLine[]>(PRIVACY_API).then((res) => live && setLines(Array.isArray(res.data) ? res.data : [])).catch(() => live && setLines("failed"));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => load(), [load]);
  // Whom it is about is forgotten by the browser's history once the form is open, and the reminder's link once it is followed
  useEffect(() => {
    if (draftIn(location.state) || location.search) navigate(location.pathname, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const due = (r: PrivacyLine) => (r.status !== "OPEN" ? "" : r.daysLeft < 0 ? t("{count} days late", { count: String(-r.daysLeft) }) : r.daysLeft === 0 ? t("today") : t("in {count} days", { count: String(r.daysLeft) }));
  const columns: ColumnDef<PrivacyLine>[] = [
    { key: "reference", label: "Request", sortable: true, sortValueGetter: (r) => r.id, render: (r) => <button type="button" className="font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setShown(r.id)}>{r.reference}</button> },
    { key: "type", label: "They ask for", sortable: true, sortValueGetter: (r) => t(TYPE_LABELS[r.type]), exportValueGetter: (r) => t(TYPE_LABELS[r.type]), render: (r) => t(TYPE_LABELS[r.type]) },
    { key: "person", label: "Person", sortable: true, minWidth: 200, render: (r) => <bdi>{r.person ?? ""}</bdi> },
    { key: "receivedOn", label: "Received", sortable: true, exportValueGetter: (r) => formatDate(r.receivedOn), render: (r) => formatDate(r.receivedOn) },
    { key: "dueOn", label: "Answer by", sortable: true, minWidth: 150, exportValueGetter: (r) => formatDate(r.dueOn), render: (r) => <span>{formatDate(r.dueOn)} {due(r) && <span className="block text-xs text-slate-500">{due(r)}</span>}</span> },
    { key: "stand", label: "Status", sortable: true, sortValueGetter: (r) => t(standOf(r)[0]), exportValueGetter: (r) => t(standOf(r)[0]), render: (r) => <PrivacyChip text={standOf(r)[0]} tone={standOf(r)[1]} /> },
  ];
  const rows = Array.isArray(lines) ? lines : [];

  return (
    <>
      <PageMeta title={t("Privacy requests")} description="People who ask for their data, a correction, or to be erased" />
      <PageBreadcrumb pageTitle="Privacy requests" />
      <div className="w-full space-y-4 px-3 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-3xl text-sm text-gray-500 dark:text-gray-400">
            {t("Customers, contacts and other people outside your company may ask what you hold about them, have it corrected, or ask to be erased. Answer within 30 days. What you did is kept here as proof.")}
          </p>
          <button type="button" onClick={() => setAdding({ draft: null })} className="inline-flex h-9 items-center gap-1 rounded-lg bg-cyan-600 px-3 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700">
            <PlusIcon className="h-4 w-4" /> {t("New request")}
          </button>
        </div>
        <section className={CARD}>
          {lines === "failed" ? <LoadProblem message="The requests could not be loaded." onRetry={load} /> : (
            <ReusableTable<PrivacyLine> data={rows} columns={columns} loading={lines === null} pageSize={10} enableRowDetails={false}
              emptyState={(
                <div className="flex flex-col items-center py-8">
                  <ShieldCheckIcon className="mb-2 h-10 w-10 text-gray-300" />
                  <p className="text-sm text-gray-500">{t("Nobody has asked yet.")}</p>
                </div>
              )} />
          )}
        </section>
      </div>
      {adding && <NewRequest draft={adding.draft} onClose={() => setAdding(null)} onSaved={(id) => { setAdding(null); setShown(id); load(); }} />}
      {shown !== null && <PrivacyRequestDialog key={shown} id={shown} onClose={() => setShown(null)} onChanged={load} />}
    </>
  );
}
