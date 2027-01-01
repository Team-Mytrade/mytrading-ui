import React, { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { XMarkIcon, MegaphoneIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import StatsCard from "../../components/common/Statscard";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatDateTime } from "../../company/format";
import { t } from "../../i18n/i18n";
import { apiError } from "./crmShared";
import { CampaignAudience } from "../../smartchecks/CampaignAudience";

// Bulk campaigns (backlog 8.6.8 step 2): a marketing template, by email or WhatsApp, to the people of a segment, now or
// at a time. Only people who said yes to news and offers get it; the notification service asks last thing before it goes.

const API = "/v1/api/crm/campaigns";

interface Template { id: number; name: string; kind: string; purpose: string; languages: string[] }
interface SegmentChoice { id: number; name: string; kind?: string; audience?: string }
interface Options { segments: SegmentChoice[]; customerTemplates: Template[]; leadTemplates: Template[]; whatsApp: boolean; language: string }
interface Preview { channel: string; people: number; withAddress: number; noAddress: number; saidNo: number; mayGet: number; sample: string[] }
interface Campaign {
  id: number; name: string; segmentId?: number; segmentName?: string; audience: string; channel: string; templateId: number; templateName?: string;
  language?: string; status: string; sendAt: string; startedAt?: string; finishedAt?: string; senderName?: string; note?: string; total: number;
  counts: Record<string, number>;
}
interface Recipient {
  id: number; record: string; recordId: number; contactId?: number; name?: string; address?: string; status: string; detail?: string; sentAt?: string;
  optedOut?: boolean | null; replied?: boolean | null; boughtOn?: string | null;
}
// What the campaign did (8.6.8 step 3); null parts couldn't be read
interface Results {
  sent: number; noAddress: number; noConsent: number; missingField: number; cancelled: number; failed: number; unsure: number;
  optedOut: number | null; replied: number | null; bought: number | null; boughtAmount: number | null; currency: string | null; windowDays: number; unavailable: string[];
}

const pct = (part: number | null, of: number) => (part == null ? "—" : of > 0 ? `${part} (${Math.round((part * 100) / of)}%)` : String(part));

function ResultCards({ r }: { r: Results }) {
  const card = (label: string, value: string, hint?: string, tone = "text-gray-900 dark:text-white") => (
    <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-0.5 text-lg font-semibold ${tone}`}>{value}</div>
      {hint && <div className="text-[11px] text-gray-500">{hint}</div>}
    </div>
  );
  const skipped = r.noAddress + r.noConsent + r.missingField + r.cancelled;
  return (
    <div className="space-y-2" data-campaign-results>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {card(t("Sent"), String(r.sent), undefined, "text-emerald-700")}
        {card(t("Skipped"), String(skipped), t("{noConsent} no yes · {noAddress} no address", { noConsent: String(r.noConsent), noAddress: String(r.noAddress) }))}
        {card(t("Failed"), String(r.failed + r.unsure), r.unsure ? t("{count} not certain", { count: String(r.unsure) }) : undefined, r.failed + r.unsure ? "text-rose-700" : undefined)}
        {card(t("Replied"), pct(r.replied, r.sent), t("of those sent"))}
        {card(t("Opted out"), pct(r.optedOut, r.sent), t("of those sent"), r.optedOut ? "text-amber-700" : undefined)}
        {card(t("Bought within {days} days", { days: String(r.windowDays) }), pct(r.bought, r.sent),
          r.boughtAmount != null ? `${r.currency ?? ""} ${Number(r.boughtAmount).toLocaleString(undefined, { maximumFractionDigits: 2 })}`.trim() : t("of those sent"), r.bought ? "text-cyan-700" : undefined)}
      </div>
      {(r.missingField > 0 || r.cancelled > 0) && (
        <p className="text-xs text-gray-500">{t("Also skipped: {missing} a template field wasn't known for · {cancelled} cancelled", { missing: String(r.missingField), cancelled: String(r.cancelled) })}</p>
      )}
      {r.unavailable.length > 0 && (
        <p className="text-xs text-amber-700">{r.unavailable.includes("PURCHASES") ? t("Purchases couldn't be read just now.") : ""} {r.unavailable.includes("OPT_OUTS_AND_REPLIES") ? t("Opt-outs and replies couldn't be read just now.") : ""}</p>
      )}
      <p className="text-[11px] text-gray-500">{t("Replied: they wrote to the company's WhatsApp number or a company mailbox after their message. Bought: an invoice to the customer (or the lead's customer) within the days after it, whatever the reason.")}</p>
    </div>
  );
}

const STATUS: Record<string, { label: string; tone: string }> = {
  SCHEDULED: { label: "Planned", tone: "bg-sky-50 text-sky-700 border-sky-200" },
  SENDING: { label: "Sending", tone: "bg-amber-50 text-amber-700 border-amber-200" },
  DONE: { label: "Sent", tone: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CANCELLED: { label: "Cancelled", tone: "bg-gray-100 text-gray-600 border-gray-200" },
};
const PERSON: Record<string, { label: string; tone: string }> = {
  WAITING: { label: "Waiting", tone: "text-sky-700" },
  SENDING: { label: "Sending", tone: "text-amber-700" },
  SENT: { label: "Sent", tone: "text-emerald-700" },
  SKIPPED: { label: "Skipped", tone: "text-gray-600" },
  FAILED: { label: "Failed", tone: "text-rose-700" },
  UNSURE: { label: "Not certain", tone: "text-amber-700" },
};
const INPUT = "h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-sm dark:border-gray-700 dark:bg-gray-900 dark:text-white";

const Pill = ({ status }: { status: string }) => {
  const s = STATUS[status] ?? { label: status, tone: "bg-gray-100 text-gray-600 border-gray-200" };
  return <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{t(s.label)}</span>;
};

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return createPortal(
    <div className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`flex max-h-[88vh] w-full ${wide ? "max-w-4xl" : "max-w-xl"} flex-col rounded-2xl bg-white shadow-xl dark:bg-gray-900`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 p-4 dark:border-gray-800">
          <h3 className="text-base font-semibold text-gray-900 dark:text-white">{title}</h3>
          <button type="button" onClick={onClose} aria-label={t("Close")} className="rounded-lg p-1 text-gray-400 hover:bg-gray-100"><XMarkIcon className="h-5 w-5" /></button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

function NewCampaign({ onClose, onMade, startWith }: { onClose: () => void; onMade: () => void; startWith?: number }) {
  const [options, setOptions] = useState<Options | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [segmentId, setSegmentId] = useState<number | "">(startWith ?? "");
  const [templateId, setTemplateId] = useState<number | "">("");
  const [language, setLanguage] = useState("");
  const [when, setWhen] = useState<"NOW" | "LATER">("NOW");
  const [sendAt, setSendAt] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get<Options>(`${API}/options`).then((r) => setOptions(r.data)).catch((err) => setError(apiError(err, "The campaign choices couldn't be read")));
  }, []);

  const segment = options?.segments.find((s) => s.id === segmentId);
  const leads = segment?.kind === "RULES" && segment?.audience === "LEADS";
  const templates = (leads ? options?.leadTemplates : options?.customerTemplates) ?? [];
  const template = templates.find((x) => x.id === templateId);

  useEffect(() => {
    setPreview(null);
    if (!segmentId || !templateId) return;
    let live = true;
    axios.post<Preview>(`${API}/preview`, { segmentId, templateId }, { quiet: true } as object)
      .then((r) => live && setPreview(r.data))
      .catch((err) => live && setError(apiError(err, "Who gets it couldn't be worked out")));
    return () => { live = false; };
  }, [segmentId, templateId]);

  const make = async () => {
    if (!name.trim() || !segmentId || !templateId || (when === "LATER" && !sendAt)) {
      setError(t("Fill in the name, segment, template and time"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await axios.post(API, { name: name.trim(), segmentId, templateId, language: language || null, sendAt: when === "LATER" ? `${sendAt}:00` : null });
      ToasterService.success(t(when === "NOW" ? "The campaign is on its way" : "The campaign is planned"));
      onMade();
    } catch (err) {
      setError(apiError(err, "The campaign couldn't be made"));
    } finally {
      setBusy(false);
    }
  };

  const label = (text: string, field: React.ReactNode) => (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-gray-600 dark:text-gray-300">{text}</span>
      {field}
    </label>
  );

  return (
    <Modal title={t("New campaign")} onClose={onClose}>
      <div className="space-y-3" data-new-campaign>
        {label(t("Campaign name"), <input className={INPUT} dir="auto" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} data-campaign-name />)}
        {label(t("Segment"), (
          <select className={INPUT} value={segmentId} onChange={(e) => { setSegmentId(e.target.value ? Number(e.target.value) : ""); setTemplateId(""); }} data-campaign-segment>
            <option value="">{t("Choose…")}</option>
            {options?.segments.map((s) => <option key={s.id} value={s.id}>{s.name}{s.kind === "RULES" ? ` (${t(s.audience === "LEADS" ? "Leads, by rules" : "By rules")})` : ""}</option>)}
          </select>
        ))}
        {label(t("Template"), (
          <select className={INPUT} value={templateId} disabled={!segmentId} onChange={(e) => setTemplateId(e.target.value ? Number(e.target.value) : "")} data-campaign-template>
            <option value="">{t("Choose…")}</option>
            {templates.map((x) => <option key={x.id} value={x.id} disabled={x.kind === "WHATSAPP" && !options?.whatsApp}>{x.name} · {x.kind === "EMAIL" ? t("Email") : "WhatsApp"}</option>)}
          </select>
        ))}
        {segmentId !== "" && templates.length === 0 && (
          <p className="text-xs text-amber-700">{t("No marketing template is made for these people yet: make one under CRM → Message templates, with Marketing as its purpose.")}</p>
        )}
        {template && template.languages.length > 1 && label(t("Language"), (
          <select className={INPUT} value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option value="">{t("Each customer's own, else the company's")}</option>
            {template.languages.map((l) => <option key={l} value={l}>{l === "ar" ? "العربية" : l === "en" ? "English" : l}</option>)}
          </select>
        ))}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="inline-flex items-center gap-2"><input type="radio" checked={when === "NOW"} onChange={() => setWhen("NOW")} />{t("Send now")}</label>
          <label className="inline-flex items-center gap-2"><input type="radio" checked={when === "LATER"} onChange={() => setWhen("LATER")} data-campaign-later />{t("Send at")}</label>
          {when === "LATER" && <input type="datetime-local" className={`${INPUT} w-auto`} value={sendAt} onChange={(e) => setSendAt(e.target.value)} data-campaign-send-at />}
        </div>
        {preview && (
          <div className="rounded-lg border border-cyan-100 bg-cyan-50/60 p-3 text-sm text-gray-800 dark:border-cyan-900 dark:bg-cyan-950/30 dark:text-gray-100" data-campaign-preview>
            <p className="font-semibold">{t("{count} would get it now", { count: String(preview.mayGet) })}</p>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
              {t("{people} in the segment · {noAddress} without an address · {saidNo} haven't said yes to news and offers", {
                people: String(preview.people), noAddress: String(preview.noAddress), saidNo: String(preview.saidNo),
              })}
            </p>
            {preview.mayGet === 0 && <p className="mt-1 text-xs text-amber-700">{t("Nobody would get it now. Record their yes under CRM → Consent & Opt-outs first.")}</p>}
          </div>
        )}
        <p className="text-xs text-gray-500">{t("Who gets it is fixed when you make it. Each person's yes is asked again just before their message goes; emails carry an opt-out link, and STOP on WhatsApp opts them out.")}</p>
        {error && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="h-10 rounded-lg border border-gray-200 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200">{t("Cancel")}</button>
          <button type="button" onClick={make} disabled={busy} className="h-10 rounded-lg bg-cyan-600 px-4 text-sm font-semibold text-white hover:bg-cyan-700 disabled:opacity-50" data-campaign-make>
            {busy ? t("Saving…") : t(when === "NOW" ? "Send campaign" : "Plan campaign")}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function CampaignDetail({ id, onClose, onChanged, canCancel }: { id: number; onClose: () => void; onChanged: () => void; canCancel: boolean }) {
  const navigate = useNavigate();
  const [data, setData] = useState<{ campaign: Campaign; recipients: Recipient[]; results: Results } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    axios.get(`${API}/${id}`).then((r) => setData(r.data)).catch((err) => setError(apiError(err, "The campaign couldn't be read")));
  }, [id]);
  useEffect(() => { load(); }, [load]);
  // While it goes out, look again now and then
  useEffect(() => {
    if (data?.campaign.status !== "SENDING" && data?.campaign.status !== "SCHEDULED") return;
    const timer = window.setInterval(load, 15000);
    return () => window.clearInterval(timer);
  }, [data?.campaign.status, load]);

  const cancel = async () => {
    try {
      await axios.post(`${API}/${id}/cancel`);
      load();
      onChanged();
    } catch (err) {
      ToasterService.error(apiError(err, "The campaign couldn't be cancelled"));
    }
  };

  const c = data?.campaign;
  return (
    <Modal title={c?.name ?? t("Campaign")} onClose={onClose} wide>
      {error && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {c && (
        <div className="space-y-3" data-campaign-detail>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-700 dark:text-gray-200">
            <Pill status={c.status} />
            <span>{c.segmentName}</span>
            <span>{c.templateName} · {c.channel === "EMAIL" ? t("Email") : "WhatsApp"}</span>
            <span>{t(c.status === "SCHEDULED" ? "Goes at {time}" : "Started {time}", { time: formatDateTime(c.status === "SCHEDULED" ? c.sendAt : c.startedAt ?? c.sendAt) })}</span>
            {c.senderName && <span>{t("By {name}", { name: c.senderName })}</span>}
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(c.counts).filter(([, n]) => n > 0).map(([k, n]) => (
              <span key={k} className={`rounded-full bg-gray-50 px-2 py-0.5 font-semibold dark:bg-gray-800 ${PERSON[k]?.tone ?? ""}`}>{t(PERSON[k]?.label ?? k)}: {n}</span>
            ))}
          </div>
          {c.note && <p className="text-xs text-gray-600">{c.note}</p>}
          {data.results && <ResultCards r={data.results} />}
          {canCancel && (c.status === "SCHEDULED" || c.status === "SENDING") && (
            <button type="button" onClick={cancel} className="h-9 rounded-lg border border-rose-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50" data-campaign-cancel>{t("Cancel campaign")}</button>
          )}
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="pb-2 text-start">{t("Name")}</th>
                <th className="pb-2 text-start">{t("Address")}</th>
                <th className="pb-2 text-start">{t("Status")}</th>
                <th className="pb-2 text-start">{t("Why")}</th>
                <th className="pb-2 text-start">{t("Since")}</th>
              </tr>
            </thead>
            <tbody>
              {data.recipients.map((r) => (
                <tr key={r.id} className="border-t border-gray-100 dark:border-gray-800">
                  <td className="py-1.5">
                    <button type="button" className="font-medium text-cyan-700 hover:underline" onClick={() => navigate(r.record === "LEAD" ? `/crm-view/leads/${r.recordId}` : `/crm-view/customers/${r.recordId}`, { state: { from: "campaigns" } })}>{r.name}</button>
                  </td>
                  <td className="py-1.5 text-slate-600" dir="ltr">{r.address ?? ""}</td>
                  <td className={`py-1.5 font-semibold ${PERSON[r.status]?.tone ?? ""}`}>{t(PERSON[r.status]?.label ?? r.status)}</td>
                  <td className="py-1.5 text-xs text-slate-600">{r.detail ? t(r.detail) : r.sentAt ? formatDateTime(r.sentAt) : ""}</td>
                  <td className="py-1.5 text-xs" data-campaign-since>
                    {[r.replied ? <span key="r" className="me-2 font-semibold text-cyan-700">{t("Replied")}</span> : null,
                      r.optedOut ? <span key="o" className="me-2 font-semibold text-amber-700">{t("Opted out")}</span> : null,
                      r.boughtOn ? <span key="b" className="font-semibold text-emerald-700">{t("Bought {date}", { date: formatDate(r.boughtOn) })}</span> : null]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Modal>
  );
}

const Campaigns: React.FC = () => {
  const { canCreate, canUpdate } = usePermissions();
  const [listError, setListError] = useState<unknown>(null);
  const [list, setList] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [making, setMaking] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [startWith, setStartWith] = useState<number | undefined>(undefined);

  const load = useCallback(() => {
    setListError(null);
    setLoading(true);
    axios.get<Campaign[]>(API).then((r) => setList(r.data)).catch((err) => { setListError(err); ToasterService.error(apiError(err, "The campaigns couldn't be read")); }).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => ({
    campaigns: list.length,
    planned: list.filter((c) => c.status === "SCHEDULED" || c.status === "SENDING").length,
    sent: list.reduce((a, c) => a + (c.counts.SENT ?? 0), 0),
    skipped: list.reduce((a, c) => a + (c.counts.SKIPPED ?? 0), 0),
  }), [list]);

  const columns: ColumnDef<Campaign>[] = [
    { key: "name", label: t("Campaign"), sortable: true, render: (c) => <span className="font-semibold text-slate-900 dark:text-white">{c.name}</span> },
    { key: "segmentName", label: t("Segment"), sortable: true },
    { key: "channel", label: t("Channel"), sortable: true, render: (c) => (c.channel === "EMAIL" ? t("Email") : "WhatsApp") },
    { key: "templateName", label: t("Template"), sortable: true },
    { key: "sendAt", label: t("Goes at"), sortable: true, render: (c) => formatDateTime(c.sendAt) },
    { key: "status", label: t("Status"), sortable: true, render: (c) => <Pill status={c.status} />,
      filterOptions: Object.entries(STATUS).map(([value, s]) => ({ value, label: t(s.label) })) },
    { key: "sent", label: t("Sent"), sortable: true, sortValueGetter: (c) => c.counts.SENT ?? 0, render: (c) => `${c.counts.SENT ?? 0} / ${c.total}` },
    { key: "skipped", label: t("Skipped"), sortable: true, sortValueGetter: (c) => c.counts.SKIPPED ?? 0, render: (c) => String((c.counts.SKIPPED ?? 0) + (c.counts.FAILED ?? 0) + (c.counts.UNSURE ?? 0)) },
  ];

  return (
    <>
      <PageMeta title={t("Campaigns")} description="Bulk campaigns to a segment" />
      <PageBreadcrumb pageTitle="Campaigns" className="crm-report-breadcrumb" actions={canCreate ? <AddButton onClick={() => setMaking(true)} label={t("New campaign")} /> : undefined} />
      <div className="crm-report-page w-full max-w-none py-4">
        <div className="mb-[17px] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" aria-busy={loading}>
          <StatsCard label={t("Campaigns")} value={stats.campaigns} loading={loading} />
          <StatsCard label={t("Planned or sending")} value={stats.planned} loading={loading} />
          <StatsCard label={t("Messages sent")} value={stats.sent} loading={loading} />
          <StatsCard label={t("Skipped")} value={stats.skipped} loading={loading} onRefresh={load} />
        </div>
        {canCreate && <CampaignAudience onUse={(id) => { setStartWith(id); setMaking(true); }} />}
        <ReusableTable
          data={list}
          loadError={listError}
          onRetry={load}
          columns={columns}
          pageSize={10}
          loading={loading}
          onRowClick={(c) => setOpen(c.id)}
          emptyState={
            <div className="flex flex-col items-center justify-center">
              <MegaphoneIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="mb-2 text-sm text-gray-500">{t("No campaigns yet")}</p>
              {canCreate && <button type="button" onClick={() => setMaking(true)} className="text-xs font-medium text-cyan-600 hover:text-cyan-700">{t("Send your first campaign")}</button>}
            </div>
          }
        />
      </div>
      {making && <NewCampaign startWith={startWith} onClose={() => { setMaking(false); setStartWith(undefined); }} onMade={() => { setMaking(false); setStartWith(undefined); load(); }} />}
      {open !== null && <CampaignDetail id={open} onClose={() => setOpen(null)} onChanged={load} canCancel={canUpdate} />}
    </>
  );
};

export default Campaigns;
