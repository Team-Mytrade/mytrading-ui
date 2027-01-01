import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { ArrowPathIcon, ClipboardDocumentIcon, MegaphoneIcon, TrashIcon } from "@heroicons/react/24/outline";
import DynamicPopup from "../../components/common/Popup";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { useUserDirectory } from "../../access/useUserDirectory";
import { crmDateTime } from "./crmShared";
import LoadProblem from "../../components/common/LoadProblem";

// CRM Settings → Leads from ads and marketplaces (backlog 8.5.6): the company's Facebook / Instagram page (Meta Lead
// Ads) and its IndiaMART account. Each lead becomes a New lead with its source and campaign, or a new enquiry on the
// open lead with the same email or phone.

export const AD_LEADS_API = "/v1/api/eventnotify/ad-lead-sources";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const BUTTON = "inline-flex h-9 items-center gap-1 rounded-lg px-3 text-xs font-semibold shadow-sm disabled:cursor-not-allowed disabled:opacity-50";
const MAIN = `${BUTTON} bg-cyan-600 text-white hover:bg-cyan-700`;
const QUIET = `${BUTTON} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:bg-transparent dark:text-gray-200`;

export type AdLeadKind = "META" | "INDIAMART";

export interface AdLeadSource {
  kind: AdLeadKind;
  connected: boolean;
  active: boolean;
  path: string | null;
  verifyToken: string | null;
  pageId: string | null;
  pageName: string | null;
  leadOwner: string | null;
  leadOwnerName: string | null;
  lastCheckedAt: string | null;
  lastLeadAt: string | null;
  problem: string | null;
  problemSince: string | null;
}

interface Draft {
  pageId: string;
  token: string;
  appSecret: string;
  leadOwner: string;
}

const TITLES: Record<AdLeadKind, string> = { META: "Meta Lead Ads (Facebook and Instagram)", INDIAMART: "IndiaMART" };

// A date or an English message keeps its own order inside an Arabic sentence
const isolated = (text: string) => (text ? `\u2068${text}\u2069` : text);

/** The address to give Meta or IndiaMART: this app's own origin and the company's path. */
export const addressOf = (source: Pick<AdLeadSource, "path">, origin = window.location.origin) => (source.path ? `${origin}${source.path}` : "");

function Copyable({ label, text }: { label: string; text: string }) {
  return (
    <label className="mt-2 block">
      <span className={LABEL}>{t(label)}</span>
      <span className="flex gap-1">
        <input className={INPUT} dir="ltr" readOnly value={text} onFocus={(e) => e.target.select()} />
        <button type="button" className={QUIET} aria-label={t("Copy")}
          onClick={() => navigator.clipboard?.writeText(text).then(() => ToasterService.success(t("Copied")), () => undefined)}>
          <ClipboardDocumentIcon className="h-4 w-4" />
        </button>
      </span>
    </label>
  );
}

