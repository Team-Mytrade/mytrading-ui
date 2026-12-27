import React, { useCallback, useEffect, useState } from "react";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, groupError } from "../Invoice/consolidation/consolidation";
import { BADGE } from "../../platform/partnersApi";
import { ADDON_STATUS, Addon, AddonVersion, VERSION_STATUS, addonsApi, ax, rightWords } from "../../platform/addonsApi";
import AddonFacts from "../company/AddonFacts";
import { askConfirm } from "../../Services/dialogs";

/** Platform → Partners: the partners' add-ons to review, and those companies use, which the platform can stop everywhere. */
const PartnerAddons: React.FC = () => {
  const [addons, setAddons] = useState<Addon[] | null>(null);
  const [open, setOpen] = useState<{ id: number; answer: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => addonsApi.all().then(setAddons).catch((err) => {
    setAddons((before) => before ?? []);
    ToasterService.error(ax("The add-ons could not be loaded"), groupError(err, ""));
  }), []);
  useEffect(() => { load(); }, [load]);

  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      ToasterService.success(ax(done));
      setOpen(null);
    } catch (err) {
      ToasterService.error(ax("The add-on could not be answered"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  const refuse = (a: Addon, v: AddonVersion, answer: string) => {
    if (!answer) return ToasterService.error(ax("Tell the partner why."));
    run(() => addonsApi.refuse(a.id, v.id, answer), "Add-on refused");
  };
  const stop = async (a: Addon, name: string, answer: string) => {
    if (!answer) return ToasterService.error(ax("Say why."));
    if (!await askConfirm(ax("Stop {name}? It is removed from {count} companies at once, and its access ends within 15 minutes.", { name, count: a.installs }))) return;
    run(() => addonsApi.stop(a.id, answer), "Add-on stopped");
  };

  return (
    <section className={CARD}>
      <div className="border-b border-slate-100 px-4 py-3 dark:border-gray-800">
        <h2 className={CARD_TITLE}>{ax("Add-ons of partners")}</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-gray-400">{ax("Read what each one may do before you approve it: companies trust your review. A new version changes nothing at a company until it agrees.")}</p>
      </div>
      {(!addons || addons.length === 0) && <p className="px-3 py-8 text-center text-sm text-slate-400">{ax(addons ? "No add-ons to review" : "Loading...")}</p>}
      {(addons ?? []).map((a) => {
        const review = a.next?.status === "SUBMITTED";
        const v = (review || !a.live ? a.next : a.live) as AddonVersion;
        const more = review && a.live ? v.permissions.filter((p) => !a.live!.permissions.includes(p)) : [];
        const shown = open?.id === a.id ? open : null;
        const running = !!a.live && a.status !== "STOPPED";
        return (
          <div key={a.id} className="border-b border-slate-100 p-4 last:border-b-0 dark:border-gray-800">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className={CARD_TITLE}>
                  {v.name} <span className="font-normal text-slate-500 dark:text-gray-400">{ax("by {partner}", { partner: a.partnerName })}</span>
                  {a.live && <span className={`${BADGE} ms-2 ${ADDON_STATUS[a.status].tone}`}>{ax(ADDON_STATUS[a.status].label)}</span>}
                  {a.next && a.next.status !== "DRAFT" && <span className={`${BADGE} ms-2 ${VERSION_STATUS[a.next.status].tone}`}>{ax("Version {number}", { number: a.next.number })}: {ax(VERSION_STATUS[a.next.status].label)}</span>}
                </h3>
                <p className="mt-0.5 text-sm text-slate-600 dark:text-gray-300">{v.summary}</p>
                {a.live && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{ax("{count} companies have it", { count: a.installs })}</p>}
              </div>
              <button type="button" className={review ? PRIMARY_BUTTON : SECONDARY_BUTTON} aria-expanded={!!shown} onClick={() => setOpen(shown ? null : { id: a.id, answer: "" })}>{ax(shown ? "Close" : review ? "Review" : "Show")}</button>
            </div>
            {shown && (
              <div className="mt-3 space-y-3">
                {more.length > 0 && <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{ax("New: {rights}", { rights: rightWords(more) })}</p>}
                <AddonFacts version={v} />
                {(review || running) && (
                  <div>
                    <label className={LABEL} htmlFor={`ad-${a.id}`}>{ax(review ? "Answer to the partner" : "Why? The partner and the companies read it")}</label>
                    <input id={`ad-${a.id}`} className={INPUT} maxLength={500} placeholder={review ? ax("Needed when you refuse") : undefined} value={shown.answer} onChange={(e) => setOpen({ ...shown, answer: e.target.value })} />
                  </div>
                )}
                <div className="flex flex-wrap justify-end gap-2">
                  {running && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => stop(a, a.live!.name, shown.answer.trim())}>{ax("Stop everywhere")}</button>}
                  {review && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => refuse(a, v, shown.answer.trim())}>{ax("Refuse")}</button>}
                  {review && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => run(() => addonsApi.approve(a.id, v.id, shown.answer.trim()), "Add-on approved")}>{ax("Approve")}</button>}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
};

export default PartnerAddons;
