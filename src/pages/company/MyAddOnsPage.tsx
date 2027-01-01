import React, { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { INPUT, LABEL, groupError } from "../Invoice/consolidation/consolidation";
import { BADGE } from "../../platform/partnersApi";
import { ACTION_WORDS, ADDON_STATUS, Addon, AddonChoices, AddonForm, AddonVersion, EVENT_WORDS, MODULE_WORDS, VERSION_STATUS, addonsApi, ax, byModule } from "../../platform/addonsApi";
import AddonFacts from "./AddonFacts";
import { askConfirm } from "../../Services/dialogs";
import LoadProblem from "../../components/common/LoadProblem";

const EMPTY: AddonForm = { name: "", summary: "", description: "", setup: "", websiteUrl: "", supportEmail: "", webhookUrl: "", permissions: [], events: [] };
const EMAIL = /^[^\s@]+@([A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/;
const flip = (all: string[], one: string) => (all.includes(one) ? all.filter((x) => x !== one) : [...all, one]);

/** Settings → My add-ons (7.3.1 step 3): the programs a partner offers to companies, and their reviews. */
const MyAddOnsPage: React.FC = () => {
  const [addons, setAddons] = useState<Addon[] | null>(null);
  const [failed, setFailed] = useState("");
  const [choices, setChoices] = useState<AddonChoices>({ permissions: [], eventNeeds: {} });
  const [form, setForm] = useState<(AddonForm & { id: number | null; next: number }) | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setAddons(await addonsApi.mine());
      setFailed("");
    } catch (err) {
      // Also: not a partner, or a paused one
      setFailed(groupError(err, "") || ax("The add-ons could not be loaded"));
    }
  }, []);
  useEffect(() => {
    load();
    addonsApi.choices().then(setChoices).catch(() => undefined);
  }, [load]);

  const run = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await what();
      ToasterService.success(ax(done));
      setForm(null);
    } catch (err) {
      ToasterService.error(ax("The add-on could not be saved"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
    await load();
  };
  const edit = (a: Addon) => {
    const v = (a.next ?? a.live) as AddonVersion;
    setForm({ id: a.id, next: a.next ? 0 : v.number + 1, name: v.name, summary: v.summary, description: v.description ?? "", setup: v.setup ?? "", websiteUrl: v.websiteUrl ?? "",
      supportEmail: v.supportEmail, webhookUrl: v.webhookUrl ?? "", permissions: v.permissions, events: v.events });
  };
  const permit = (code: string) => {
    if (!form) return;
    const permissions = flip(form.permissions, code);
    setForm({ ...form, permissions, events: form.events.filter((e) => permissions.includes(choices.eventNeeds[e])) });
  };
  const save = () => {
    if (!form) return;
    const wrong = !form.name.trim() || !form.summary.trim() ? "Name the add-on and say in a line what it does." : !EMAIL.test(form.supportEmail.trim()) ? "Enter the email address for help."
      : form.permissions.length === 0 ? "Choose at least one right." : form.events.length > 0 && !form.webhookUrl.trim() ? "Enter the address the events go to." : null;
    if (wrong) {
      ToasterService.error(ax(wrong));
      return;
    }
    const { name, summary, description, setup, websiteUrl, supportEmail, webhookUrl, permissions, events } = form;
    run(() => addonsApi.save(form.id, { name, summary, description, setup, websiteUrl, supportEmail, webhookUrl: events.length ? webhookUrl : "", permissions, events }), "Draft saved");
  };
  const field = (key: "name" | "summary" | "websiteUrl" | "supportEmail" | "webhookUrl", label: string, more: React.InputHTMLAttributes<HTMLInputElement>) => form && (
    <div>
      <label className={LABEL} htmlFor={`ma-${key}`}>{ax(label)}</label>
      <input id={`ma-${key}`} className={INPUT} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...more} />
    </div>
  );
  const long = (key: "description" | "setup", label: string, maxLength: number) => form && (
    <div>
      <label className={LABEL} htmlFor={`ma-${key}`}>{ax(label)}</label>
      <textarea id={`ma-${key}`} className={INPUT} rows={3} maxLength={maxLength} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </div>
  );
  const events = Object.keys(choices.eventNeeds).filter((e) => form?.permissions.includes(choices.eventNeeds[e]));

  return (
    <>
      <PageMeta title={ax("My add-ons")} description="The programs this partner offers to companies" />
      <PageBreadcrumb pageTitle={ax("My add-ons")} />
      <div className={`${PAGE_BODY} space-y-4`}>
        <div className={`${CARD} flex flex-wrap items-center justify-between gap-3 p-4`}>
          <p className="max-w-3xl text-sm text-slate-600 dark:text-gray-300">{ax("An add-on is a program of yours that companies connect to MyTrade. You say what it needs, MyTrade reviews it, and each company agrees before it gets a key. It works through the API and webhooks; none of your code runs inside MyTrade.")}</p>
          {addons && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ ...EMPTY, id: null, next: 1 })}><Plus className="h-4 w-4" /> {ax("New add-on")}</button>}
        </div>

        {form && (
          <section className={`${CARD} space-y-4 p-4`}>
            <h2 className={CARD_TITLE}>{form.id ? ax("Edit {name}", { name: form.name }) : ax("New add-on")}</h2>
            {form.id && form.next > 1 && <p className="text-xs text-slate-500 dark:text-gray-400">{ax("A change to what companies are offered is a new version: it is reviewed again, and a company that has the add-on keeps the old rights until it agrees.")}</p>}
            <div className="grid gap-3 md:grid-cols-2">
              {field("name", "Name", { maxLength: 60 })}
              {field("summary", "In a line", { maxLength: 300 })}
              {long("description", "What it does, for the companies", 4000)}
              {long("setup", "After installing: where the key and the signing secret go", 2000)}
              {field("websiteUrl", "Website (https)", { dir: "ltr", maxLength: 500, placeholder: "https://" })}
              {field("supportEmail", "Email for help", { type: "email", dir: "ltr", maxLength: 254 })}
            </div>
            <fieldset>
              <legend className={LABEL}>{ax("Rights it needs")}</legend>
              <p className="mb-2 text-xs text-slate-500 dark:text-gray-400">{ax("Ask for as little as you can: the companies read this before they agree.")}</p>
              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                {byModule(choices.permissions).map(([module, actions]) => (
                  <div key={module} className="rounded-lg border border-slate-100 p-3 dark:border-gray-800">
                    <div className="mb-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100">{ax(MODULE_WORDS[module])}</div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {actions.map((a) => (
                        <label key={a} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-gray-200">
                          <input type="checkbox" value={`${module}:${a}`} checked={form.permissions.includes(`${module}:${a}`)} onChange={() => permit(`${module}:${a}`)} /> {ax(ACTION_WORDS[a])}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className={LABEL}>{ax("Events to tell it about")}</legend>
              <p className="mb-2 text-xs text-slate-500 dark:text-gray-400">{ax("An event can be chosen once the add-on may see that module.")}</p>
              <div className="grid gap-x-4 gap-y-1 md:grid-cols-2 xl:grid-cols-3">
                {events.map((e) => (
                  <label key={e} className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-gray-200">
                    <input type="checkbox" value={e} checked={form.events.includes(e)} onChange={() => setForm({ ...form, events: flip(form.events, e) })} />
                    {EVENT_WORDS[e] ? ax(EVENT_WORDS[e]) : <bdi dir="ltr">{e}</bdi>}
                  </label>
                ))}
              </div>
            </fieldset>
            {form.events.length > 0 && field("webhookUrl", "Address the events go to (https)", { dir: "ltr", maxLength: 500, placeholder: "https://" })}
            <div className="flex justify-end gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setForm(null)}>{ax("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{form.next > 1 ? ax("Save as version {number}", { number: form.next }) : ax("Save draft")}</button>
            </div>
          </section>
        )}

        {!addons && failed ? <LoadProblem message={failed} onRetry={load} size="page" card />
          : (!addons || addons.length === 0) && <div className={`${CARD} p-8 text-center text-sm text-slate-400`}>{ax(addons ? "No add-ons yet" : "Loading...")}</div>}
        {(addons ?? []).map((a) => {
          const v = (a.next ?? a.live) as AddonVersion;
          const editable = a.next?.status !== "SUBMITTED";
          return (
            <section key={a.id} className={`${CARD} space-y-3 p-4`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className={CARD_TITLE}>
                    {v.name}
                    {a.live && <span className={`${BADGE} ms-2 ${ADDON_STATUS[a.status].tone}`}>{ax(ADDON_STATUS[a.status].label)}</span>}
                    {a.next && <span className={`${BADGE} ms-2 ${VERSION_STATUS[a.next.status].tone}`}>{ax("Version {number}", { number: a.next.number })}: {ax(VERSION_STATUS[a.next.status].label)}</span>}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-600 dark:text-gray-300">{v.summary}</p>
                  {a.live && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{ax("{count} companies have it", { count: a.installs })}</p>}
                  {a.next?.answer && <p className="mt-1 text-sm font-semibold text-red-600 dark:text-red-300">{ax("MyTrade's answer")}: {a.next.answer}</p>}
                </div>
                <span className="flex flex-wrap gap-2">
                  {a.live && a.status !== "STOPPED" && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => addonsApi.offer(a.id, a.status === "UNLISTED"), "Saved")}>{ax(a.status === "UNLISTED" ? "Offer again" : "Stop offering")}</button>}
                  {a.next && editable && <button type="button" className={SECONDARY_BUTTON} disabled={busy}
                    onClick={async () => await askConfirm(ax("Drop the draft of {name}?", { name: v.name })) && run(() => addonsApi.discard(a.id), "Draft dropped")}>{ax("Drop the draft")}</button>}
                  {editable && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => edit(a)}>{ax(a.next ? "Edit" : "New version")}</button>}
                  {a.next?.status === "DRAFT" && <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={() => run(() => addonsApi.submit(a.id), "Sent to MyTrade")}>{ax("Send for review")}</button>}
                  {!editable && <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => run(() => addonsApi.takeBack(a.id), "Taken back")}>{ax("Take back")}</button>}
                </span>
              </div>
              <AddonFacts version={v} />
            </section>
          );
        })}
      </div>
    </>
  );
};

export default MyAddOnsPage;
