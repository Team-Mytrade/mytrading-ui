import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { formatDateTime } from "../../company/format";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { LABEL, groupError } from "../Invoice/consolidation/consolidation";
import { BADGE, REQUEST_STATUS } from "../../platform/partnersApi";
import { AddonInstalled, AddonOffer, addonsApi, ax, rightWords } from "../../platform/addonsApi";
import AddonFacts from "./AddonFacts";
import { askConfirm } from "../../Services/dialogs";
import LoadProblem from "../../components/common/LoadProblem";

const EMPTY = "p-8 text-center text-sm text-slate-400";

/** Something shown once: the key, or the signing secret. */
const Once: React.FC<{ label: string; value: string }> = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      ToasterService.error(ax("Copy it by hand: select it and copy."));
    }
  };
  return (
    <div className="mt-3">
      <span className={LABEL}>{ax(label)}</span>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 break-all rounded-lg bg-white px-3 py-2 font-mono text-sm text-slate-800 dark:bg-[#191919] dark:text-white" dir="ltr">{value}</code>
        <button type="button" className={SECONDARY_BUTTON} onClick={copy}>{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {ax(copied ? "Copied" : "Copy")}</button>
      </div>
    </div>
  );
};

/** Settings → Add-ons (7.3.1 step 3): programs of partners this company can connect, read before it agrees. */
const AddOnsPage: React.FC = () => {
  const [offers, setOffers] = useState<AddonOffer[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [made, setMade] = useState<AddonInstalled | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setOffers(await addonsApi.offers());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (what: () => Promise<AddonInstalled | unknown>, done: string, failure: string) => {
    setBusy(true);
    try {
      const result = await what() as Partial<AddonInstalled> | undefined;
      setMade(result?.apiKey || result?.webhookSecret ? (result as AddonInstalled) : null);
      ToasterService.success(done);
      setOpen(null);
    } catch (err) {
      ToasterService.error(ax(failure), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  const agree = (o: AddonOffer) => o.installed
    ? run(() => addonsApi.update(o.id, o.version.id), ax("The new version is in use"), "The add-on could not be changed")
    : run(() => addonsApi.install(o.id, o.version.id), ax("{name} is installed", { name: o.version.name }), "The add-on could not be installed");
  const newKey = async (o: AddonOffer) => {
    if (!await askConfirm(ax("Make a new key for {name}? The old one stops, and the add-on works again once the new key is entered in it.", { name: o.version.name }))) return;
    run(() => addonsApi.newKey(o.id), ax("The old key no longer works"), "The add-on could not be changed");
  };
  const remove = async (o: AddonOffer) => {
    if (!await askConfirm(ax("Remove {name}? It is told nothing more, and its access ends within 15 minutes. What it already read stays with {partner}.", { name: o.version.name, partner: o.partnerName }), "Remove")) return;
    run(() => addonsApi.remove(o.id), ax("{name} is removed", { name: o.version.name }), "The add-on could not be changed");
  };
  // What the add-on is told now and wasn't before counts too, but the rights are what an administrator grants
  const added = (o: AddonOffer) => o.version.permissions.filter((p) => !o.installed?.agreed.permissions.includes(p));

  return (
    <>
      <PageMeta title={ax("Add-ons")} description="Programs of partners the company can connect" />
      <PageBreadcrumb pageTitle={ax("Add-ons")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
          {ax("Programs of MyTrade's partners that you can connect to your company. MyTrade has reviewed each one, but it runs at the partner and not inside MyTrade. It may do only what is listed here, and nothing once you remove it.")}
        </div>
        {made && (
          <section className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700 dark:bg-amber-950/30">
            <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-200">{ax("Give this to {name} now", { name: made.offer.version.name })}</h2>
            <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{ax("It is shown only this once. Enter it in the add-on's own settings; send it to nobody.")}</p>
            {made.offer.installed?.agreed.setup && <p className="mt-2 whitespace-pre-line text-sm text-slate-800 dark:text-gray-100">{made.offer.installed.agreed.setup}</p>}
            {made.apiKey && <Once key={made.apiKey} label="Key" value={made.apiKey} />}
            {made.webhookSecret && <Once key={made.webhookSecret} label="Signing secret" value={made.webhookSecret} />}
            <div className="mt-3 text-end"><button type="button" className={SECONDARY_BUTTON} onClick={() => setMade(null)}>{ax("Done")}</button></div>
          </section>
        )}
        {!offers && failed ? <LoadProblem message={ax("The add-ons could not be loaded")} onRetry={load} size="page" card />
          : (!offers || offers.length === 0) && <div className={`${CARD} ${EMPTY}`}>{ax(offers ? "No add-ons are offered yet" : "Loading...")}</div>}
        {(offers ?? []).map((o) => {
          const mine = o.installed;
          // The company reads what it agreed to; a new version, or one it doesn't have yet, only in the panel that asks
          const asking = open === o.id && (!mine || mine.updateWaiting);
          return (
            <section key={o.id} className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <h2 className={CARD_TITLE}>
                    {(mine?.agreed ?? o.version).name} <span className="font-normal text-slate-500 dark:text-gray-400">{ax("by {partner}", { partner: o.partnerName })}</span>
                    {mine && <span className={`${BADGE} ms-2 ${REQUEST_STATUS.APPROVED.tone}`}>{ax("Installed")}</span>}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-gray-300">{(mine?.agreed ?? o.version).summary}</p>
                  {mine && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
                      {ax("By {who} on {date}", { who: mine.installedBy ?? "—", date: formatDateTime(`${mine.installedAt}Z`) })}
                      {" · "}{mine.keyLastUsedAt ? ax("Last used {date}", { date: formatDateTime(`${mine.keyLastUsedAt}Z`) }) : ax("Not used yet")}
                      {!o.offered && ` · ${ax("No longer offered to new companies")}`}
                    </p>
                  )}
                  {mine && (!mine.keyActive || mine.webhookActive === false || mine.lastResult === "FAILED") && (
                    <p className="mt-1 text-xs font-semibold text-red-600 dark:text-red-300">
                      {[!mine.keyActive && ax("Its key was revoked"), mine.webhookActive === false && ax("Its calls are paused"), mine.webhookActive && mine.lastResult === "FAILED" && ax("The last call to it failed")].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <span className="flex flex-wrap gap-2">
                  {!mine && <button type="button" className={PRIMARY_BUTTON} aria-expanded={asking} onClick={() => setOpen(asking ? null : o.id)}>{ax("Look and install")}</button>}
                  {mine && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => newKey(o)}>{ax("New key")}</button>}
                  {mine && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => remove(o)}>{ax("Remove")}</button>}
                </span>
              </div>
              {mine?.updateWaiting && !asking && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-gray-800 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>{ax("A new version is waiting for your answer. Until you agree, the add-on may do only what you agreed to before.")}</span>
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setOpen(o.id)}>{ax("Look at the new version")}</button>
                </div>
              )}
              {asking && (
                <div className="space-y-3 border-t border-slate-100 p-4 dark:border-gray-800">
                  <h3 className={CARD_TITLE}>{mine ? `${o.version.name} · ${ax("Version {number}", { number: o.version.number })}` : ax("Install {name}?", { name: o.version.name })}</h3>
                  <p className="text-sm text-slate-700 dark:text-gray-200">{ax("What you agree to: {partner} gets a key that may do this at your company, until you remove the add-on. What it reads is then also at {partner}.", { partner: o.partnerName })}</p>
                  {mine && added(o).length > 0 && <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{ax("New: {rights}", { rights: rightWords(added(o)) })}</p>}
                  <AddonFacts version={o.version} />
                  {o.missing.length > 0 && <p className="text-sm font-semibold text-red-600 dark:text-red-300">{ax("You can't give it: {rights}. Either your company doesn't have the module, or you don't have the right yourself.", { rights: rightWords(o.missing) })}</p>}
                  <div className="flex justify-end gap-2">
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setOpen(null)}>{ax("Close")}</button>
                    <button type="button" className={PRIMARY_BUTTON} disabled={busy || o.missing.length > 0} onClick={() => agree(o)}>{ax(mine ? "Agree" : "Install")}</button>
                  </div>
                </div>
              )}
              {mine && !asking && (
                <details className="border-t border-slate-100 px-4 py-3 dark:border-gray-800">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-700 dark:text-gray-200">{ax("What it may do and its log")}</summary>
                  <div className="mt-3 space-y-3">
                    <AddonFacts version={mine.agreed} />
                    <p className="text-xs text-slate-500 dark:text-gray-400">{ax("Everything it does is in your audit log. Its calls are under Webhooks and its key under API keys.")}</p>
                  </div>
                </details>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
};

export default AddOnsPage;
