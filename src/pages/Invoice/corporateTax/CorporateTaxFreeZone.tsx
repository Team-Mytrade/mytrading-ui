import { useState } from "react";
import axios from "axios";
import { Check, HelpCircle, Pencil, Plus, Trash2, X } from "lucide-react";
import { formatAmount, formatDate } from "../../../company/format";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { t } from "../../../i18n/i18n";
import {
  CONDITION_LABELS, CT_API, CtFreeZone, CtFreeZoneChoices, CtMove, CtReturn, CtStream, INCOME_STREAMS, MOVE_STREAMS, PART_LABELS, QUIET, STREAM_LABELS, TAXED_STREAMS, partRate,
  percentText, shownParts, zoneSentence,
} from "./corporateTaxShared";
import { INPUT, LABEL, NOTE, TD, TH, num } from "./corporateTaxUi";

type Run = (work: () => Promise<{ data: CtReturn }>, failed: string, done?: () => void) => void;

interface MoveForm {
  id: number | null;
  revenue: boolean;
  from: CtStream;
  to: CtStream;
  amount: string;
  description: string;
}

interface KeyForm {
  accountId: number | null;
  account: string;
  percents: Partial<Record<CtStream, string>>;
  basis: string;
}

const SUB = "text-sm font-semibold text-slate-800 dark:text-gray-100";
const SMALL = "text-xs text-slate-500 dark:text-gray-400";
const YES_NO: { key: "substance" | "armsLength" | "audited"; condition: string }[] = [
  { key: "substance", condition: "SUBSTANCE" },
  { key: "armsLength", condition: "ARMS_LENGTH" },
  { key: "audited", condition: "AUDITED" },
];

