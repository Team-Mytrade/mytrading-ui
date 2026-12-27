import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowPathIcon, CheckCircleIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { Notice, PHONE_CARD, PHONE_GREEN, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_RED, Sheet } from "../../components/phone/PhoneUi";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { t } from "../../i18n/i18n";
import ApprovalAdvice from "../../smartchecks/ApprovalAdvice";
import CreditHoldAdvice from "../../smartchecks/CreditHoldAdvice";
import LeaveCover from "../../smartchecks/LeaveCover";
import { ApprovalCard, ApprovalQueue, approvalQueues } from "./approvalQueues";

interface Loaded { cards: ApprovalCard[]; failed: boolean; loading: boolean }

/**
 * Everything waiting for this person's decision, on one page that fits a phone (backlog 9.1.3 step 3). Decisions go
 * through the same calls as on each thing's own page; what needs more than yes or no is opened there.
 */
export default function Approvals() {
  const { access, user } = useContext(AuthContext);
  const userId = String(user?.userId || user?.id || "");
  const queues = useMemo(
    () => (access.superAdmin && !getSelectedTenant() ? [] : approvalQueues(access, userId)),
    [access, userId],
  );
  const [loaded, setLoaded] = useState<Record<string, Loaded>>({});
  const [open, setOpen] = useState<{ queue: ApprovalQueue; card: ApprovalCard } | null>(null);

  const load = useCallback(async (queue: ApprovalQueue) => {
    setLoaded((all) => ({ ...all, [queue.key]: { cards: all[queue.key]?.cards ?? [], failed: false, loading: true } }));
    try {
      // One's own last: they wait for someone else
      const cards = (await queue.load()).sort((a, b) => Number(!!a.mine) - Number(!!b.mine));
      setLoaded((all) => ({ ...all, [queue.key]: { cards, failed: false, loading: false } }));
    } catch {
      // What was there before isn't kept: it may have been decided since
      setLoaded((all) => ({ ...all, [queue.key]: { cards: [], failed: true, loading: false } }));
    }
  }, []);
  const loadAll = useCallback(() => { queues.forEach((queue) => void load(queue)); }, [queues, load]);
  useEffect(loadAll, [loadAll]);

  const loading = queues.some((q) => loaded[q.key]?.loading ?? true);
  const failed = queues.filter((q) => loaded[q.key]?.failed);
  const waiting = queues.filter((q) => (loaded[q.key]?.cards.length ?? 0) > 0);

  return (
    <>
      <PageMeta title={t("Approvals")} description="Everything waiting for your decision" />
      <PageBreadcrumb pageTitle="Approvals" />
      <div className="mx-auto max-w-3xl space-y-4 pb-16">
        <div className="flex items-center justify-between gap-3 px-1">
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {loading ? t("Checking…") : t("{count} waiting for your decision", { count: waiting.reduce((n, q) => n + loaded[q.key].cards.filter((c) => !c.mine).length, 0) })}
          </p>
          <button type="button" onClick={loadAll} disabled={loading} title={t("Check again")} aria-label={t("Check again")}
            className="rounded-lg p-2 text-slate-500 hover:bg-white disabled:opacity-50 dark:hover:bg-gray-800">
            <ArrowPathIcon className={`h-5 w-5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {queues.length === 0 && (
          <Notice tone="slate">
            {access.superAdmin ? t("Choose a company first.") : t("Your role doesn't approve anything. Ask your administrator if it should.")}
          </Notice>
        )}
        {failed.length > 0 && (
          <Notice tone="red">
            {t("These couldn't be read, so something may be waiting there:")} {failed.map((q) => t(q.label)).join(", ")}
          </Notice>
        )}
        {queues.length > 0 && !loading && failed.length === 0 && waiting.length === 0 && (
          <div className={`${PHONE_CARD} flex flex-col items-center gap-2 py-10 text-center`}>
            <CheckCircleIcon className="h-10 w-10 text-emerald-500" />
            <p className="text-sm text-slate-600 dark:text-gray-300">{t("Nothing is waiting for you.")}</p>
          </div>
        )}

        {waiting.map((queue) => (
          <section key={queue.key} aria-label={t(queue.label)}>
            <div className="mb-2 flex items-center justify-between px-1">
              <h2 className="text-sm font-semibold text-slate-800 dark:text-gray-100">
                {t(queue.label)} <span className="font-normal text-slate-500">· {loaded[queue.key].cards.length}</span>
              </h2>
              <Link to={queue.page} className="text-xs font-medium text-cyan-700 hover:underline dark:text-cyan-400">{t("Open the page")}</Link>
            </div>
            <ul className="space-y-2">
              {loaded[queue.key].cards.map((card) => (
                <li key={card.id}>
                  <button type="button" onClick={() => setOpen({ queue, card })} className={`${PHONE_CARD} flex w-full items-center gap-3 text-start`}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-800 dark:text-gray-100">{card.title}</span>
                      {card.who && <span className="block truncate text-sm text-slate-600 dark:text-gray-300">{card.who}</span>}
                      {card.mine && <span className="block text-xs font-medium text-amber-700 dark:text-amber-400">{t("Yours: someone else decides it")}</span>}
                      {card.details[0] && <span className="block truncate text-xs text-slate-500">{card.details[0]}</span>}
                    </span>
                    {card.amount && <span className="shrink-0 text-sm font-semibold text-slate-800 dark:text-gray-100">{card.amount}</span>}
                    <ChevronRightIcon className="h-5 w-5 shrink-0 text-slate-400 rtl:rotate-180" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {open && (
        <Decision key={`${open.queue.key}-${open.card.id}`} queue={open.queue} card={open.card}
          onClose={() => setOpen(null)} onDone={() => { setOpen(null); void load(open.queue); }} />
      )}
    </>
  );
}

function Decision({ queue, card, onClose, onDone }: { queue: ApprovalQueue; card: ApprovalCard; onClose: () => void; onDone: () => void }) {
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
      <ul className="mt-3 space-y-1 text-sm text-slate-700 dark:text-gray-200">
        {card.details.map((line, i) => <li key={i}>{line}</li>)}
      </ul>
      {queue.advice && !card.mine && <div className="mt-3 space-y-3"><ApprovalAdvice kind={queue.advice} id={card.id} />{queue.advice === "leave" && <LeaveCover id={card.id} />}{queue.advice === "credit" && <CreditHoldAdvice id={card.id} />}</div>}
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