function SourceCard({ source, reload }: { source: AdLeadSource; reload: () => void }) {
  const meta = source.kind === "META";
  const { users } = useUserDirectory();
  const [draft, setDraft] = useState<Draft | null>(source.connected ? null : { pageId: "", token: "", appSecret: "", leadOwner: "" });
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const set = (change: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...change } : d));

  const run = async (work: () => Promise<unknown>, done: string) => {
    try {
      setBusy(true);
      await work();
      ToasterService.success(t(done));
      reload();
      return true;
    } catch (err) {
      ToasterService.error(t(apiError(err, "That didn't work")));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const ownerName = (username: string) => {
    const u = users.find((x) => x.username === username);
    return u ? u.fullName || u.username : null;
  };
  const connect = async () => {
    if (!draft) return;
    const body = {
      pageId: meta && (draft.pageId || !source.connected) ? draft.pageId.trim() : null,
      token: draft.token.trim() || null,
      appSecret: meta ? draft.appSecret.trim() || null : null,
      leadOwner: source.connected ? null : draft.leadOwner || " ",
      leadOwnerName: source.connected ? null : ownerName(draft.leadOwner),
    };
    if (await run(() => axios.put(`${AD_LEADS_API}/${source.kind}`, body), source.connected ? "Saved" : meta ? "The page is connected" : "IndiaMART is connected")) {
      setDraft(null);
    }
  };
  const fetchNow = async () => {
    try {
      setBusy(true);
      const res = await axios.post<{ problem: string | null }>(`${AD_LEADS_API}/${source.kind}/fetch`);
      if (res.data?.problem) ToasterService.error(t(res.data.problem));
      else ToasterService.success(t("Fetched"));
      reload();
    } catch (err) {
      ToasterService.error(t(apiError(err, "That didn't work")));
    } finally {
      setBusy(false);
    }
  };
  const canConnect = draft && draft.token.trim() !== "" && (!meta || (draft.pageId.trim() !== "" && draft.appSecret.trim() !== "") || source.connected);

  return (
    <div data-ad-source={source.kind} className="rounded-lg border border-slate-200 p-4 dark:border-gray-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <MegaphoneIcon className="h-4 w-4 text-cyan-600" /> {t(TITLES[source.kind])}
          {source.connected && !source.active && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/10 dark:text-gray-300">{t("Switched off")}</span>}
        </span>
        {source.connected && (
          <span className="flex flex-wrap gap-1">
            <button type="button" className={QUIET} disabled={busy || !source.active} onClick={fetchNow}><ArrowPathIcon className="h-4 w-4" /> {t("Fetch now")}</button>
            <button type="button" className={QUIET} disabled={busy || !!draft} onClick={() => setDraft({ pageId: "", token: "", appSecret: "", leadOwner: "" })}>
              {t(meta ? "Change the token" : "Change the key")}
            </button>
            <button type="button" className={QUIET} disabled={busy}
              onClick={() => run(() => axios.put(`${AD_LEADS_API}/${source.kind}`, { active: !source.active }), source.active ? "Switched off" : "Switched on")}>
              {t(source.active ? "Switch off" : "Switch on")}
            </button>
            <button type="button" className={QUIET} disabled={busy} aria-label={t("Remove")} onClick={() => setRemoving(true)}><TrashIcon className="h-4 w-4 text-rose-600" /></button>
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
        {t(meta
          ? "Leads from your Facebook and Instagram lead forms come in the moment they are filled in, with the campaign, ad and form."
          : "Enquiries, buy-leads and calls from IndiaMART are fetched every 5 minutes, as IndiaMART allows.")}
      </p>
      {source.connected && (
        <>
          {meta && source.pageName && <p className="mt-2 text-sm text-slate-700 dark:text-gray-200">{t("Page")}: <b>{source.pageName}</b> <bdi dir="ltr" className="text-xs text-slate-500">({source.pageId})</bdi></p>}
          {source.problem ? (
            <p className="mt-1 text-xs font-semibold text-rose-600" data-problem>
              <bdi>{source.problem}</bdi>{source.problemSince ? ` (${t("since {time}", { time: isolated(crmDateTime(source.problemSince)) })})` : ""}
            </p>
          ) : (
            source.active && source.lastCheckedAt && (
              <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400" data-ok>
                {t("Fetched {time}", { time: isolated(crmDateTime(source.lastCheckedAt)) })}
                {source.lastLeadAt ? ` · ${t("last new lead {time}", { time: isolated(crmDateTime(source.lastLeadAt)) })}` : ""}
              </p>
            )
          )}
          <label className="mt-2 block max-w-sm">
            <span className={LABEL}>{t("Whose new leads")}</span>
            <select className={INPUT} value={source.leadOwner ?? ""} disabled={busy}
              onChange={(e) => run(() => axios.put(`${AD_LEADS_API}/${source.kind}`, { leadOwner: e.target.value || " ", leadOwnerName: ownerName(e.target.value) }), "Saved")}>
              <option value="">{t("By the assignment rules, else nobody's")}</option>
              {users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
              {source.leadOwner && !users.some((u) => u.username === source.leadOwner) && <option value={source.leadOwner}>{source.leadOwnerName ?? source.leadOwner}</option>}
            </select>
          </label>
          {meta ? (
            <>
              <Copyable label="Callback URL (Meta app → Webhooks → Page → leadgen)" text={addressOf(source)} />
              <Copyable label="Verify token" text={source.verifyToken ?? ""} />
            </>
          ) : (
            <Copyable label="For leads at once: the address for IndiaMART's Push API (optional)" text={addressOf(source)} />
          )}
          <button type="button" className={`mt-2 text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300`} disabled={busy}
            onClick={() => run(() => axios.put(`${AD_LEADS_API}/${source.kind}`, { newKey: true }), "A new address is made: give it to them again")}>
            {t("Make a new address")}
          </button>
        </>
      )}
      {draft && (
        <div className="mt-3 rounded-lg border border-cyan-200 bg-cyan-50/40 p-3 dark:border-cyan-900 dark:bg-cyan-950/20" data-ad-form>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {meta && (
              <label className="block">
                <span className={LABEL}>{t("Page ID")}</span>
                <input className={INPUT} dir="ltr" inputMode="numeric" value={draft.pageId} disabled={busy} placeholder={source.pageId ?? "102938475610"}
                  onChange={(e) => set({ pageId: e.target.value.replace(/\D/g, "") })} />
              </label>
            )}
            <label className="block">
              <span className={LABEL}>{t(meta ? "Page access token" : "Pull API key")}</span>
              <input className={INPUT} dir="ltr" type="password" autoComplete="new-password" value={draft.token} disabled={busy} onChange={(e) => set({ token: e.target.value })} />
            </label>
            {meta && (
              <label className="block">
                <span className={LABEL}>{t("App secret")}</span>
                <input className={INPUT} dir="ltr" type="password" autoComplete="new-password" value={draft.appSecret} disabled={busy}
                  placeholder={source.connected ? t("Unchanged") : ""} onChange={(e) => set({ appSecret: e.target.value })} />
              </label>
            )}
            {!source.connected && (
              <label className="block">
                <span className={LABEL}>{t("Whose new leads")}</span>
                <select className={INPUT} value={draft.leadOwner} disabled={busy} onChange={(e) => set({ leadOwner: e.target.value })}>
                  <option value="">{t("By the assignment rules, else nobody's")}</option>
                  {users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
                </select>
              </label>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
            {t(meta
              ? "From your Meta app: a long-lived page token of a system user with leads_retrieval, pages_manage_metadata, pages_show_list and pages_read_engagement; the app secret is under Settings → Basic. MyTrade checks the page and subscribes it to the app's lead webhook."
              : "In IndiaMART's Lead Manager: ⋮ → Import/Export Leads → Pull API → Generate Key. A key that isn't used for 7 days expires.")}
          </p>
          <div className="mt-3 flex justify-end gap-2">
            {source.connected && <button type="button" className={QUIET} disabled={busy} onClick={() => setDraft(null)}>{t("Cancel")}</button>}
            <button type="button" className={MAIN} disabled={busy || !canConnect} onClick={connect}>{t(busy ? "Connecting…" : source.connected ? "Save" : "Connect")}</button>
          </div>
        </div>
      )}
      {removing && (
        <DynamicPopup isPopupOpen setIsPopupOpen={(open) => { if (!open) setRemoving(false); }} icon={<TrashIcon className="h-6 w-6 text-rose-600" />} iconBg="bg-rose-100 dark:bg-rose-950/50"
          innerText={t("Stop taking leads from {source}?", { source: t(TITLES[source.kind]) })} subText={t("Leads already taken stay.")} confirmLabel={t("Remove")} cancelLabel={t("Cancel")}
          confirmBtnClass="bg-rose-600 hover:bg-rose-700 focus:ring-rose-500 text-white"
          onConfirm={() => { setRemoving(false); run(() => axios.delete(`${AD_LEADS_API}/${source.kind}`), "Removed"); }} />
      )}
    </div>
  );
}

export default function CrmAdLeads() {
  const [sources, setSources] = useState<AdLeadSource[] | null | "failed">(null);
  const load = useCallback(() => {
    axios.get<AdLeadSource[]>(AD_LEADS_API).then((res) => setSources(Array.isArray(res.data) ? res.data : "failed")).catch(() => setSources((before) => (Array.isArray(before) ? before : "failed")));
  }, []);
  useEffect(load, [load]);
  if (sources === null) return null;
  return (
    <section data-crm-ad-leads className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Leads from ads and marketplaces")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("Each lead becomes a New lead with its source and campaign. Someone with an open lead already (the same email or phone) gets the new enquiry noted on it instead.")}
      </p>
      {sources === "failed" ? (
        <LoadProblem message="The lead sources could not be loaded." onRetry={load} size="small" />
      ) : (
        <div className="mt-3 space-y-3">
          {sources.map((s) => <SourceCard key={`${s.kind}-${s.connected}`} source={s} reload={load} />)}
        </div>
      )}
    </section>
  );
}