/** A Free Zone Person's period: whether it is a qualifying one, and how its income and costs split between 0% and 9%. */
const CorporateTaxFreeZone: React.FC<{ view: CtReturn; zone: CtFreeZone; editable: boolean; busy: boolean; run: Run; onChoices: (patch: Partial<CtFreeZoneChoices>) => void }> = ({
  view, zone, editable, busy, run, onChoices,
}) => {
  const [move, setMove] = useState<MoveForm | null>(null);
  const [key, setKey] = useState<KeyForm | null>(null);
  const base = `${CT_API}/returns/${view.id}`;
  const tested = zone.status === "QUALIFYING" || zone.status === "LOST";
  const parts = shownParts(zone);

  const place = (accountId: number, stream: string) =>
    run(async () => {
      await axios.put(`${CT_API}/accounts/stream`, { accountId, stream }, QUIET);
      return axios.get<CtReturn>(base);
    }, "The place could not be saved");
  const saveMove = () =>
    move &&
    run(() => {
      const body = { revenue: move.revenue, from: move.from, to: move.to, amount: num(move.amount), description: move.description };
      return move.id ? axios.put(`${base}/moves/${move.id}`, body, QUIET) : axios.post(`${base}/moves`, body, QUIET);
    }, "The move could not be saved", () => setMove(null));
  const removeMove = (m: CtMove) => {
    if (window.confirm(t("Take back the move {name}?", { name: m.description }))) run(() => axios.delete(`${base}/moves/${m.id}`, QUIET), "The move could not be taken back");
  };
  const saveKey = () =>
    key &&
    run(() => axios.put(`${base}/keys`, {
      accountId: key.accountId, basis: key.basis,
      percents: Object.fromEntries(TAXED_STREAMS.map((s) => [s, num(key.percents[s] ?? "") ?? 0])),
    }, QUIET), "The split could not be saved", () => setKey(null));
  const editKey = (accountId: number | null, account: string) => {
    const own = zone.keys.find((k) => k.accountId === accountId);
    setKey({ accountId, account, basis: own?.basis ?? "", percents: Object.fromEntries(TAXED_STREAMS.map((s) => [s, own && Number(own.percents[s]) ? String(Number(own.percents[s])) : ""])) });
  };
  const keyText = (accountId: number | null) => {
    const own = zone.keys.find((k) => k.accountId === accountId);
    if (!own) return accountId === null ? `${t("By revenue:")} ${sharesText(zone)}` : t("Like all the others");
    const taxed = TAXED_STREAMS.filter((s) => Number(own.percents[s])).map((s) => `${t(PART_LABELS[s])} ${percentText(Number(own.percents[s]))}`);
    return `${taxed.length ? taxed.join(" · ") : t("All of it to the income at 0%")} (${own.basis})`;
  };

  const tone = zone.status === "QUALIFYING" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : zone.status === "LOST" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-slate-50 text-slate-700";
  const { deMinimis } = zone;
  const filled = Number(deMinimis.limit) > 0 ? Math.min(100, Math.max(0, (Number(deMinimis.nonQualifying) / Number(deMinimis.limit)) * 100)) : Number(deMinimis.nonQualifying) > 0 ? 100 : 0;

  return (
    <section className={`${CARD} space-y-4 p-4`}>
      <h3 className={CARD_TITLE}>{t("Free zone")}</h3>
      <p className={`rounded-lg border px-3 py-2 text-sm ${tone}`}>{zoneSentence(zone, formatDate)}</p>

      {tested && zone.unassigned.length > 0 && (
        <div className={NOTE}>
          <p className="font-medium">{t("Say where this income belongs. Until then it counts as not qualifying, and the return can't be filed.")}</p>
          <ul className="mt-2 space-y-1">
            {zone.unassigned.map((u) => (
              <li key={u.accountId} className="flex flex-wrap items-center gap-2">
                <span>{u.account} · <bdi dir="ltr">{formatAmount(u.amount)}</bdi></span>
                {editable && (
                  <select className={`${INPUT} max-w-md pe-8`} value="" disabled={busy} aria-label={`${t("Belongs to")} ${u.account}`} onChange={(e) => e.target.value && place(u.accountId, e.target.value)}>
                    <option value="">{t("Choose…")}</option>
                    {INCOME_STREAMS.map((s) => <option key={s} value={s}>{t(STREAM_LABELS[s])}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {tested && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <div className="space-y-2">
            <h4 className={SUB}>{t("The conditions")}</h4>
            {["SUBSTANCE", "QUALIFYING_INCOME", "ARMS_LENGTH", "DE_MINIMIS", "AUDITED"].map((condition) => {
              const asked = YES_NO.find((x) => x.condition === condition);
              const answer = asked ? zone.choices[asked.key] : !zone.failed.includes(condition);
              return (
                <div key={condition} className="flex items-start gap-2 border-t border-slate-100 pt-2 text-sm first-of-type:border-t-0 dark:border-gray-800">
                  {answer === null ? <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> : answer ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <X className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />}
                  <span className="flex-1 text-slate-700 dark:text-gray-200">{t(CONDITION_LABELS[condition])}
                    {condition === "DE_MINIMIS" && <span className={`block ${SMALL}`}>{t("Looked up in the figures below")}</span>}
                    {condition === "QUALIFYING_INCOME" && <span className={`block ${SMALL}`}>{t("Seen in the figures; none is needed before anything is sold")}</span>}
                  </span>
                  {asked && (editable ? (
                    <select className={`${INPUT} w-auto pe-8`} disabled={busy} value={answer === null ? "" : answer ? "yes" : "no"} aria-label={t(CONDITION_LABELS[condition])}
                      onChange={(e) => onChoices({ [asked.key]: e.target.value === "" ? null : e.target.value === "yes" })}>
                      <option value="">{t("Not answered")}</option><option value="yes">{t("Met")}</option><option value="no">{t("Not met")}</option>
                    </select>
                  ) : <span className={SMALL}>{t(answer === null ? "Not answered" : answer ? "Met" : "Not met")}</span>)}
                </div>
              );
            })}
          </div>
          <div className="space-y-3">
            <h4 className={SUB}>{t("De minimis test")}</h4>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-gray-800">
              <div className={`h-2 ${deMinimis.met ? "bg-emerald-500" : "bg-rose-500"}`} style={{ width: `${filled}%` }} />
            </div>
            <p className="text-sm text-slate-700 dark:text-gray-200">
              {t("Not qualifying: {amount} of {revenue} revenue; at most {limit}.", { amount: formatAmount(deMinimis.nonQualifying), revenue: formatAmount(deMinimis.revenue), limit: formatAmount(deMinimis.limit) })}
            </p>
            <p className={SMALL}>{t("The lower of 5% of the revenue and AED 5,000,000. What is taxed at 9% for itself (places of business outside the zones, property, intellectual property) isn't looked at.")}</p>
            <label className="block"><span className={LABEL}>{t("Election for the usual rates (Article 19)")}</span>
              <select className={`${INPUT} pe-8`} disabled={!editable || busy} value={zone.choices.election ?? ""} onChange={(e) => onChoices({ election: e.target.value || null })}>
                <option value="">{t("None: as a Qualifying Free Zone Person if the conditions are met")}</option>
                <option value="NOW">{t("From this period, for five periods")}</option>
                <option value="NEXT">{t("From the next period, for five periods")}</option>
              </select></label>
          </div>
        </div>
      )}
      {zone.status === "ELECTED_OUT" && zone.choices.election === "NOW" && editable && (
        <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => onChoices({ election: null })}>{t("Take back the election")}</button>
      )}

      {tested && (
        <div className="space-y-2">
          <h4 className={SUB}>{t("How the period's income splits")}</h4>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
              <thead className="bg-slate-50 dark:bg-[#222222]">
                <tr>
                  <th className={TH}>{t("Part")}</th>
                  {["Revenue", "Own costs", "Shared costs", "Adjustments", "Income"].map((h) => <th key={h} className={`${TH} text-end`}>{t(h)}</th>)}
                  <th className={`${TH} text-end`}>{t("Rate")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
                {parts.map((p) => (
                  <tr key={p.stream}>
                    <td className={TD}>{t(PART_LABELS[p.stream])}
                      {p.stream === "QUALIFYING" && Number(zone.revenue.NON_QUALIFYING) !== 0 && (
                        <span className={`block ${SMALL}`}>{t("with {amount} that isn't qualifying", { amount: formatAmount(zone.revenue.NON_QUALIFYING ?? 0) })}</span>
                      )}
                    </td>
                    {[p.revenue, -p.directCosts, -p.sharedCosts, p.adjustments].map((v, i) => <td key={i} className={`${TD} whitespace-nowrap text-end tabular-nums`}><bdi dir="ltr">{formatAmount(v)}</bdi></td>)}
                    <td className={`${TD} whitespace-nowrap text-end font-semibold tabular-nums`}><bdi dir="ltr">{formatAmount(p.income)}</bdi></td>
                    <td className={`${TD} text-end`}><bdi dir="ltr">{zone.status === "LOST" ? "—" : partRate(p.stream)}</bdi></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={SMALL}>{t("Before the limit on interest and losses. A loss at 0% can't be used anywhere, and losses with intellectual property only against its own income.")}</p>
        </div>
      )}

      {tested && (
        <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className={SUB}>{t("Moved between the parts")}</h4>
              {editable && !move && <button type="button" className={SECONDARY_BUTTON} onClick={() => setMove({ id: null, revenue: true, from: "QUALIFYING", to: "NON_QUALIFYING", amount: "", description: "" })}><Plus className="h-4 w-4" /> {t("Move a part")}</button>}
            </div>
            <p className={SMALL}>{t("Where an account holds income or costs of more than one kind, or the zone and a place of business work for each other: at the price between independent companies.")}</p>
            {move && editable && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label><span className={LABEL}>{t("What is moved")}</span>
                    <select className={`${INPUT} pe-8`} value={move.revenue ? "revenue" : "costs"} onChange={(e) => setMove(moveOf(move, e.target.value === "revenue"))}>
                      <option value="revenue">{t("Revenue")}</option><option value="costs">{t("Costs")}</option>
                    </select></label>
                  <label><span className={LABEL}>{t("Amount (AED)")}</span><input type="number" min={0} className={INPUT} value={move.amount} onChange={(e) => setMove({ ...move, amount: e.target.value })} /></label>
                  {(["from", "to"] as const).map((end) => (
                    <label key={end}><span className={LABEL}>{t(end === "from" ? "Out of" : "Into")}</span>
                      <select className={`${INPUT} pe-8`} value={move[end]} onChange={(e) => setMove({ ...move, [end]: e.target.value as CtStream })}>
                        {MOVE_STREAMS[move.revenue ? "REVENUE" : "COSTS"].map((s) => <option key={s} value={s}>{t(move.revenue ? STREAM_LABELS[s] : PART_LABELS[s])}</option>)}
                      </select></label>
                  ))}
                  <label className="md:col-span-2"><span className={LABEL}>{t("What it is, e.g. goods made in the zone and sold by the branch")}</span>
                    <input className={INPUT} maxLength={300} value={move.description} onChange={(e) => setMove({ ...move, description: e.target.value })} /></label>
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setMove(null)}>{t("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveMove}>{t("Save")}</button>
                </div>
              </div>
            )}
            {zone.moves.map((m) => (
              <div key={m.id} className="flex items-start justify-between gap-2 border-t border-slate-100 pt-2 text-sm dark:border-gray-800">
                <span className="text-slate-700 dark:text-gray-200">{m.description}
                  <span className={`block ${SMALL}`}>{t("{what} out of {from}, into {to}", { what: t(m.revenue ? "Revenue" : "Costs"), from: t(m.revenue ? STREAM_LABELS[m.from] : PART_LABELS[m.from]), to: t(m.revenue ? STREAM_LABELS[m.to] : PART_LABELS[m.to]) })}</span>
                </span>
                <span className="whitespace-nowrap tabular-nums text-slate-800 dark:text-gray-100"><bdi dir="ltr">{formatAmount(m.amount)}</bdi>
                  {editable && (
                    <span className="ms-2 inline-flex gap-1 align-middle">
                      <button type="button" className={ROW_ICON_BUTTON} aria-label={t("Edit")} onClick={() => setMove({ id: m.id, revenue: m.revenue, from: m.from, to: m.to, amount: String(m.amount), description: m.description })}><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={t("Delete")} onClick={() => removeMove(m)}><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h4 className={SUB}>{t("How shared costs are split")}</h4>
            <p className={SMALL}>{t("By revenue, unless another key is fairer for a cost: staff, floor space, time. Keep the same key from period to period.")}</p>
            {key && editable && (
              <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-gray-700 dark:bg-[#1c1c1c]">
                <p className="text-sm font-medium text-slate-800 dark:text-gray-100">{key.account}</p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {TAXED_STREAMS.map((s) => (
                    <label key={s}><span className={LABEL}>{t(PART_LABELS[s])} (%)</span>
                      <input type="number" min={0} max={100} className={INPUT} value={key.percents[s] ?? ""} onChange={(e) => setKey({ ...key, percents: { ...key.percents, [s]: e.target.value } })} /></label>
                  ))}
                  <label className="md:col-span-2"><span className={LABEL}>{t("What it rests on, e.g. headcount 60 and 40")}</span>
                    <input className={INPUT} maxLength={300} value={key.basis} onChange={(e) => setKey({ ...key, basis: e.target.value })} /></label>
                </div>
                <p className={SMALL}>{t("The rest, {percent}, belongs to the income at 0%.", { percent: percentText(Math.max(0, 100 - TAXED_STREAMS.reduce((sum, s) => sum + (num(key.percents[s] ?? "") ?? 0), 0))) })}</p>
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setKey(null)}>{t("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy} onClick={saveKey}>{t("Save")}</button>
                </div>
              </div>
            )}
            {[...zone.shared.map((s) => ({ accountId: s.accountId as number | null, account: s.account, amount: s.amount as number | null })), { accountId: null, account: t("All other shared costs"), amount: null }].map((row) => {
              const own = zone.keys.find((k) => k.accountId === row.accountId);
              return (
                <div key={row.accountId ?? "all"} className="flex items-start justify-between gap-2 border-t border-slate-100 pt-2 text-sm dark:border-gray-800">
                  <span className="text-slate-700 dark:text-gray-200">{row.account}<span className={`block ${SMALL}`}>{keyText(row.accountId)}</span></span>
                  <span className="whitespace-nowrap tabular-nums text-slate-800 dark:text-gray-100">{row.amount !== null && <bdi dir="ltr">{formatAmount(row.amount)}</bdi>}
                    {editable && (
                      <span className="ms-2 inline-flex gap-1 align-middle">
                        <button type="button" className={ROW_ICON_BUTTON} aria-label={`${t("How it is split")} ${row.account}`} onClick={() => editKey(row.accountId, row.account)}><Pencil className="h-3.5 w-3.5" /></button>
                        {own && <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={`${t("Back to the usual split")} ${row.account}`} onClick={() => run(() => axios.delete(`${base}/keys/${own.id}`, QUIET), "The split could not be taken back")}><Trash2 className="h-3.5 w-3.5" /></button>}
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

/** Costs are moved between parts only, revenue also between qualifying and not. */
const moveOf = (move: MoveForm, revenue: boolean): MoveForm => ({ ...move, revenue, from: "QUALIFYING", to: revenue ? "NON_QUALIFYING" : "DOMESTIC_PE" });

const sharesText = (zone: CtFreeZone) => {
  const taxed = TAXED_STREAMS.filter((s) => Number(zone.shares[s])).map((s) => `${t(PART_LABELS[s])} ${percentText(Number(zone.shares[s]) * 100)}`);
  return taxed.length ? taxed.join(" · ") : t("All of it to the income at 0%");
};

export default CorporateTaxFreeZone;
