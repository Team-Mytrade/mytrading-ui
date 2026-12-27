import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { hasPermission } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { ToasterService } from "../Services/ToasterService";
import { t } from "../i18n/i18n";
import { apiError, crmDateTime, fieldErrorOf } from "../pages/CRM/crmShared";
import {
  CHANNEL_LABELS, CHOICES, CHOICE_LABELS, CONSENTS_API, ConsentAddress, ConsentChoice, ConsentEntry, ConsentState, STAFF_SOURCES,
  addressesOf, canChangeConsent, canSeeConsent, changeTo, choiceOf, isLooser, lookupConsent, sourceLabel,
} from "./consentApi";
import { askText } from "../Services/dialogs";

const INPUT =
  "w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-gray-900 dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const TONES: Record<ConsentChoice, string> = {
  NONE: "bg-slate-100 text-slate-600 ring-slate-200 dark:bg-white/10 dark:text-gray-300 dark:ring-white/10",
  GIVEN: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-900",
  REFUSED: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:ring-amber-900",
  BLOCKED: "bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-900",
};

export const consentMessage = (err: unknown, fallback: string) => {
  const message = apiError(err, fallback);
  return Object.values(fieldErrorOf(message))[0] || message;
};

export function ConsentChip({ choice }: { choice: ConsentChoice }) {
  return <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${TONES[choice]}`}>{t(CHOICE_LABELS[choice])}</span>;
}

/** "They asked not to be called": beside a link to call or write someone who wants nothing on that channel. */
export function NothingAtAll({ calls }: { calls?: boolean }) {
  return (
    <span data-nothing className="ms-1 inline-flex shrink-0 rounded bg-rose-50 px-1 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300">
      {t(calls ? "No calls" : "No messages")}
    </span>
  );
}

export function ConsentFrame({ id, title, subtitle, onClose, children, footer }: {
  id: string; title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return createPortal(
    <div data-overlay-dim data-overlay className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div data-overlay-panel role="dialog" aria-modal="true" aria-labelledby={id}
        className="flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-xl bg-white shadow-xl dark:bg-gray-900">
        <div data-overlay-header className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <div className="min-w-0">
            <h3 id={id} className="text-base font-semibold text-gray-900 dark:text-gray-100">{title}</h3>
            {subtitle && <p className="truncate text-xs text-gray-500"><bdi>{subtitle}</bdi></p>}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-gray-100 p-4 dark:border-gray-800">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export const CANCEL_BUTTON = "h-9 rounded-lg border border-gray-200 bg-white px-4 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200";
export const SAVE_BUTTON = "h-9 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50";

const keyOf = (s: ConsentState) => `${s.channel} ${s.address}`;

/** Changes what a person agreed to, on all of the channels they are reached on at once. */
export function ConsentDialog({ name, states, onClose, onSaved }: { name?: string | null; states: ConsentState[]; onClose: () => void; onSaved: () => void }) {
  const known = states.filter((s) => s.address);
  const [picked, setPicked] = useState<Record<string, ConsentChoice>>({});
  const [source, setSource] = useState("");
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const changed = known.filter((s) => picked[keyOf(s)] && picked[keyOf(s)] !== choiceOf(s));
  const undoes = changed.some((s) => s.ownChoice && isLooser(choiceOf(s), picked[keyOf(s)]));
  const agrees = changed.some((s) => picked[keyOf(s)] === "GIVEN");
  const ready = changed.length > 0 && source !== "" && (!undoes || note.trim().length >= 5);

  const save = async () => {
    try {
      setSaving(true);
      await axios.put(CONSENTS_API, {
        changes: changed.map((s) => ({
          channel: s.channel, address: s.address, ...changeTo(picked[keyOf(s)]), source, note: note.trim() || null,
          notice: picked[keyOf(s)] === "GIVEN" ? notice.trim() || null : null, name: name || null,
        })),
      });
      ToasterService.success(t("Consent saved"));
      onSaved();
    } catch (err) {
      ToasterService.error(t(consentMessage(err, "The consent could not be saved")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ConsentFrame id="consent-title" title={t("What they agreed to")} subtitle={name ?? undefined} onClose={onClose}
      footer={(
        <>
          <button type="button" className={CANCEL_BUTTON} disabled={saving} onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className={SAVE_BUTTON} disabled={saving || !ready} onClick={save}>{saving ? t("Saving…") : t("Save")}</button>
        </>
      )}>
      <ul className="space-y-2">
        {known.map((s) => (
          <li key={keyOf(s)} className="grid grid-cols-1 items-center gap-1 sm:grid-cols-[1fr_15rem] sm:gap-3" data-consent={keyOf(s)}>
            <span className="min-w-0 text-sm text-gray-800 dark:text-gray-100">
              <span className="font-semibold">{t(CHANNEL_LABELS[s.channel])}</span> <bdi dir="ltr" className="break-all text-xs text-gray-500">{s.address}</bdi>
            </span>
            <select className={`h-9 ${INPUT}`} aria-label={`${t(CHANNEL_LABELS[s.channel])} ${s.address}`} value={picked[keyOf(s)] ?? choiceOf(s)} disabled={saving}
              onChange={(e) => setPicked({ ...picked, [keyOf(s)]: e.target.value as ConsentChoice })}>
              {CHOICES.map((c) => <option key={c} value={c}>{t(CHOICE_LABELS[c])}</option>)}
            </select>
          </li>
        ))}
      </ul>
      {known.length > 1 && (
        <button type="button" className="text-xs font-semibold text-rose-700 hover:underline" disabled={saving}
          onClick={() => setPicked(Object.fromEntries(known.map((s) => [keyOf(s), "BLOCKED" as const])))}>
          {t("Nothing at all, on every channel")}
        </button>
      )}
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("\"No news and offers\" still lets invoices, quotations and reminders through. \"Nothing at all\" stops those too.")}
      </p>
      <label className="block">
        <span className={LABEL}>{t("How do you know?")} *</span>
        <select className={`h-9 ${INPUT}`} value={source} disabled={saving} onChange={(e) => setSource(e.target.value)}>
          <option value="">{t("Choose…")}</option>
          {STAFF_SOURCES.map((s) => <option key={s} value={s}>{sourceLabel(s)}</option>)}
        </select>
      </label>
      {agrees && (
        <label className="block">
          <span className={LABEL}>{t("The words they agreed to (optional)")}</span>
          <textarea className={`py-2 ${INPUT}`} rows={2} maxLength={2000} value={notice} disabled={saving} onChange={(e) => setNotice(e.target.value)} />
        </label>
      )}
      <label className="block">
        <span className={LABEL}>{t("Note")}{undoes ? " *" : ""}</span>
        <textarea className={`py-2 ${INPUT}`} rows={2} maxLength={500} value={note} disabled={saving} onChange={(e) => setNote(e.target.value)} />
        {undoes && <span data-undoes className="mt-1 block text-xs text-amber-800 dark:text-amber-200">{t("They opted out themselves. Write down when and how they changed their mind.")}</span>}
      </label>
    </ConsentFrame>
  );
}

/** Every change of one address on one channel, newest first. */
export function ConsentHistory({ of, name, onClose }: { of: ConsentAddress; name?: string | null; onClose: () => void }) {
  const [entries, setEntries] = useState<ConsentEntry[] | null | "failed">(null);
  useEffect(() => {
    let live = true;
    axios.post<ConsentEntry[]>(`${CONSENTS_API}/history`, of).then((res) => live && setEntries(res.data)).catch(() => live && setEntries("failed"));
    return () => {
      live = false;
    };
  }, [of]);
  return (
    <ConsentFrame id="consent-history" title={t("Consent history: {channel}", { channel: t(CHANNEL_LABELS[of.channel]) })} subtitle={[name, of.address].filter(Boolean).join(" · ")} onClose={onClose}>
      {entries === null && <p className="text-sm text-gray-400">{t("Loading…")}</p>}
      {entries === "failed" && <p className="text-sm text-gray-500">{t("The history could not be loaded.")}</p>}
      {entries && entries !== "failed" && entries.length === 0 && <p className="text-sm text-gray-500">{t("Nothing was written down for this address yet.")}</p>}
      {entries && entries !== "failed" && (
        <ol className="space-y-3">
          {entries.map((e, i) => (
            <li key={i} className="border-s-2 border-slate-200 ps-3 text-sm dark:border-gray-700" data-entry>
              <p className="flex flex-wrap items-center gap-2">
                {e.notApplied ? <span className="text-xs font-semibold text-slate-600 dark:text-gray-300">{t("Ticked a form; the opt-out stays")}</span> : <ConsentChip choice={choiceOf(e)} />}
                <span className="text-xs text-gray-500">{crmDateTime(e.at)} · {e.byPerson ? t("themselves") : e.by ?? ""} · {sourceLabel(e.source)}</span>
              </p>
              {e.note && <p className="mt-1 whitespace-pre-wrap break-words text-gray-700 dark:text-gray-200">{e.note}</p>}
              {e.notice && <p className="mt-1 whitespace-pre-wrap break-words text-xs text-gray-500">“{e.notice}”</p>}
            </li>
          ))}
        </ol>
      )}
    </ConsentFrame>
  );
}

/** Copies the address of the person's own page, where they choose what they get. */
export const copyOwnPage = async (of: ConsentAddress) => {
  try {
    const { data } = await axios.post<{ path: string }>(`${CONSENTS_API}/link`, of);
    const url = `${window.location.origin}${data.path}`;
    try {
      await navigator.clipboard.writeText(url);
      ToasterService.success(t("Link copied. Only they should get it: whoever has it can change what they agreed to."));
    } catch {
      await askText(t("Select the text and copy it"), url);
    }
  } catch (err) {
    ToasterService.error(t(consentMessage(err, "The link could not be made")));
  }
};

/** Consent on a person's page: what they agreed to on each channel, how it is known, and changing it. */
export default function ContactConsent({ name, emails = [], phones = [], variant = "drawer", record }: {
  name?: string | null; emails?: (string | null | undefined)[]; phones?: (string | null | undefined)[]; variant?: "drawer" | "card";
  /** The lead or contact it is, for a privacy request about them. */
  record?: { place: "leads" | "contacts"; id: number | string };
}) {
  const { access } = useContext(AuthContext);
  const navigate = useNavigate();
  const key = JSON.stringify(addressesOf(emails, phones));
  const wanted = useMemo(() => JSON.parse(key) as ConsentAddress[], [key]);
  const [states, setStates] = useState<ConsentState[] | null | "failed">(null);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<ConsentAddress | null>(null);
  const allowed = canSeeConsent(access);
  const mayChange = canChangeConsent(access);

  const load = useCallback(() => {
    let live = true;
    if (allowed && wanted.length > 0) {
      lookupConsent(wanted).then((found) => live && setStates(found)).catch(() => live && setStates("failed"));
    }
    return () => {
      live = false;
    };
  }, [allowed, wanted]);
  useEffect(() => {
    setStates(null);
    return load();
  }, [load]);

  // Whom it is about goes along in the browser's history, never in the address
  const ask = () => navigate("/privacy-requests", { state: { privacyDraft: {
    type: "ACCESS", name: name ?? "", emails: emails.filter(Boolean), phones: phones.filter(Boolean), records: record ? { [record.place]: [String(record.id)] } : {},
  } } });
  if (!allowed || wanted.length === 0) return null;
  const list = Array.isArray(states) ? states : [];
  const known = list.filter((s) => s.address);
  return (
    <section data-consent-card className={variant === "card" ? "rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]" : "mt-5"}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900 dark:text-white">{t("Consent and opt-out")}</h3>
        {mayChange && known.length > 0 && (
          <span className="flex gap-3 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
            <button type="button" className="hover:underline" onClick={() => copyOwnPage({ channel: known[0].channel, address: known[0].address as string })}>{t("Copy their page")}</button>
            <button type="button" className="hover:underline" onClick={() => setEditing(true)}>{t("Change")}</button>
          </span>
        )}
      </div>
      {states === null && <p className="text-xs text-gray-400">{t("Loading…")}</p>}
      {states === "failed" && <p className="text-xs text-gray-500">{t("What they agreed to could not be read.")}</p>}
      <ul className="space-y-1.5">
        {list.map((s) => (
          <li key={`${s.channel} ${s.given}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" data-state={s.channel}>
            <span className="w-20 shrink-0 font-semibold text-slate-600 dark:text-gray-300">{t(CHANNEL_LABELS[s.channel])}</span>
            {s.address ? <ConsentChip choice={choiceOf(s)} /> : <span className="text-gray-500">{t("Needs the number with its country code")}</span>}
            {/* Which address, when there is more than one for the channel */}
            {list.filter((x) => x.channel === s.channel).length > 1 && <bdi dir="ltr" className="break-all text-gray-500">{s.given}</bdi>}
            {s.at && (
              <span className="text-gray-500">
                {sourceLabel(s.source)} · {crmDateTime(s.at)} · {s.by ?? t("themselves")}{" "}
                <button type="button" className="text-cyan-700 hover:underline dark:text-cyan-300" onClick={() => setHistory({ channel: s.channel, address: s.address as string })}>{t("History")}</button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {hasPermission(access, "USERS:ADMIN") && (
        <button type="button" className="mt-2 text-xs font-semibold text-cyan-700 hover:underline dark:text-cyan-300" onClick={ask}>{t("They ask for their data, or to be erased…")}</button>
      )}
      {editing && <ConsentDialog name={name} states={list} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); load(); }} />}
      {history && <ConsentHistory of={history} name={name} onClose={() => setHistory(null)} />}
    </section>
  );
}
