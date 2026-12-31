import { useEffect, useState } from "react";
import axios from "axios";
import { SparklesIcon } from "@heroicons/react/24/outline";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import { MessageRecord, TemplateText } from "./messagesApi";
import { INPUT, LABEL, MAIN, NOTE, QUIET } from "./messageUi";

/**
 * crm.campaign-copy: AI drafts a marketing email in English and Arabic from what the campaign is about and who it is for
 * (a segment's rules, never its members). The draft only goes into the template form; a person reads, changes and saves it.
 */

type Audience = "CUSTOMERS" | "LEADS";
interface SegmentChoice { id: number; name: string; kind: string; audience: Audience }
interface Copy {
  audience: Audience; texts: Record<string, { subject: string; body: string }>; fields: string[]; unknownFields: string[]; check: string[];
  warnings: ("LINK" | "PROMISE" | "PRESSURE")[]; note: string; usedThisMonth: number; monthlyLimit: number | null;
}

const WARNINGS: Record<string, string> = {
  LINK: "It has a link: check where it goes, or take it out.",
  PROMISE: "It promises something (free, guaranteed, best price): keep it only if the company stands behind it.",
  PRESSURE: "It pushes people to buy now: check that it fits how the company speaks to customers.",
};
const iso = (s: string) => `\u2066${s}\u2069`;

export default function CampaignCopy({ disabled, onDraft }: {
  disabled: boolean; onDraft: (texts: Record<string, TemplateText>, usedFor: MessageRecord[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [segments, setSegments] = useState<SegmentChoice[]>([]);
  const [segmentId, setSegmentId] = useState("");
  const [audience, setAudience] = useState<Audience>("CUSTOMERS");
  const [brief, setBrief] = useState("");
  const [tone, setTone] = useState<"FRIENDLY" | "FORMAL">("FRIENDLY");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copy, setCopy] = useState<Copy | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    axios.get<{ segments: SegmentChoice[] }>("/v1/api/crm/campaigns/options")
      .then(({ data }) => { if (live) setSegments(data.segments ?? []); })
      .catch(() => { if (live) setSegments([]); });
    return () => { live = false; };
  }, [open]);

  const write = async () => {
    setBusy(true);
    setError(null);
    setCopy(null);
    try {
      const { data } = await axios.post<Copy>("/v1/api/crm/campaigns/copy", { segmentId: segmentId ? Number(segmentId) : null, audience, brief, tone }, { quiet: true } as object);
      setCopy(data);
    } catch (e) {
      setError(apiError(e, t("The email couldn't be written")));
    } finally {
      setBusy(false);
    }
  };

  const put = () => {
    if (!copy) return;
    const texts: Record<string, TemplateText> = {};
    Object.entries(copy.texts).forEach(([lang, x]) => { texts[lang] = { subject: x.subject, body: x.body, variables: {} }; });
    onDraft(texts, [copy.audience === "LEADS" ? "LEAD" : "CUSTOMER"]);
  };

  if (!open) {
    return (
      <div>
        <button type="button" className={QUIET} disabled={disabled} onClick={() => setOpen(true)} data-campaign-copy-open>
          <SparklesIcon className="me-1 inline h-4 w-4" /> {t("Write it with AI")}
        </button>
      </div>
    );
  }
  const segment = segments.find((s) => String(s.id) === segmentId);
  return (
    <div className="space-y-3 rounded-lg border border-cyan-200 bg-cyan-50/40 p-3 dark:border-cyan-900 dark:bg-cyan-950/20" data-campaign-copy>
      <p className="text-sm font-semibold text-slate-800 dark:text-gray-100">{t("Write it with AI")}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="block">
          <span className={LABEL}>{t("Who it is for")}</span>
          <select className={INPUT} value={segmentId} disabled={busy} onChange={(e) => setSegmentId(e.target.value)} data-copy-segment>
            <option value="">{t("No segment")}</option>
            {segments.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {!segment && (
          <label className="block">
            <span className={LABEL}>{t("They are")}</span>
            <select className={INPUT} value={audience} disabled={busy} onChange={(e) => setAudience(e.target.value as Audience)}>
              <option value="CUSTOMERS">{t("Customers")}</option>
              <option value="LEADS">{t("Leads")}</option>
            </select>
          </label>
        )}
        <label className="block">
          <span className={LABEL}>{t("Tone")}</span>
          <select className={INPUT} value={tone} disabled={busy} onChange={(e) => setTone(e.target.value as "FRIENDLY" | "FORMAL")}>
            <option value="FRIENDLY">{t("Friendly")}</option>
            <option value="FORMAL">{t("Formal")}</option>
          </select>
        </label>
      </div>
      <label className="block">
        <span className={LABEL}>{t("What the campaign is about")} *</span>
        <textarea className={INPUT} dir="auto" rows={3} maxLength={600} value={brief} disabled={busy} onChange={(e) => setBrief(e.target.value)} data-copy-brief
          placeholder={t("For example: new LED panels in stock, 10% off until 31 January, free delivery in Dubai")} />
      </label>
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {t("Write every price, discount and date you want in it: the AI adds none of its own. It is told the segment's rules, never who is in it. One AI use.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={MAIN} disabled={busy || disabled || !brief.trim()} onClick={() => void write()} data-copy-write>
          {busy ? t("Writing…") : t("Write the email")}
        </button>
        <button type="button" className={QUIET} disabled={busy} onClick={() => { setOpen(false); setCopy(null); setError(null); }}>{t("Hide")}</button>
      </div>
      {error && <p className={NOTE} role="alert">{error}</p>}
      {copy && (
        <div className="space-y-2" data-copy-result>
          <ul className="space-y-1 text-sm text-slate-700 dark:text-gray-200">
            {Object.entries(copy.texts).map(([lang, x]) => (
              <li key={lang}><span className="font-semibold">{lang === "ar" ? t("Arabic") : t("English")}:</span> <bdi dir={lang === "ar" ? "rtl" : "ltr"}>{x.subject || "—"}</bdi></li>
            ))}
          </ul>
          {copy.note && <p className={NOTE}>{t("The AI says:")} <bdi>{copy.note}</bdi></p>}
          {copy.unknownFields.length > 0 && (
            <p className={NOTE} data-copy-unknown>
              {t("These fields can't be filled for {people}: {fields}. Take them out before saving.", {
                people: t(copy.audience === "LEADS" ? "leads" : "customers"), fields: iso(copy.unknownFields.map((f) => `\${${f}}`).join(", ")),
              })}
            </p>
          )}
          {copy.check.length > 0 && (
            <p className={NOTE} data-copy-check>{t("Numbers that aren't in your brief: {numbers}. Check them or take them out.", { numbers: iso(copy.check.join(", ")) })}</p>
          )}
          {copy.warnings.map((w) => <p key={w} className={NOTE}>{t(WARNINGS[w])}</p>)}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={MAIN} disabled={disabled} onClick={put} data-copy-put>{t("Put it in the form")}</button>
            <span className="text-xs text-slate-500 dark:text-gray-400">
              {t("It replaces both languages and sets Used on to {people}. Nothing is saved until you save the template.", { people: t(copy.audience === "LEADS" ? "Leads" : "Customers") })}
              {copy.monthlyLimit != null && ` ${t("{n} of {limit} AI uses this month", { n: copy.usedThisMonth, limit: copy.monthlyLimit })}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
