import { useState } from "react";
import axios from "axios";
import { Notice, PHONE_GREEN, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_RED, Sheet } from "../../components/phone/PhoneUi";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";
import CountExplain from "../../smartchecks/CountExplain";
import CreditHoldAdvice from "../../smartchecks/CreditHoldAdvice";
import LeaveCover from "../../smartchecks/LeaveCover";
import type { ApprovalCard, ApprovalQueue } from "./approvalQueues";

/** One thing to decide, with what to know first; opened from Approvals and from the home page's "What needs me today". */
export default function Decision({ queue, card, onClose, onDone }: { queue: ApprovalQueue; card: ApprovalCard; onClose: () => void; onDone: () => void }) {
  const [remarks, setRemarks] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const rule = rejecting ? queue.rejectReason : queue.approveReason;
  const label = t(rejecting ? "Reject" : queue.approveLabel ?? "Approve");
  const decide = async () => {
    if (busy) return;
    if (rule === "required" && !remarks.trim()) return setProblem(t("Give a reason."));
    setBusy(true);
    setProblem(null);
    try {
      await (rejecting ? queue.reject!(card, remarks.trim()) : queue.approve(card, remarks.trim()));
      ToasterService.success(`${card.title}: ${t(rejecting ? "rejected" : "approved")}`);
      onDone();
    } catch (error) {
      // No answer: it may have gone through, so the list is read again rather than offering to send it twice
      if (axios.isAxiosError(error) && !error.response) {
        ToasterService.error(t("No answer came back. The list is checked again: if it's gone from there, it went through."));
        onDone();
      } else {
        setProblem(apiError(error, t("The decision could not be saved")));
        setBusy(false);
      }
    }
  };

  return (
    <Sheet title={card.title} onClose={() => { if (!busy) onClose(); }}>
      {(card.who || card.amount) && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-slate-600 dark:text-gray-300">{card.who}</span>
          <span className="text-lg font-semibold">{card.amount}</span>
        </div>
      )}
<<<<<<< Updated upstream
      <ul className="mt-3 space-y-1 text-sm text-slate-700 dark:text-gray-200">
        {card.details.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
      {queue.advice && !card.mine && <div className="mt-3 space-y-3"><ApprovalAdvice kind={queue.advice} id={card.id} />{queue.advice === "leave" && <LeaveCover id={card.id} />}{queue.advice === "credit" && <CreditHoldAdvice id={card.id} />}</div>}
=======
      {card.details.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 px-4 text-sm text-slate-700 dark:divide-gray-800 dark:border-gray-700 dark:text-gray-200">
          {card.details.map((line, i) => <li key={i} className="break-words py-2">{line}</li>)}
        </ul>
      )}
      {queue.advice && !card.mine && <div className="mt-3 space-y-3"><ApprovalAdvice kind={queue.advice} id={card.id} about={card.amount ? [card.amount, ...card.details] : card.details} />{queue.advice === "leave" && <LeaveCover id={card.id} />}{queue.advice === "credit" && <CreditHoldAdvice id={card.id} onSplit={onDone} />}</div>}
>>>>>>> Stashed changes
      {card.countList != null && !card.mine && <div className="mt-3"><CountExplain listId={card.countList} itemId={card.id} version="approvals" /></div>}
      {problem && <div className="mt-3"><Notice tone="red">{problem}</Notice></div>}
      {card.mine ? (
        <div className="mt-4"><Notice tone="amber">{t("This one is yours, so someone else must decide it.")}</Notice></div>
      ) : (
        <>
          {rule !== "none" && (
            <div className="mt-4">
              <label className={PHONE_LABEL} htmlFor="approval-remarks">{rule === "required" ? `${t("Reason")} *` : t("Remarks (optional)")}</label>
              <textarea id="approval-remarks" rows={2} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} className={PHONE_INPUT} />
            </div>
          )}
          {rejecting && rule === "none" && <p className="mt-4 text-sm text-slate-600 dark:text-gray-300">{t("Reject it?")}</p>}
          <div className={`mt-4 grid gap-3 ${queue.reject ? "grid-cols-2" : ""}`}>
            {rejecting ? (
              <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={() => { setRejecting(false); setProblem(null); }}>{t("Back")}</button>
            ) : queue.reject ? (
              <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={() => { setRejecting(true); setProblem(null); }}>{t("Reject")}</button>
            ) : null}
            <button type="button" className={rejecting ? PHONE_RED : PHONE_GREEN} disabled={busy} onClick={decide}>{busy ? t("Saving…") : label}</button>
          </div>
        </>
      )}
    </Sheet>
  );
}
