import { useEffect, useState } from "react";
import axios from "axios";
import { MessageCircle } from "lucide-react";
import { ToasterService } from "../../Services/ToasterService";
import { errorText } from "../../access/accessApi";
import { CARD, CARD_TITLE, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { ADD_BUTTON_COLORS } from "../../components/common/AddButton";
import { t } from "../../i18n/i18n";

const API = "/v1/api/user/staff-whatsapp/me";

interface Status {
  mobile: string | null;
  proven: boolean;
  provenAt: string | null;
  // null: the notification service couldn't say just now
  companyOn: boolean | null;
  codeWaiting: boolean;
  textsOff: boolean;
}

const CODE_INPUT =
  "w-36 rounded-lg border border-slate-200 bg-white px-3 py-2 text-center text-sm tracking-[0.25em] text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const HINT = "text-xs text-slate-500 dark:text-gray-400";

/**
 * Staff WhatsApp (LEAD-8): the signed-in person proves the mobile on their user with a 6-digit code sent by WhatsApp;
 * then their alerts and the morning summary also come to their own WhatsApp (when the company switched it on).
 */
export default function StaffWhatsAppCard() {
  const [status, setStatus] = useState<Status | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => axios.get<Status>(API).then((r) => setStatus(r.data)).catch(() => setStatus(null));
  useEffect(() => {
    load();
  }, []);

  const run = async (work: () => Promise<void>, failed: string) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      ToasterService.error(errorText(err, t(failed)));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const send = () => run(async () => {
    const res = await axios.post<Status>(`${API}/code`);
    setStatus(res.data);
    setCode("");
    ToasterService.success(t("Code sent to your WhatsApp."));
  }, "The code couldn't be sent.");

  const confirm = () => run(async () => {
    const res = await axios.post<Status>(`${API}/confirm`, { code });
    setStatus(res.data);
    setCode("");
    ToasterService.success(t("Your WhatsApp is set up."));
  }, "That code doesn't match.");

  const turnOff = () => run(async () => {
    const res = await axios.delete<Status>(API);
    setStatus(res.data);
    ToasterService.success(t("Staff WhatsApp is off for you."));
  }, "Could not turn it off.");

  if (!status) return null;

  return (
    <section className={`${CARD} p-4`}>
      <h3 className={`${CARD_TITLE} mb-2 flex items-center gap-2`}>
        <MessageCircle className="h-4 w-4 text-cyan-600" aria-hidden="true" />
        {t("My WhatsApp")}
      </h3>
      <p className={HINT}>
        {t("Your alerts and the morning summary on your own WhatsApp, each with a link that opens the record after you sign in. Nothing is sent from 21:00 to 07:00 unless it is urgent.")}
      </p>

      <div className="mt-3 text-sm text-slate-700 dark:text-gray-300">
        <span className="text-slate-500 dark:text-gray-400">{t("Mobile on your user")}: </span>
        <span dir="ltr">{status.mobile ?? "—"}</span>
        {status.proven && (
          <span className="ms-2 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
            {t("Proven")}
          </span>
        )}
      </div>

      {status.companyOn === false && (
        <p className={`${HINT} mt-2`}>{t("Your company hasn't switched Staff WhatsApp on yet.")}</p>
      )}
      {status.companyOn === null && (
        <p className={`${HINT} mt-2`}>{t("Couldn't check your company's WhatsApp just now.")}</p>
      )}
      {!status.mobile && (
        <p className={`${HINT} mt-2`}>{t("There is no mobile number on your user. Ask your administrator to add it (Users).")}</p>
      )}
      {status.textsOff && status.proven && (
        <p className={`${HINT} mt-2`}>{t("You turned SMS and WhatsApp alerts off above, so nothing is sent until you turn them back on.")}</p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!status.proven && status.mobile && status.companyOn && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={send}>
            {status.codeWaiting ? t("Send a new code") : t("Send me a code")}
          </button>
        )}
        {!status.proven && status.codeWaiting && (
          <>
            <label htmlFor="staff-whatsapp-code" className="sr-only">{t("Code")}</label>
            <input id="staff-whatsapp-code" className={CODE_INPUT} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="000000" dir="ltr" />
            <button type="button" className={`${SECONDARY_BUTTON} ${ADD_BUTTON_COLORS}`}
              disabled={busy || code.length !== 6} onClick={confirm}>
              {t("Confirm")}
            </button>
          </>
        )}
        {status.proven && (
          <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={turnOff}>
            {t("Turn off")}
          </button>
        )}
      </div>
    </section>
  );
}
