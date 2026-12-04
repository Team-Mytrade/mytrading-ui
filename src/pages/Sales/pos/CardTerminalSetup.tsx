import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { t } from "../../../i18n/i18n";
import { tp } from "./posText";
import { Terminal, TerminalProvider, TerminalRequest, terminalsApi } from "./terminalsApi";

const INPUT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300";

/** The card machines at the tills (administrators). */
export default function CardTerminalSetup({ tills, tillId, onClose, onSaved }: { tills: { id: number; code: string; name: string }[]; tillId: number | null; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Terminal[] | null>(null);
  const [providers, setProviders] = useState<TerminalProvider[]>([]);
  const [form, setForm] = useState<(TerminalRequest & { id: number | null; secretsSet: string[] }) | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    terminalsApi.list().then(setRows).catch(() => setRows([]));
    terminalsApi.providers().then(setProviders).catch(() => setProviders([]));
  }, []);
  const provider = providers.find((p) => p.code === form?.provider);

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      await terminalsApi.save(form.id, {
        name: form.name, tillId: form.tillId, provider: form.provider, connected: form.connected && !!provider?.canConnect, testMode: form.testMode, active: form.active,
        terminalNumber: form.terminalNumber, settings: form.settings,
      });
      ToasterService.success(tp("Terminal saved."));
      setForm(null);
      setRows(await terminalsApi.list());
      onSaved();
    } catch (err) {
      ToasterService.error(tp("The terminal could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`${CARD} space-y-3 p-4`}>
      <h2 className={CARD_TITLE}>{tp("Card terminals")}</h2>
      {rows?.length === 0 && !form && <p className="text-sm text-slate-500">{tp("No terminals yet. Without one, the cashier types the card reference.")}</p>}
      {(rows ?? []).map((r) => (
        <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700 dark:text-gray-200">
          <span><b>{r.name}</b> · {tp(r.providerName)} · {tills.find((x) => x.id === r.tillId)?.name ?? ""}{r.terminalNumber ? ` · ${r.terminalNumber}` : ""} · {tp(r.connected ? "Connected" : "Typed by the cashier")}
            {r.testMode ? ` · ${tp("Test environment")}` : ""}{r.active ? "" : ` · ${tp("Inactive")}`}</span>
          <button type="button" className={SECONDARY_BUTTON} onClick={() => setForm({ ...r, settings: { ...r.settings } })}>{tp("Change")}</button>
        </div>
      ))}
      {form && (
        <div className="grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-3 dark:border-gray-800">
          <div><label className={LABEL} htmlFor="ct-name">{tp("Name")}</label><input id="ct-name" className={INPUT} maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className={LABEL} htmlFor="ct-till">{tp("Till")}</label>
            <select id="ct-till" className={INPUT} value={form.tillId} onChange={(e) => setForm({ ...form, tillId: Number(e.target.value) })}>
              {tills.map((x) => <option key={x.id} value={x.id}>{x.code} · {x.name}</option>)}
            </select></div>
          <div><label className={LABEL} htmlFor="ct-prov">{tp("Provider")}</label>
            <select id="ct-prov" className={INPUT} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value, settings: {}, secretsSet: [] })}>
              {providers.map((p) => <option key={p.code} value={p.code}>{tp(p.name)}</option>)}
            </select></div>
          <div><label className={LABEL} htmlFor="ct-tid">{tp("Terminal number (TID)")}</label><input id="ct-tid" className={INPUT} maxLength={60} value={form.terminalNumber ?? ""} onChange={(e) => setForm({ ...form, terminalNumber: e.target.value })} /></div>
          <label className="inline-flex items-center gap-2 self-end pb-2 text-sm text-slate-700 dark:text-gray-200"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> {tp("Active")}</label>
          <div />
          {provider?.canConnect ? (
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 md:col-span-3 dark:text-gray-200"><input type="checkbox" checked={form.connected} onChange={(e) => setForm({ ...form, connected: e.target.checked })} /> {tp("Connected: the till sends the amount to it")}</label>
          ) : <p className="text-sm text-slate-500 md:col-span-3">{tp("This provider's terminals can't be connected yet; the cashier types the approval code.")}</p>}
          {provider?.canConnect && form.connected && (
            <>
              {provider.fields.map((f) => (
                <div key={f.key}><label className={LABEL} htmlFor={`ct-${f.key}`}>{tp(f.label)}</label>
                  <input id={`ct-${f.key}`} type={f.secret ? "password" : "text"} autoComplete="off" className={INPUT} value={form.settings[f.key] ?? ""}
                    placeholder={f.secret && form.secretsSet.includes(f.key) ? tp("Stored; leave empty to keep it") : ""} onChange={(e) => setForm({ ...form, settings: { ...form.settings, [f.key]: e.target.value } })} /></div>
              ))}
              <label className="inline-flex items-center gap-2 text-sm text-slate-700 md:col-span-3 dark:text-gray-200"><input type="checkbox" checked={form.testMode} onChange={(e) => setForm({ ...form, testMode: e.target.checked })} /> {tp("Test environment")}</label>
            </>
          )}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => (form ? setForm(null) : onClose())}>{t("Close")}</button>
        {form ? <button type="button" className={PRIMARY_BUTTON} disabled={busy || !form.name.trim()} onClick={() => void save()}>{t("Save")}</button>
          : tills.length > 0 && <button type="button" className={PRIMARY_BUTTON} onClick={() => setForm({ id: null, name: "", tillId: tillId ?? tills[0].id, provider: providers[0]?.code ?? "OTHER", connected: false, testMode: false, active: true, terminalNumber: "", settings: {}, secretsSet: [] })}><Plus className="h-4 w-4" /> {tp("Add a terminal")}</button>}
      </div>
    </div>
  );
}
