import { useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { fieldErrorOf } from "./crmShared";

// CRM Settings → Quotation follow-up (backlog 8.5.8): a task, and a message if wanted, for a quotation sent some days
// ago without an answer. CRM admins.

const API = "/v1/api/crm/settings/quotation-follow-up";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

interface Template {
  id: number;
  name: string;
  kind: "EMAIL" | "WHATSAPP";
  languages: string[] | null;
}

interface Setup {
  days: number;
  since: string | null;
  templateId: number | null;
  templateName: string | null;
  language: string | null;
  templates: Template[];
  templatesKnown: boolean;
  whatsApp: boolean;
}

const LANGUAGES: Record<string, string> = { en: "English", ar: "Arabic" };

export default function CrmQuotationFollowUp() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [days, setDays] = useState("0");
  const [templateId, setTemplateId] = useState(0);
  const [language, setLanguage] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (s: Setup) => {
    setSetup(s);
    setDays(String(s.days));
    setTemplateId(s.templateId ?? 0);
    setLanguage(s.language ?? "");
  };
  useEffect(() => {
    let live = true;
    axios.get<Setup>(API).then((res) => live && res.data && Array.isArray(res.data.templates) && show(res.data)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!setup) return null;

  const value = Number(days);
  const valid = days.trim() !== "" && Number.isInteger(value) && value >= 0 && value <= 365;
  const template = setup.templates.find((x) => x.id === templateId);
  const languages = template?.languages ?? [];
  const messageChanged = templateId !== (setup.templateId ?? 0) || language !== (setup.language ?? "");
  const changed = value !== setup.days || messageChanged;

  const save = async () => {
    try {
      setBusy(true);
      const res = await axios.put<Setup>(API, { days: value, ...(messageChanged ? { templateId, language } : {}) });
      show(res.data);
      ToasterService.success(t(value === 0 ? "Quotation follow-up is off" : "Quotation follow-up saved"));
    } catch (err) {
      const message = apiError(err, "The setting could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-quotation-follow-up className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Quotation follow-up")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("A quotation sent and not answered gets a task on its customer, for its sales person, else the deal's owner, else whoever made it. Once for each quotation.")}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className={LABEL}>{t("Days after it was sent")}</span>
          <input type="number" min={0} max={365} className={`w-32 ${INPUT}`} value={days} disabled={busy} onChange={(e) => setDays(e.target.value)} data-days />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Also send the customer")}</span>
          <select className={`w-72 ${INPUT}`} value={templateId} disabled={busy || (!setup.templatesKnown && !setup.templateId)} data-template
            onChange={(e) => {
              setTemplateId(Number(e.target.value));
              setLanguage("");
            }}>
            <option value={0}>{t("No message")}</option>
            {setup.templateId && !setup.templates.some((x) => x.id === setup.templateId) && <option value={setup.templateId}>{setup.templateName ?? setup.templateId}</option>}
            {setup.templates.map((x) => <option key={x.id} value={x.id}>{x.name} ({t(x.kind === "EMAIL" ? "Email" : "WhatsApp")})</option>)}
          </select>
        </label>
        {languages.length > 1 && (
          <label className="block">
            <span className={LABEL}>{t("Language")}</span>
            <select className={`w-40 ${INPUT}`} value={language} disabled={busy} onChange={(e) => setLanguage(e.target.value)}>
              <option value="">{t("The company's language")}</option>
              {languages.map((l) => <option key={l} value={l}>{t(LANGUAGES[l] ?? l)}</option>)}
            </select>
          </label>
        )}
        <button type="button" disabled={!valid || busy || !changed} onClick={save}
          className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
          {t(busy ? "Saving…" : "Save")}
        </button>
      </div>
      {!valid && <p className="mt-1 text-xs text-rose-600">{t("Enter 0 to 365 days")}</p>}
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {t("0 turns it off. Quotations already due when you switch it on are left alone, and so are those past their validity date. When a quotation is accepted, rejected or converted, its open task is cancelled.")}
      </p>
      {templateId > 0 && (
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {t("The message goes to the customer's main contact, else the customer, and never to someone who said no. The task says whether it was sent.")}
          {template?.kind === "WHATSAPP" && !setup.whatsApp && (
            <span className="block text-amber-700 dark:text-amber-400">{t("The company's WhatsApp number isn't connected: the message is skipped until it is.")}</span>
          )}
        </p>
      )}
      {!setup.templatesKnown && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{t("The templates could not be read just now.")}</p>}
      {setup.templatesKnown && setup.templates.length === 0 && (
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{t("To send a message, add an email or approved WhatsApp template for customers in Message templates.")}</p>
      )}
    </section>
  );
}
