import { useEffect, useState } from "react";
import axios from "axios";
import { Sparkles } from "lucide-react";
import { errorText } from "../access/accessApi";
import { formatMoney } from "../company/format";
import { t } from "../i18n/i18n";

/**
 * ar.short-payment-reasons, the AI part, on Collections → Invoices paid short: a payment's note in the customer's own
 * words read by AI into a reason. The note's words AI relied on are shown only when they are really in it; Use this
 * fills the reason form, which the person saves as always.
 */

const API = "/v1/api/invoice/collections/short-payments";
export interface NoteRead { reason: string | null; reasonLabel: string | null; quote: string | null; amount: number | null; item: string | null; why: string | null; warnings: string[]; usedThisMonth: number | null; monthlyLimit: number | null }

/** Whether Read the note with AI can show: the check is on and AI is set up on the server. */
// eslint-disable-next-line react-refresh/only-export-components
export function useNoteAi(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    axios.get<{ ready: boolean }>(`${API}/ai`, { quiet: true } as object).then(({ data }) => { if (live) setReady(!!data.ready); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return ready;
}

export default function ShortPaymentNoteAi({ invoiceId, currency, reasonName, onUse }: {
  invoiceId: number; currency: string; reasonName: (reason: string) => string; onUse: (read: NoteRead) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<NoteRead | null>(null);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      const { data } = await axios.post<NoteRead>(`${API}/${invoiceId}/read-note`, {}, { quiet: true } as object);
      setRead(data);
    } catch (e) {
      setError(errorText(e, t("The note couldn't be read")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-2 text-xs" data-note-ai={invoiceId}>
      {!read && (
        <button type="button" onClick={ask} disabled={busy} className="inline-flex items-center gap-1 text-cyan-700 hover:underline disabled:opacity-60 dark:text-cyan-300">
          <Sparkles className="h-3.5 w-3.5" />{busy ? t("Reading the note…") : t("Read the payment's note with AI")}
        </button>
      )}
      {error && <p className="mt-1 text-red-700 dark:text-red-300" role="alert">{error}</p>}
      {read && (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-cyan-900 dark:border-cyan-900/50 dark:bg-cyan-950/30 dark:text-cyan-200">
          <p className="flex flex-wrap items-center gap-1 font-semibold">
            <Sparkles className="h-3.5 w-3.5" />
            {read.reason ? <>{t("The note says")}: {reasonName(read.reason)}</> : t("The note gives no reason: ask the customer.")}
          </p>
          {read.quote && <p className="mt-1">“<bdi>{read.quote}</bdi>”</p>}
          {(read.amount != null || read.item) && (
            <p className="mt-1">
              {read.amount != null && <>{t("Amount in the note")}: <bdi dir="ltr">{formatMoney(read.amount, currency)}</bdi></>}
              {read.amount != null && read.item && " · "}
              {read.item && <>{t("Item")}: <bdi>{read.item}</bdi></>}
            </p>
          )}
          {read.why && <p className="mt-1" dir="ltr"><bdi>{read.why}</bdi></p>}
          {read.warnings.map((w) => <p key={w} className="mt-1 text-amber-800 dark:text-amber-300">{w}</p>)}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {read.reason && (
              <button type="button" onClick={() => onUse(read)} className="rounded-full border border-cyan-300 bg-white px-2.5 py-1 hover:bg-cyan-100 dark:border-cyan-800 dark:bg-[#222222]">
                {t("Use this reason")}
              </button>
            )}
            <span className="opacity-70">
              {t("Read by AI from the payment's note; the customer, invoice number, e-mails and account numbers weren't sent. Check before saving.")}
              {read.usedThisMonth != null && ` ${t("AI uses this month")}: ${read.usedThisMonth}${read.monthlyLimit != null ? ` / ${read.monthlyLimit}` : ""}`}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
