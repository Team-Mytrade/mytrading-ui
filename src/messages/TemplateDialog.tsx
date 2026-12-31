import { useLayoutEffect, useRef, useState } from "react";
import axios from "axios";
import { ToasterService } from "../Services/ToasterService";
import { t } from "../i18n/i18n";
import { apiError } from "../utils/apiError";
import {
  KINDS, KIND_LABELS, MergeField, MessageKind, MessagePurpose, MessageRecord, MessageTemplate, MetaState, PURPOSE_LABELS, RECORDS, RECORD_LABELS, TEMPLATES_API, TemplateText,
  insertAt, isArabic, languageName, metaProblem, said, variableName, withExamples,
} from "./messagesApi";
import { Bubble, INPUT, LABEL, MAIN, MessageFrame, NOTE, QUIET } from "./messageUi";
import CampaignCopy from "./CampaignCopy";

// Adding and changing a message template (backlog 8.5.3)

const LANGUAGES = ["en", "ar"];
type Box = HTMLInputElement | HTMLTextAreaElement;

export default function TemplateDialog({ template, fields, meta, onClose, onSaved }: {
  template: MessageTemplate | null; fields: MergeField[]; meta: MetaState | null; onClose: () => void; onSaved: () => void;
}) {
  const [kind, setKind] = useState<MessageKind>(template?.kind ?? "EMAIL");
  const [name, setName] = useState(template?.name ?? "");
  const [purpose, setPurpose] = useState<MessagePurpose>(template?.purpose ?? "BUSINESS");
  const [usedFor, setUsedFor] = useState<MessageRecord[]>(template?.usedFor ?? RECORDS);
  const [active, setActive] = useState(template?.active ?? true);
  const [texts, setTexts] = useState<Record<string, TemplateText>>(template?.texts ?? {});
  const [metaName, setMetaName] = useState(template?.metaName ?? "");
  const [language, setLanguage] = useState(() => (template && !template.texts.en && template.texts.ar ? "ar" : "en"));
  const [busy, setBusy] = useState(false);

  const whatsApp = kind === "WHATSAPP";
  const email = kind === "EMAIL";
  const known = fields.filter((f) => usedFor.every((r) => f.records.includes(r)));
  // Where the last field was typed into: a click on a button takes the focus away
  const last = useRef<{ box: Box; put: (text: string) => void } | null>(null);
  const into = (put: (text: string) => void) => ({ onFocus: (e: React.FocusEvent<Box>) => { last.current = { box: e.currentTarget, put }; } });
  // Where the caret goes once the text with the field is shown
  const caret = useRef<{ box: Box; at: number } | null>(null);
  useLayoutEffect(() => {
    const put = caret.current;
    caret.current = null;
    if (put && put.box.isConnected) {
      put.box.focus();
      put.box.setSelectionRange(put.at, put.at);
    }
  });
  const insert = (key: string) => {
    const at = last.current;
    if (!at || !at.box.isConnected) return;
    const next = insertAt(at.box.value, at.box.selectionStart ?? at.box.value.length, at.box.selectionEnd ?? at.box.value.length, `\${${key}}`);
    caret.current = { box: at.box, at: next.caret };
    at.put(next.text);
  };
  const write = (lang: string, part: Partial<TemplateText>) => setTexts((all) => ({ ...all, [lang]: { ...all[lang], ...part } }));
  const value = (lang: string, key: string) => texts[lang]?.variables?.[key] ?? "";
  const setValue = (lang: string, key: string, text: string) => setTexts((all) => ({ ...all, [lang]: { ...all[lang], variables: { ...all[lang]?.variables, [key]: text } } }));

  // WhatsApp: one line a name; those that are gone or can't be used only when this template already uses them
  const all = meta?.templates ?? [];
  const names = [...new Set(all.filter((m) => (!m.gone && !m.problem) || m.name === template?.metaName).map((m) => m.name))];
  const versions = all.filter((m) => m.name === metaName && ((!m.gone && !m.problem) || texts[m.language]));
  const forced = whatsApp && versions.some((m) => texts[m.language] && m.category !== "UTILITY");

  const ready = name.trim() !== "" && usedFor.length > 0 && (whatsApp
    ? Object.keys(texts).some((l) => versions.some((m) => m.language === l))
    : LANGUAGES.some((l) => (texts[l]?.body ?? "").trim() !== "" && (!email || (texts[l]?.subject ?? "").trim() !== "")));
  const save = async () => {
    const kept = Object.fromEntries(Object.entries(texts).filter(([l]) => (whatsApp ? versions.some((m) => m.language === l) : LANGUAGES.includes(l))));
    const draft = { name, kind, purpose, usedFor, metaName: whatsApp ? metaName : null, texts: kept, active, version: template?.version ?? null };
    try {
      setBusy(true);
      if (template) await axios.put(`${TEMPLATES_API}/${template.id}`, draft);
      else await axios.post(TEMPLATES_API, draft);
      ToasterService.success(t("Template saved"));
      onSaved();
    } catch (err) {
      ToasterService.error(t(apiError(err, "The template could not be saved")));
    } finally {
      setBusy(false);
    }
  };

  const fieldButtons = (
    <div className="flex flex-wrap items-center gap-1" data-fields>
      <span className="text-xs text-slate-500">{t("Put in:")}</span>
      {known.map((f) => (
        <button key={f.key} type="button" disabled={busy} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(f.key)}
          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 hover:bg-cyan-100 hover:text-cyan-800 dark:bg-white/10 dark:text-gray-200">{t(f.label)}</button>
      ))}
    </div>
  );

  return (
    <MessageFrame id="template-title" wide title={t(template ? "Change template" : "Add template")} subtitle={template?.name} onClose={onClose} footer={(
      <>
        <button type="button" className={QUIET} disabled={busy} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={MAIN} disabled={busy || !ready} onClick={save}>{t(busy ? "Saving…" : "Save")}</button>
      </>
    )}>
      {!template && (
        <fieldset>
          <legend className={LABEL}>{t("What is it for?")}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {KINDS.map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
                <input type="radio" name="template-kind" checked={kind === k} disabled={busy} onChange={() => { setKind(k); setTexts({}); setMetaName(""); }} className="h-4 w-4 border-gray-300 text-cyan-600" /> {t(KIND_LABELS[k])}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={LABEL}>{t("Name")} *</span>
          <input className={INPUT} dir="auto" maxLength={100} value={name} disabled={busy} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="block">
          <span className={LABEL}>{t("Kind of message")}</span>
          <select className={INPUT} value={forced ? "MARKETING" : purpose} disabled={busy || forced} onChange={(e) => setPurpose(e.target.value as MessagePurpose)} data-purpose>
            {(["BUSINESS", "MARKETING"] as MessagePurpose[]).map((p) => <option key={p} value={p}>{t(PURPOSE_LABELS[p])}</option>)}
          </select>
          <span className="mt-1 block text-xs text-slate-500 dark:text-gray-400">
            {t(forced ? "Meta put it under Marketing: it goes only to people who agreed to news and offers." : "News and offers go only to people who agreed to them.")}
          </span>
        </label>
      </div>
      <fieldset>
        <legend className={LABEL}>{t("Used on")} *</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {RECORDS.map((r) => (
            <label key={r} className="flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
              <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={usedFor.includes(r)} disabled={busy}
                onChange={(e) => setUsedFor(RECORDS.filter((x) => (x === r ? e.target.checked : usedFor.includes(x))))} /> {t(RECORD_LABELS[r])}
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm text-slate-800 dark:text-gray-100">
            <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={active} disabled={busy} onChange={(e) => setActive(e.target.checked)} data-active /> {t("Can be chosen")}
          </label>
        </div>
      </fieldset>

      {email && purpose === "MARKETING" && (
        <CampaignCopy disabled={busy} onDraft={(drafted, people) => { setTexts(drafted); setUsedFor(people); setLanguage(drafted.en ? "en" : "ar"); }} />
      )}

      {!whatsApp && (
        <>
          <div className="flex gap-1" role="tablist">
            {LANGUAGES.map((l) => (
              <button key={l} type="button" role="tab" aria-selected={language === l} onClick={() => setLanguage(l)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${language === l ? "bg-cyan-600 text-white" : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-gray-300"}`}>
                {languageName(l)}{(texts[l]?.body ?? "").trim() ? " ✓" : ""}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2" key={language}>
            <div className="space-y-3">
              {email && (
                <label className="block">
                  <span className={LABEL}>{t("Subject")}</span>
                  <input className={INPUT} dir={isArabic(language) ? "rtl" : "ltr"} maxLength={200} value={texts[language]?.subject ?? ""} disabled={busy} {...into((text) => write(language, { subject: text }))}
                    onChange={(e) => write(language, { subject: e.target.value })} data-subject />
                </label>
              )}
              <label className="block">
                <span className={LABEL}>{t("Message")}</span>
                <textarea className={INPUT} dir={isArabic(language) ? "rtl" : "ltr"} rows={email ? 12 : 6} maxLength={email ? 8000 : 1500} value={texts[language]?.body ?? ""} disabled={busy}
                  {...into((text) => write(language, { body: text }))} onChange={(e) => write(language, { body: e.target.value })} data-body />
              </label>
              {fieldButtons}
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("Not always known? Write what to say instead: ${firstName|Customer}. With nothing after the line it is left out: ${company|}.")}</p>
            </div>
            <div>
              <p className={LABEL}>{t("As someone could get it")}</p>
              <Bubble language={language} header={email ? withExamples(texts[language]?.subject ?? "", fields, language) : null} body={withExamples(texts[language]?.body ?? "", fields, language)} />
            </div>
          </div>
        </>
      )}

      {whatsApp && (
        <>
          {names.length === 0 && <p className={NOTE} data-none>{t("There are no WhatsApp templates to choose from yet. Read them from WhatsApp Manager on the page behind this window.")}</p>}
          {names.length > 0 && (
            <label className="block">
              <span className={LABEL}>{t("Template in WhatsApp Manager")} *</span>
              <select className={INPUT} value={metaName} disabled={busy} data-meta onChange={(e) => {
                const next = e.target.value;
                setMetaName(next);
                // All its languages to begin with
                setTexts(Object.fromEntries(all.filter((m) => m.name === next && !m.gone && !m.problem).map((m) => [m.language, { variables: {} }])));
              }}>
                <option value="">{t("Choose…")}</option>
                {names.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
          {versions.map((m) => {
            const used = !!texts[m.language];
            const shown = Object.fromEntries(m.variables.map((v) => [v, withExamples(value(m.language, v), fields, m.language)]));
            return (
              <div key={m.language} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-version={m.language}>
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-gray-100">
                  <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-cyan-600" checked={used} disabled={busy} onChange={(e) => setTexts((before) => {
                    const next = { ...before };
                    if (e.target.checked) next[m.language] = { variables: {} };
                    else delete next[m.language];
                    return next;
                  })} /> {languageName(m.language)}
                  {metaProblem(m) && <span className="text-xs font-normal text-amber-700 dark:text-amber-300">{t(metaProblem(m))}</span>}
                </label>
                {used && (
                  <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="space-y-3">
                      {m.variables.map((v) => (
                        <label key={v} className="block">
                          <span className={LABEL}>{t(v.startsWith("header:") ? "Instead of {variable} in the heading" : "Instead of {variable}", { variable: variableName(v) })} *</span>
                          <input className={INPUT} dir={isArabic(m.language) ? "rtl" : "ltr"} maxLength={300} value={value(m.language, v)} disabled={busy} {...into((text) => setValue(m.language, v, text))}
                            onChange={(e) => setValue(m.language, v, e.target.value)} data-variable={`${m.language} ${v}`} />
                        </label>
                      ))}
                      {m.variables.length === 0 ? <p className="text-xs text-slate-500">{t("It has no variables.")}</p> : fieldButtons}
                    </div>
                    <div>
                      <p className={LABEL}>{t("As someone could get it")}</p>
                      <Bubble language={m.language} header={said(m.header, "header:", shown)} body={said(m.body, "body:", shown)} footer={m.footer} buttons={m.buttons} />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </MessageFrame>
  );
}
