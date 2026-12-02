import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import axios from "axios";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../Services/ToasterService";
import { formatDate } from "../company/format";
import { t } from "../i18n/i18n";
import { crmDateTime } from "../pages/CRM/crmShared";
import { apiError } from "../utils/apiError";
import {
  CAME_BY, LOG_LABELS, PRIVACY_API, PrivacyDone, PrivacyFound, PrivacyPlace, PrivacyRecords, PrivacyRequest, REASON_LABELS, SERVICE_LABELS, TYPE_LABELS, WARNING_LABELS,
  allChosen, linesOf, standOf,
} from "./privacyApi";

const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const MAIN = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";
const QUIET = "h-9 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200";
const DANGER = "h-9 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50";
const NOTE = "rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-100";
const TONES = {
  red: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900",
  amber: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900",
  grey: "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/10 dark:text-gray-300 dark:ring-white/10",
};

export function PrivacyChip({ text, tone }: { text: string; tone: keyof typeof TONES }) {
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${TONES[tone]}`}>{t(text)}</span>;
}

export function PrivacyFrame({ id, title, subtitle, wide, onClose, children, footer }: {
  id: string; title: string; subtitle?: React.ReactNode; wide?: boolean; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby={id}
        className={`flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900 ${wide ? "max-w-4xl" : "max-w-xl"}`}>
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <div className="min-w-0">
            <h3 id={id} className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            {subtitle && <div className="text-xs text-gray-500">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

const FATES: Record<PrivacyPlace["fate"], [string, keyof typeof TONES]> = { ERASED: ["Goes", "red"], BLANKED: ["Is emptied", "amber"], KEPT: ["Stays", "grey"] };

/** One kind of record that was found: how many, what becomes of them, and which they are. */
function Place({ place, erasing, picked, onPick }: { place: PrivacyPlace; erasing: boolean; picked: string[]; onPick: (ids: string[]) => void }) {
  const [open, setOpen] = useState(place.chosen);
  const [fate, tone] = FATES[place.fate];
  return (
    <li className="py-2" data-place={place.place}>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="text-sm font-medium text-slate-800 hover:underline dark:text-gray-100">{t(place.title)} ({place.total})</button>
        {erasing && <PrivacyChip text={fate} tone={tone} />}
        {erasing && place.reason && <span className="text-xs text-slate-500 dark:text-gray-400">{t(REASON_LABELS[place.reason] ?? place.reason)}</span>}
      </div>
      {open && (
        <ul className="mt-1 space-y-1 ps-3">
          {place.rows.map((row, i) => (
            <li key={`${row.id}-${i}`} className="flex items-start gap-2 text-xs text-slate-600 dark:text-gray-300">
              {place.chosen && (
                <input type="checkbox" aria-label={row.label} className="mt-0.5 h-4 w-4 rounded border-gray-300 text-cyan-600" checked={picked.includes(row.id)}
                  onChange={(e) => onPick(e.target.checked ? [...picked, row.id] : picked.filter((x) => x !== row.id))} />
              )}
              <span className="min-w-0 break-words">
                {row.link ? <Link to={row.link} className="text-cyan-700 hover:underline dark:text-cyan-300"><bdi>{row.label || `#${row.id}`}</bdi></Link> : <bdi>{row.label || `#${row.id}`}</bdi>}
                {place.chosen && <span className="block text-slate-500"><bdi dir="ltr">{[row.values.email, row.values.phone].filter(Boolean).join(" · ")}</bdi></span>}
              </span>
            </li>
          ))}
          {place.total > place.rows.length && <li className="text-xs text-slate-500">{t("and {count} more", { count: String(place.total - place.rows.length) })}</li>}
        </ul>
      )}
    </li>
  );
}

