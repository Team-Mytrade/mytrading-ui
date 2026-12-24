import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE } from "../Payroll/hrmsUi";
import { t } from "../../i18n/i18n";

/*
 * Company Settings: which services outside MyTrade the company allows (data residency step 3). Switched off, nothing of
 * the company is sent to it, whatever is set up. AI has its own switch. Hidden without USERS:ADMIN.
 */

interface OutsideService { service: string; allowed: boolean; changedBy: string | null; changedAt: string | null }

const URL = "/v1/api/user/company/outside-services";
const LABELS: Record<string, string> = {
  SMS: "Text messages (SMS)",
  WHATSAPP: "WhatsApp messages",
  TEAM_CHAT: "Slack and Microsoft Teams",
  PUSH: "Phone and browser notifications",
  WEBHOOKS: "Webhooks to your own systems",
  PAYMENTS: "Online payment gateways",
  CARD_TERMINALS: "Card terminals at the till",
  BANK_FEEDS: "Live bank feeds",
  STORES: "Online stores and marketplaces",
  AD_LEADS: "Leads from ads and IndiaMART",
};

export default function OutsideServices({ editable }: { editable: boolean }) {
  const [list, setList] = useState<OutsideService[] | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get<OutsideService[]>(URL).then((r) => setList(r.data)).catch(() => setList(null));
  }, []);

  const change = async (service: string, allowed: boolean) => {
    setSaving(true);
    try {
      setList((await axios.put<OutsideService[]>(URL, { service, allowed })).data);
    } catch (err) {
      ToasterService.error(errorText(err, t("Could not change the outside service.")));
    } finally {
      setSaving(false);
    }
  };

  if (!Array.isArray(list)) return null;
  return (
    <section className={`${CARD} p-4`}>
      <h3 className={`${CARD_TITLE} mb-3 flex items-center gap-1.5`}><Share2 className="h-4 w-4 text-cyan-600" />{t("Outside services")}</h3>
      <div className="space-y-2">
        {list.map((s) => (
          <label key={s.service} className="flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
            <input type="checkbox" className="mt-1" checked={s.allowed} disabled={!editable || saving}
              onChange={(e) => change(s.service, e.target.checked)} />
            <span>
              {t(LABELS[s.service] ?? s.service)}
              {!s.allowed && s.changedBy && (
                <span className="block text-[11px] text-slate-500 dark:text-gray-400">{t("changed by {name}", { name: s.changedBy })}</span>
              )}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500 dark:text-gray-400">
        {t("Untick one and nothing of your company is sent to it any more, even if it is set up. It takes up to a minute. Email and government tax portals are always used.")}
      </p>
    </section>
  );
}
