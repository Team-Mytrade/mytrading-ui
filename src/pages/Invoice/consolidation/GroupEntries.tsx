import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Boxes, Pencil, Plus, Trash2 } from "lucide-react";
import ConfirmDialog from "../../../components/common/ConfirmDialog";
import { ToasterService } from "../../../Services/ToasterService";
import { formatDate, todayIso } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { money } from "../invoiceShared";
import { Amount } from "./GroupStatements";
import GroupStockProfit from "./GroupStockProfit";
import { tj } from "./step3";
import { Accounts, DraftLine, EARLIER_PROFIT, Entry, GROUP_API, GroupStatus, INPUT, LABEL, LineView, TD, TH, checkDraft, draftBody, groupError, tx } from "./consolidation";

interface Draft {
  id: number | null;
  date: string;
  reverseOn: string;
  description: string;
  lines: DraftLine[];
}

const lineName = (l: { key: string; code: string | null; name: string | null; companyName?: string | null }) =>
  l.key === EARLIER_PROFIT ? tx("Profit of earlier periods")
    : l.name == null ? tx("Removed account")
      : `${l.code} ${l.name}${l.companyName ? ` (${l.companyName})` : ""}`;

/** Entries on the consolidated statements only: what the companies did with each other, taken out. */
const GroupEntries: React.FC<{ editable: boolean; currency: string | null; members: GroupStatus["members"] }> = ({ editable, currency, members }) => {
  const [stockOpen, setStockOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [lines, setLines] = useState<LineView[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [busy, setBusy] = useState(false);
  const ids = useRef(0);

  const load = useCallback(() => axios.get<Entry[]>(`${GROUP_API}/eliminations`).then((r) => setEntries(Array.isArray(r.data) ? r.data : [])).catch((err) => {
    setEntries((before) => before ?? []);
    ToasterService.error(tx("The entries could not be loaded"), groupError(err, ""));
  }), []);

  useEffect(() => {
    load();
    axios.get<Accounts>(`${GROUP_API}/accounts`).then((r) => setLines(r.data.lines)).catch(() => setLines([]));
  }, [load]);

  const newLine = (key = "", debit = "", credit = ""): DraftLine => ({ id: ++ids.current, key, debit, credit });
  const start = (entry?: Entry) => setDraft(entry
    ? {
        id: entry.id, date: entry.date, reverseOn: entry.reverseOn ?? "", description: entry.description,
        lines: entry.lines.map((l) => newLine(l.name == null ? "" : l.key, Number(l.debit) ? String(Number(l.debit)) : "", Number(l.credit) ? String(Number(l.credit)) : "")),
      }
    : { id: null, date: todayIso(), reverseOn: "", description: "", lines: [newLine(), newLine()] });

  const sums = useMemo(() => (draft ? checkDraft(draft.lines) : null), [draft]);
  const change = (id: number, part: Partial<DraftLine>) =>
    setDraft((d) => d && { ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...part } : l)) });

  const save = async () => {
    if (!draft || !sums) return;
    const problem = !draft.date ? tx("Choose the date.")
      : draft.reverseOn && draft.reverseOn <= draft.date ? tx("The reversal must be after the entry's date.")
        : !draft.description.trim() ? tx("Say what the entry is for.")
          : sums.problem;
    if (problem) {
      ToasterService.error(problem);
      return;
    }
    setBusy(true);
    try {
      const body = { date: draft.date, reverseOn: draft.reverseOn || null, description: draft.description.trim(), lines: draftBody(draft.lines) };
      await (draft.id ? axios.put(`${GROUP_API}/eliminations/${draft.id}`, body) : axios.post(`${GROUP_API}/eliminations`, body));
      ToasterService.success(tx("Entry saved"));
      setDraft(null);
      await load();
    } catch (err) {
      ToasterService.error(tx("The entry could not be saved"), groupError(err, ""));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const entry = deleting;
    setDeleting(null);
    if (!entry) return;
    try {
      await axios.delete(`${GROUP_API}/eliminations/${entry.id}`);
      ToasterService.success(tx("Entry deleted"));
      if (draft?.id === entry.id) setDraft(null);
    } catch (err) {
      ToasterService.error(tx("The entry could not be deleted"), groupError(err, ""));
    }
    await load();
  };

  return (
    <div className="space-y-4">
      <div className={`${CARD} p-4 text-sm text-slate-600 dark:text-gray-300`}>
        {tx("Entries are for what isn't taken out by itself (see Between companies): the parent's investment against a company's capital, profit still in stock, hand-made journals between companies. They are on these statements only, in no company's books. Amounts are in {currency}; an entry counts from its date on, and income or expenses of an earlier period go to the profit of earlier periods.", { currency: currency ?? "" })}
      </div>

      {stockOpen && (
        <GroupStockProfit members={members} currency={currency} onClose={() => setStockOpen(false)} onMade={() => {
          setStockOpen(false);
          load();
        }} />
      )}

      {draft && sums && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tx(draft.id ? "Edit entry" : "New entry")}</h2>
          <div className="grid gap-3 md:grid-cols-4">
            <div>
              <label className={LABEL} htmlFor="ge-date">{tx("Date")}</label>
              <input id="ge-date" type="date" className={INPUT} value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </div>
            <div>
              <label className={LABEL} htmlFor="ge-reverse">{tx("Reverse on")} ({tx("Optional")})</label>
              <input id="ge-reverse" type="date" className={INPUT} value={draft.reverseOn} onChange={(e) => setDraft({ ...draft, reverseOn: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className={LABEL} htmlFor="ge-text">{tx("Description")}</label>
              <input id="ge-text" className={INPUT} maxLength={255} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr>
                  <th className={TH}>{tx("Account")}</th>
                  <th className={`${TH} text-end`}>{tx("Debit")}</th>
                  <th className={`${TH} text-end`}>{tx("Credit")}</th>
                  <th className={TH} aria-label={tx("Remove line")} />
                </tr>
              </thead>
              <tbody>
                {draft.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-1">
                      <select className={`${INPUT} min-w-[16rem]`} aria-label={tx("Account")} value={l.key} onChange={(e) => change(l.id, { key: e.target.value })}>
                        <option value="">{tx("Choose an account")}</option>
                        {lines.map((a) => <option key={a.key} value={a.key}>{lineName(a)}</option>)}
                      </select>
                    </td>
                    <td className="w-40 px-3 py-1"><input className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" aria-label={tx("Debit")} value={l.debit} onChange={(e) => change(l.id, { debit: e.target.value })} /></td>
                    <td className="w-40 px-3 py-1"><input className={`${INPUT} text-end`} dir="ltr" inputMode="decimal" aria-label={tx("Credit")} value={l.credit} onChange={(e) => change(l.id, { credit: e.target.value })} /></td>
                    <td className="w-12 px-1 py-1 text-end">
                      <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Remove line")} aria-label={tx("Remove line")} disabled={draft.lines.length <= 2}
                        onClick={() => setDraft({ ...draft, lines: draft.lines.filter((x) => x.id !== l.id) })}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className={TD}>{tx("Total")}</td>
                  <td className={`${TD} text-end`}><Amount value={sums.debit} currency={currency} /></td>
                  <td className={`${TD} text-end`}><Amount value={sums.credit} currency={currency} /></td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          {sums.problem && <p className="text-xs text-amber-700 dark:text-amber-300">{sums.problem}</p>}
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={SECONDARY_BUTTON} onClick={() => setDraft({ ...draft, lines: [...draft.lines, newLine()] })}>
              <Plus className="h-4 w-4" /> {tx("Add line")}
            </button>
            <span className="flex gap-2">
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => setDraft(null)}>{tx("Close")}</button>
              <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={save}>{tx("Save")}</button>
            </span>
          </div>
        </div>
      )}

      <div className={`${CARD} overflow-x-auto`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-gray-800">
          <h2 className={CARD_TITLE}>{tx("Entries")}</h2>
          {editable && (
            <span className="flex gap-2">
              <button type="button" className={SECONDARY_BUTTON} onClick={() => setStockOpen(true)}><Boxes className="h-4 w-4" /> {tj("Profit in stock")}</button>
              <button type="button" className={PRIMARY_BUTTON} onClick={() => start()}><Plus className="h-4 w-4" /> {tx("New entry")}</button>
            </span>
          )}
        </div>
        <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
          <thead className="bg-slate-50 dark:bg-[#222222]">
            <tr>
              <th className={TH}>{tx("Date")}</th>
              <th className={TH}>{tx("Description")}</th>
              <th className={TH}>{tx("Account")}</th>
              <th className={`${TH} text-end`}>{tx("Debit")}</th>
              <th className={`${TH} text-end`}>{tx("Credit")}</th>
              <th className={TH} aria-label={tx("Edit")} />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
            {entries === null ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{tx("Loading...")}</td></tr>
            ) : entries.length === 0 ? (
              <tr><td colSpan={6} className="px-3 py-8 text-center text-sm text-slate-400">{tx("No entries yet")}</td></tr>
            ) : entries.map((e) => (
              <tr key={e.id} className="align-top">
                <td className={`${TD} whitespace-nowrap`}>{formatDate(e.date)}</td>
                <td className={TD}>{e.description}{e.reverseOn && <span className="block text-xs text-slate-500 dark:text-gray-400">{tx("Reversed on {date}", { date: formatDate(e.reverseOn) })}</span>}</td>
                <td className={TD}>{e.lines.map((l, i) => <span key={i} className={`block ${Number(l.credit) ? "ps-4" : ""} ${l.name == null ? "text-rose-600 dark:text-rose-400" : ""}`}>{lineName(l)}</span>)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{e.lines.map((l, i) => <span key={i} className="block">{Number(l.debit) ? <bdi dir="ltr">{money(l.debit, currency)}</bdi> : " "}</span>)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>{e.lines.map((l, i) => <span key={i} className="block">{Number(l.credit) ? <bdi dir="ltr">{money(l.credit, currency)}</bdi> : " "}</span>)}</td>
                <td className={`${TD} whitespace-nowrap text-end`}>
                  {editable && (
                    <>
                      <button type="button" className={ROW_ICON_BUTTON} title={tx("Edit")} aria-label={tx("Edit")} onClick={() => start(e)}><Pencil className="h-4 w-4" /></button>
                      <button type="button" className={ROW_ICON_BUTTON_DANGER} title={tx("Delete")} aria-label={tx("Delete")} onClick={() => setDeleting(e)}><Trash2 className="h-4 w-4" /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ConfirmDialog isOpen={deleting !== null} title={tx("Delete this entry?")} confirmLabel={tx("Delete")} cancelLabel={tx("Close")}
        message={`${deleting?.description ?? ""} — ${tx("It will no longer count on any consolidated statement.")}`} onConfirm={remove} onCancel={() => setDeleting(null)} />
    </div>
  );
};

export default GroupEntries;
