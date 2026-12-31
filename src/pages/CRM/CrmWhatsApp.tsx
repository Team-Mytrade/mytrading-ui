import { useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { useUserDirectory } from "../../access/useUserDirectory";

// CRM Settings → WhatsApp (backlog 8.5.4): what a message from a number nobody knows becomes. CRM admins.

const API = "/v1/api/crm/settings/whatsapp";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

interface Setup {
  leads: boolean;
  owner: string | null;
  ownerName: string | null;
}

export default function CrmWhatsApp() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [busy, setBusy] = useState(false);
  const { users } = useUserDirectory();
  useEffect(() => {
    let live = true;
    axios.get<Setup>(API).then((res) => live && setSetup(res.data)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!setup) return null;
  const save = async (change: { leads?: boolean; owner?: string }) => {
    try {
      setBusy(true);
      setSetup((await axios.put<Setup>(API, change)).data);
      ToasterService.success(t("Saved"));
    } catch (err) {
      ToasterService.error(t(apiError(err, "The setting could not be saved")));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section data-crm-whatsapp className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("WhatsApp messages")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("Messages to your company's WhatsApp number are kept with the lead, contact or customer whose number it is, as an interaction. Its owner, or else the CRM admins, are told under the bell.")}
      </p>
      <label className="mt-4 flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
        <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={setup.leads} disabled={busy} onChange={(e) => save({ leads: e.target.checked })} />
        {t("A number nobody knows becomes a new lead")}
      </label>
      {setup.leads && (
        <label className="mt-3 block max-w-sm">
          <span className={LABEL}>{t("Whose new leads")}</span>
          <select className={INPUT} value={setup.owner ?? ""} disabled={busy} onChange={(e) => save({ owner: e.target.value || " " })}>
            <option value="">{t("By the assignment rules, else nobody's")}</option>
            {users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
            {setup.owner && !users.some((u) => u.username === setup.owner) && <option value={setup.owner}>{setup.ownerName ?? setup.owner}</option>}
          </select>
        </label>
      )}
      <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
        {t("The messages come in through the WhatsApp address under Consent & Opt-outs → STOP replies, subscribed to messages.")}
      </p>
    </section>
  );
}