/** What was done, service by service. */
function Result({ result }: { result: PrivacyDone[] }) {
  const done = result.filter((r) => r.ok && Object.values(r.rows).some((n) => n > 0));
  const failed = result.filter((r) => !r.ok);
  return (
    <div className="space-y-1 text-sm text-slate-700 dark:text-gray-200" data-result>
      {done.map((r) => (
        <p key={r.service}><span className="font-semibold">{t(SERVICE_LABELS[r.service] ?? r.service)}:</span> {Object.entries(r.rows).filter(([, n]) => n > 0).map(([place, n]) => `${place.replace(/_/g, " ")} ${n}`).join(", ")}</p>
      ))}
      {failed.length > 0 && <p className="font-semibold text-rose-700 dark:text-rose-300">{t("Not done: {services}", { services: failed.map((r) => t(SERVICE_LABELS[r.service] ?? r.service)).join(", ") })}</p>}
    </div>
  );
}

type Doing = null | "edit" | "correct" | "erase" | "close" | "refuse";

/** One request: what was found, and answering it. */
export default function PrivacyRequestDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const [request, setRequest] = useState<PrivacyRequest | null | "failed">(null);
  const [found, setFound] = useState<PrivacyFound[] | null | "failed">(null);
  const [chosen, setChosen] = useState<PrivacyRecords>({});
  const [doing, setDoing] = useState<Doing>(null);
  const [busy, setBusy] = useState(false);
  // What is typed while doing something
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const url = `${PRIVACY_API}/${id}`;

  const show = (next: PrivacyRequest) => {
    setRequest(next);
    setDoing(null);
    setText("");
  };
  useEffect(() => {
    let live = true;
    axios.get<PrivacyRequest>(url).then((res) => live && setRequest(res.data)).catch(() => live && setRequest("failed"));
    return () => {
      live = false;
    };
  }, [url]);
  const ready = request && request !== "failed" ? request : null;
  const search = !!ready && !ready.erased;
  const key = ready ? JSON.stringify([ready.emails, ready.phones, ready.records]) : "";
  const look = useCallback(() => {
    let live = true;
    if (search) {
      setFound(null);
      axios.get<PrivacyFound[]>(`${url}/found`)
        .then((res) => {
          if (!live) return;
          setFound(res.data);
          setChosen(allChosen(res.data));
        })
        .catch(() => live && setFound("failed"));
    }
    return () => {
      live = false;
    };
    // Looked for again when the addresses change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, search, key]);
  useEffect(() => look(), [look]);

  const run = async (work: () => Promise<void>, failed: string) => {
    try {
      setBusy(true);
      await work();
      onChanged();
    } catch (err) {
      ToasterService.error(t(apiError(err, failed)));
    } finally {
      setBusy(false);
    }
  };
  const start = (what: Doing) => {
    if (!ready) return;
    setText("");
    if (what === "edit") {
      setFields({ name: ready.name ?? "", emails: ready.emails.join("\n"), phones: ready.phones.join("\n"), cameBy: ready.cameBy ?? "", note: ready.note ?? "", identity: ready.identityCheck ?? "" });
    } else if (what === "correct") {
      setName("");
      setFields({});
    }
    setDoing(what);
  };
  const save = () => run(async () => {
    const { data } = await axios.put<PrivacyRequest>(url, {
      type: ready?.type, name: fields.name, emails: linesOf(fields.emails), phones: linesOf(fields.phones), records: ready?.records ?? {}, cameBy: fields.cameBy || null, note: fields.note, identityCheck: fields.identity,
    });
    show(data);
    ToasterService.success(t("Request saved"));
  }, "The request could not be saved");
  const download = () => run(async () => {
    const res = await axios.get(`${url}/file`, { responseType: "blob" });
    const link = document.createElement("a");
    const href = URL.createObjectURL(res.data as Blob);
    link.href = href;
    link.download = `personal-data-${ready?.reference}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
    show((await axios.get<PrivacyRequest>(url)).data);
  }, "The file could not be made");
  const outcome = async (path: string, body: unknown, done: string) => {
    const { data } = await axios.post<{ request: PrivacyRequest; services: PrivacyDone[] }>(`${url}/${path}`, body);
    show(data.request);
    const failed = data.services.filter((s) => !s.ok);
    if (failed.length > 0) ToasterService.error(t("Not done: {services}", { services: failed.map((s) => t(SERVICE_LABELS[s.service] ?? s.service)).join(", ") }));
    else ToasterService.success(t(done));
  };
  const changes = (of: string[]) => Object.fromEntries(of.filter((x) => (fields[x] ?? "").trim() && fields[x].trim() !== x).map((x) => [x, fields[x].trim()]));
  const correct = () => run(() => outcome("correct", { name: name.trim() || null, emails: changes(ready!.emails), phones: changes(ready!.phones), records: chosen }, "Data corrected"), "The data could not be corrected");
  const erase = () => run(() => outcome("erase", { records: chosen, confirm: text.trim() }, "Data erased"), "The data could not be erased");
  const close = (refused: boolean) => run(async () => {
    show((await axios.post<PrivacyRequest>(`${url}/close`, { refused, outcome: text.trim() || null })).data);
    ToasterService.success(t(refused ? "Request refused" : "Request closed"));
  }, "The request could not be closed");
  const reopen = () => run(async () => {
    show((await axios.post<PrivacyRequest>(`${url}/reopen`)).data);
  }, "The request could not be opened again");

  if (!ready) {
    return (
      <PrivacyFrame id="privacy-title" title={t("Privacy request")} wide onClose={onClose}>
        <p className="text-sm text-slate-500">{t(request === "failed" ? "The request could not be loaded." : "Loading…")}</p>
      </PrivacyFrame>
    );
  }
  const open = ready.status === "OPEN";
  const checked = !!ready.identityCheck;
  const [stand, tone] = standOf(ready);
  const services = Array.isArray(found) ? found : [];
  const places = services.filter((s) => s.places.length > 0);
  const down = services.filter((s) => !s.ok);
  const warnings = services.flatMap((s) => s.warnings);
  // More than can be ticked at once: the rest is a request of its own
  const rest = services.flatMap((s) => s.places).filter((p) => p.chosen).reduce((n, p) => n + p.total - p.rows.length, 0);
  const picked = Object.values(chosen).reduce((n, ids) => n + ids.length, 0);
  const correctedSomething = name.trim() !== "" || Object.keys(changes(ready.emails)).length + Object.keys(changes(ready.phones)).length > 0;
  const input = (label: string, field: string, rows?: number, max?: number) => (
    <label className="block">
      <span className={LABEL}>{t(label)}</span>
      {rows ? <textarea className={INPUT} rows={rows} maxLength={max} value={fields[field] ?? ""} disabled={busy} onChange={(e) => setFields({ ...fields, [field]: e.target.value })} />
        : <input className={INPUT} maxLength={max} value={fields[field] ?? ""} disabled={busy} onChange={(e) => setFields({ ...fields, [field]: e.target.value })} />}
    </label>
  );

  return (
    <PrivacyFrame id="privacy-title" wide onClose={onClose} title={`${ready.reference}: ${t(TYPE_LABELS[ready.type])}`}
      subtitle={<span className="flex flex-wrap items-center gap-2"><bdi>{ready.erased ? ready.masked : ready.name ?? ready.masked}</bdi><PrivacyChip text={stand} tone={tone} /></span>}
      footer={doing === null ? (
        <>
          {open && !ready.partly && <button type="button" className={QUIET} disabled={busy} onClick={() => start("edit")}>{t("Edit")}</button>}
          {!ready.erased && <button type="button" className={QUIET} disabled={busy || !checked} onClick={download}>{t("Download their data")}</button>}
          {open && !ready.partly && <button type="button" className={QUIET} disabled={busy || !checked} onClick={() => start("correct")}>{t("Correct…")}</button>}
          {open && ready.type === "ERASURE" && <button type="button" className={DANGER} disabled={busy || !checked || !Array.isArray(found)} onClick={() => start("erase")}>{t("Erase…")}</button>}
          {open && !ready.partly && <button type="button" className={QUIET} disabled={busy} onClick={() => start("refuse")}>{t("Refuse…")}</button>}
          {open && !ready.partly && <button type="button" className={MAIN} disabled={busy} onClick={() => start("close")}>{t("Close as answered")}</button>}
          {!open && !ready.erased && <button type="button" className={QUIET} disabled={busy} onClick={reopen}>{t("Open again")}</button>}
        </>
      ) : (
        <>
          <button type="button" className={QUIET} disabled={busy} onClick={() => setDoing(null)}>{t("Cancel")}</button>
          {doing === "edit" && <button type="button" className={MAIN} disabled={busy} onClick={save}>{t("Save")}</button>}
          {doing === "correct" && <button type="button" className={MAIN} disabled={busy || !correctedSomething} onClick={correct}>{t("Correct")}</button>}
          {doing === "erase" && <button type="button" className={DANGER} disabled={busy || text.trim() !== "ERASE"} onClick={erase}>{t("Erase for good")}</button>}
          {doing === "refuse" && <button type="button" className={DANGER} disabled={busy || !text.trim()} onClick={() => close(true)}>{t("Refuse")}</button>}
          {doing === "close" && <button type="button" className={MAIN} disabled={busy} onClick={() => close(false)}>{t("Close as answered")}</button>}
        </>
      )}>
      {doing === "edit" ? (
        <div className="space-y-3" data-edit>
          {input("Name", "name", undefined, 200)}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {input("Email addresses, one a line", "emails", 3)}
            {input("Phone numbers, one a line", "phones", 3)}
          </div>
          <label className="block">
            <span className={LABEL}>{t("How it came")}</span>
            <select className={INPUT} value={fields.cameBy} disabled={busy} onChange={(e) => setFields({ ...fields, cameBy: e.target.value })}>
              <option value="">{t("Choose…")}</option>
              {CAME_BY.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          {input("How you made sure that it is them", "identity", 2, 500)}
          {input("Note", "note", 2, 500)}
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {([
              ["Received", `${formatDate(ready.receivedOn)}${ready.cameBy ? ` · ${t(CAME_BY.find(([v]) => v === ready.cameBy)?.[1] ?? ready.cameBy)}` : ""}`],
              ["Answer by", formatDate(ready.dueOn)],
              ["Email", ready.emails.join(", ")], ["Phone", ready.phones.join(", ")],
              ["How you made sure that it is them", ready.identityCheck], ["Note", ready.note], ["Answer", ready.outcome],
            ] as [string, string | null][]).filter(([, value]) => value).map(([label, value]) => (
              <div key={label} className="flex gap-2">
                <dt className="w-36 shrink-0 text-xs font-semibold text-slate-500">{t(label)}</dt>
                <dd className="min-w-0 break-words text-slate-800 dark:text-gray-100"><bdi>{value}</bdi></dd>
              </div>
            ))}
          </dl>
          {open && !checked && <p className={NOTE} data-unchecked>{t("Before you give out, change or erase anything: make sure that it is them, and write down how under Edit.")}</p>}
          {ready.partly && <p className={NOTE} data-partly>{t("Part of the data is erased, not all services did it. Erase again to finish.")}</p>}
          {doing === "correct" && (
            <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-correct>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("The name is changed on the leads and contacts ticked below. A new address replaces the old one on them, and on customers, vendors, partners, transporters and recurring invoices. Invoices and orders stay as they were issued.")}</p>
              <label className="block">
                <span className={LABEL}>{t("New name")}</span>
                <input className={INPUT} maxLength={150} value={name} disabled={busy} placeholder={ready.name ?? ""} onChange={(e) => setName(e.target.value)} />
              </label>
              {[...ready.emails, ...ready.phones].map((old) => (
                <label key={old} className="block">
                  <span className={LABEL}>{t("Instead of")} <bdi dir="ltr">{old}</bdi></span>
                  <input dir="ltr" className={INPUT} maxLength={120} value={fields[old] ?? ""} disabled={busy} placeholder={old} onChange={(e) => setFields({ ...fields, [old]: e.target.value })} />
                </label>
              ))}
            </div>
          )}
          {doing === "erase" && (
            <div className="space-y-3 rounded-lg border border-red-200 p-3 dark:border-red-900" data-erase>
              <p className="text-sm text-slate-700 dark:text-gray-200">
                {t("This can't be undone. The {count} leads and contacts ticked below are erased with everything that hangs on them: notes, documents, the words of tasks and interactions. What says Stays is kept.", { count: String(picked) })}
              </p>
              <p className="text-sm text-slate-700 dark:text-gray-200">{t("Nothing is sent to them any more: only the bare address is kept for that.")}</p>
              {warnings.map((w) => <p key={w.code} className={NOTE}>{t(WARNING_LABELS[w.code] ?? w.code, { count: String(w.count) })}</p>)}
              {rest > 0 && <p className={NOTE}>{t("{count} more leads or contacts aren't in the list and stay. Note a new request for them afterwards.", { count: String(rest) })}</p>}
              {down.length > 0 && <p className={NOTE}>{t("These could not be asked and will have to be done later: {services}", { services: down.map((s) => t(SERVICE_LABELS[s.service] ?? s.service)).join(", ") })}</p>}
              <label className="block">
                <span className={LABEL}>{t("Type ERASE to confirm")}</span>
                <input className={INPUT} value={text} disabled={busy} autoComplete="off" onChange={(e) => setText(e.target.value)} />
              </label>
            </div>
          )}
          {(doing === "refuse" || doing === "close") && (
            <label className="block" data-close>
              <span className={LABEL}>{t(doing === "refuse" ? "Why, as you told them" : "What you answered (optional)")}{doing === "refuse" ? " *" : ""}</span>
              <textarea className={INPUT} rows={2} maxLength={500} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
            </label>
          )}
          {ready.result.length > 0 && <Result result={ready.result} />}
          {search && (
            <section>
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{t("What was found")}</h4>
              {found === null && <p className="text-sm text-slate-400">{t("Looking in all modules…")}</p>}
              {found === "failed" && <p className="text-sm text-slate-500">{t("It could not be looked for.")}</p>}
              {Array.isArray(found) && (
                <>
                  {down.length > 0 && <p className={`mt-2 ${NOTE}`} data-down>{t("Could not be asked right now: {services}", { services: down.map((s) => t(SERVICE_LABELS[s.service] ?? s.service)).join(", ") })}</p>}
                  {places.length === 0 && <p className="mt-1 text-sm text-slate-500">{t("Nothing.")}</p>}
                  {places.map((s) => (
                    <div key={s.service} className="mt-2" data-service={s.service}>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t(SERVICE_LABELS[s.service] ?? s.service)}</p>
                      <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                        {s.places.map((p) => <Place key={p.place} place={p} erasing={ready.type === "ERASURE"} picked={chosen[p.place] ?? []} onPick={(ids) => setChosen({ ...chosen, [p.place]: ids })} />)}
                      </ul>
                    </div>
                  ))}
                </>
              )}
            </section>
          )}
          <section>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{t("What was done")}</h4>
            <ol className="mt-1 space-y-1">
              {ready.log.map((e, i) => (
                <li key={i} className="text-xs text-slate-600 dark:text-gray-300" data-log>
                  <span className="font-semibold">{t(LOG_LABELS[e.action] ?? e.action)}</span> · {crmDateTime(e.at)} · {e.by ?? ""}{e.detail ? <span className="block text-slate-500">{e.detail.replace(/_/g, " ")}</span> : null}
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </PrivacyFrame>
  );
}
