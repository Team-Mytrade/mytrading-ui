import { useEffect, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../Services/ToasterService";
import { t } from "../../i18n/i18n";
import { apiError } from "../../utils/apiError";
import { useUserDirectory } from "../../access/useUserDirectory";
import { fieldErrorOf } from "./crmShared";

// CRM Settings → Service tickets (backlog 8.5.7, step 2): who gets the tickets customers open themselves, from a mailbox
// that opens tickets or on the customer portal. Nobody: the CRM admins are told and one of them gives it to someone.
// CRM admins.

const API = "/v1/api/crm/settings/tickets";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";
const INPUT =
  "h-9 rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-800 outline-none focus:border-cyan-500 disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-white";

interface Setup { owner: string | null; ownerName: string | null }

export default function CrmTicketSettings() {
  const { users } = useUserDirectory();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);

  const show = (s: Setup) => {
    setSetup(s);
    setOwner(s.owner ?? "");
  };
  useEffect(() => {
    let live = true;
    axios.get<Setup>(API).then((res) => live && res.data && show(res.data)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  if (!setup) return null;

  const save = async () => {
    try {
      setBusy(true);
      const res = await axios.put<Setup>(API, { owner });
      show(res.data);
      ToasterService.success(t("Service ticket setting saved"));
    } catch (err) {
      const message = apiError(err, "The setting could not be saved");
      ToasterService.error(t(Object.values(fieldErrorOf(message))[0] || message));
    } finally {
      setBusy(false);
    }
  };
  const gone = setup.owner && !users.some((u) => u.username === setup.owner);

  return (
    <section data-ticket-settings className="break-inside-avoid rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-white/[0.03]">
      <h2 className="text-base font-semibold text-gray-900 dark:text-white">{t("Service tickets")}</h2>
      <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
        {t("Tickets customers open themselves, by mail to a mailbox that opens tickets or on the customer portal, go to this person. With nobody chosen, the CRM admins are told and one of them gives the ticket to someone.")}
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="block">
          <span className={LABEL}>{t("Customers' tickets go to")}</span>
          <select className={`w-72 ${INPUT}`} value={owner} disabled={busy} onChange={(e) => setOwner(e.target.value)} data-ticket-owner>
            <option value="">{t("Nobody: tell the CRM admins")}</option>
            {gone && <option value={setup.owner ?? ""}>{setup.ownerName || setup.owner}</option>}
            {users.map((u) => <option key={u.username} value={u.username}>{u.fullName || u.username}</option>)}
          </select>
        </label>
        <button type="button" disabled={busy || owner === (setup.owner ?? "")} onClick={save}
          className="h-9 rounded-lg bg-cyan-600 px-4 text-xs font-semibold text-white shadow-sm hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50">
          {t(busy ? "Saving…" : "Save")}
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
        {t("When a customer writes on a ticket, by email, WhatsApp or on the portal, the person it is assigned to gets an alert until someone answers them.")}
      </p>
    </section>
  );
}
