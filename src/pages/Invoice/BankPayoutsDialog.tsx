// Card acquirer and payment gateway payouts of a bank account (LEAD-4 step 3): settlement reports imported, each payout
// with what stops it being matched; marketplace payouts posted into the account are listed with them.
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowUpTrayIcon } from "@heroicons/react/24/outline";
import PaginatedPopup from "../../components/common/unpopup";
import { FloatingInput, FloatingSelect1 } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { getRegional } from "../../company/format";
import { apiError, dateLabel, money } from "./invoiceShared";
import { DialogFooter } from "./invoiceUi";
import {
  BANK_API,
  DateOrder,
  PayoutView,
  SettlementColumns,
  SettlementImportResult,
  SettlementRow,
  SettlementSource,
  autoMatchSummary,
  findHeaderRow,
  guessSettlementColumns,
  payoutProblem,
  readStatementFile,
  settlementAddsUp,
  toSettlementRows,
} from "./bankShared";
import { t } from "../../i18n/i18n";
import { askConfirm } from "../../Services/dialogs";

const STATUS_TONE: Record<string, string> = {
  READY: "border-cyan-200 bg-cyan-50 text-cyan-700",
  MATCHED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  NOT_POSTED: "border-slate-200 bg-slate-50 text-slate-600",
};

const STATUS_LABEL: Record<string, string> = {
  READY: "Ready",
  MATCHED: "Matched",
  BOOKS_DIFFER: "Books differ",
  REFUNDS_MISSING: "Refunds missing",
  SPLIT: "Split",
  NO_TAKINGS: "No takings",
  NOT_POSTED: "Not posted",
};

const KIND_LABEL: Record<PayoutView["kind"], string> = { CARD: "Card", GATEWAY: "Gateway", MARKETPLACE: "Marketplace" };

export const payoutDays = (p: PayoutView) => (p.takingsFrom === p.takingsTo ? dateLabel(p.takingsFrom) : `${dateLabel(p.takingsFrom)} – ${dateLabel(p.takingsTo)}`);

interface Props {
  bankAccountId: string;
  bankAccountName?: string;
  currency?: string | null;
  canCreate: boolean;
  canDelete: boolean;
  onClose: () => void;
  /** Something was imported or removed: the statement page reloads. */
  onChanged: () => void;
}

const BankPayoutsDialog: React.FC<Props> = ({ bankAccountId, bankAccountName, currency, canCreate, canDelete, onClose, onChanged }) => {
  const [payouts, setPayouts] = useState<PayoutView[] | null>(null);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get<PayoutView[]>(`${BANK_API}/${bankAccountId}/settlements`);
      setPayouts(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setPayouts([]);
      ToasterService.error(apiError(err, t("Could not load the payouts")));
    }
  }, [bankAccountId]);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (payout: PayoutView) => {
    if (!await askConfirm(t("Remove the {count} report line(s) of this payout? Import the report again to bring them back.", { count: payout.lines }), "Remove")) return;
    setBusy(true);
    try {
      await axios.delete(`${BANK_API}/${bankAccountId}/settlements`, { params: { key: payout.key } });
      ToasterService.success(t("Payout removed"));
      await load();
      onChanged();
    } catch (err) {
      ToasterService.error(apiError(err, t("Could not remove the payout")));
    } finally {
      setBusy(false);
    }
  };

  const open = (payouts ?? []).filter((p) => p.status !== "MATCHED").length;

  return (
    <>
      <PaginatedPopup
        isOpen
        title={t("Card and gateway payouts")}
        subtitle={t("Settlement reports from your card acquirer and payment gateway, and marketplace payouts posted into {account}. Auto-match clears each payout's receipts, its fees and the bank line together.", {
          account: bankAccountName ?? t("this account"),
        })}
        onClose={onClose}
        maxWidthClassName="max-w-5xl"
        content={
          <div className="flex flex-col">
            <div className="max-h-[65dvh] space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  {payouts == null ? t("Loading…") : t("{count} payout(s), {open} not matched", { count: payouts.length, open })}
                </span>
                {canCreate && (
                  <button type="button" onClick={() => setImporting(true)} disabled={busy}
                    className="flex h-8 items-center gap-1.5 rounded-md border border-cyan-200 bg-cyan-50 px-3 text-xs font-medium text-cyan-700 hover:bg-cyan-100 disabled:opacity-50">
                    <ArrowUpTrayIcon className="h-4 w-4" /> {t("Import settlement report")}
                  </button>
                )}
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[760px] text-xs">
                  <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5">{t("Payout")}</th>
                      <th className="px-2 py-1.5">{t("Takings")}</th>
                      <th className="px-2 py-1.5">{t("Paid out")}</th>
                      <th className="px-2 py-1.5 text-right">{t("Gross")}</th>
                      <th className="px-2 py-1.5 text-right">{t("Refunds")}</th>
                      <th className="px-2 py-1.5 text-right">{t("Fees")}</th>
                      <th className="px-2 py-1.5 text-right">{t("Net")}</th>
                      <th className="px-2 py-1.5">{t("Status")}</th>
                      <th className="px-2 py-1.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payouts != null && payouts.length === 0 && (
                      <tr><td colSpan={9} className="px-2 py-6 text-center text-slate-400">
                        {t("No payouts yet. Import the settlement report your card acquirer or payment gateway sends.")}
                      </td></tr>
                    )}
                    {(payouts ?? []).map((p) => (
                      <tr key={p.key} className="align-top">
                        <td className="px-2 py-1.5">
                          <span className="text-slate-800">{p.label}</span>
                          <span className="block text-[11px] text-slate-500">
                            {t(KIND_LABEL[p.kind])}{p.reference ? ` · ${p.reference}` : ""} · {t("{count} line(s)", { count: p.lines })}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-slate-600">{payoutDays(p)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-slate-600">{p.payoutDate ? dateLabel(p.payoutDate) : "—"}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">{money(p.gross, currency)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right text-slate-500">{p.refunds ? money(p.refunds, currency) : "—"}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right text-slate-500">{p.fees ? money(p.fees, currency) : "—"}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right font-medium">{money(p.net, currency)}</td>
                        <td className="px-2 py-1.5">
                          <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] ${STATUS_TONE[p.status] ?? "border-amber-200 bg-amber-50 text-amber-700"}`}>
                            {t(STATUS_LABEL[p.status] ?? p.status)}
                          </span>
                          {p.status !== "MATCHED" && p.status !== "READY" && (
                            <span className="mt-1 block max-w-[260px] text-[11px] text-amber-700">
                              {payoutProblem(p, currency)}
                              {p.status === "NOT_POSTED" && (
                                <Link to="/marketplacePayouts" className="ms-1 text-cyan-700 hover:underline">{t("Marketplace Payouts")}</Link>
                              )}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">
                          {canDelete && p.key.startsWith("SET:") && p.status !== "MATCHED" && (
                            <button type="button" disabled={busy} onClick={() => remove(p)} className="text-xs text-slate-400 hover:text-rose-600 hover:underline">
                              {t("Remove")}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-slate-500">
                {t("A payout is matched when the card (or online) receipts of its days come to the report's takings and one bank line of the net amount arrived; the fees are posted to Card fees. Unmatching the bank line takes the fees back out.")}
              </p>
            </div>
            <div className="flex justify-end border-t border-slate-100 px-4 py-3 sm:px-5">
              <button type="button" onClick={onClose} className="rounded-md border border-slate-300 bg-white px-4 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                {t("Close")}
              </button>
            </div>
          </div>
        }
      />
      {importing && (
        <SettlementImportDialog bankAccountId={bankAccountId} currency={currency} onClose={() => setImporting(false)}
          onImported={() => {
            load();
            onChanged();
          }} />
      )}
    </>
  );
};

const defaultDateOrder = (): DateOrder => {
  const format = (getRegional().dateFormat || "").toUpperCase();
  return format.startsWith("MM") ? "MDY" : format.startsWith("YYYY") ? "YMD" : "DMY";
};

const DATE_ORDER_OPTIONS = [
  { id: "DMY", name: "Day / month / year" },
  { id: "MDY", name: "Month / day / year" },
  { id: "YMD", name: "Year / month / day" },
];

const SOURCE_OPTIONS = [
  { id: "CARD", name: "Card acquirer (card machines)" },
  { id: "GATEWAY", name: "Payment gateway (online payments)" },
];

/** Reads a settlement report (CSV or Excel), lets the user confirm the columns and sends the lines. */
const SettlementImportDialog: React.FC<{ bankAccountId: string; currency?: string | null; onClose: () => void; onImported: () => void }> = ({
  bankAccountId,
  currency,
  onClose,
  onImported,
}) => {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<unknown[][]>([]);
  const [headerRow, setHeaderRow] = useState(0);
  const [columns, setColumns] = useState<SettlementColumns | null>(null);
  const [order, setOrder] = useState<DateOrder>(defaultDateOrder);
  const [source, setSource] = useState<SettlementSource>("CARD");
  const [provider, setProvider] = useState("");
  const [busy, setBusy] = useState(false);

  const header = rows[headerRow] ?? [];
  const columnOptions = header.map((cell, index) => ({ id: String(index), name: String(cell ?? "").trim() || `Column ${index + 1}` }));

  const read = async (file?: File) => {
    if (!file) return;
    try {
      const sheet = await readStatementFile(file);
      if (sheet.length < 2) return ToasterService.error(t("The file has no lines"));
      const found = findHeaderRow(sheet);
      setFileName(file.name);
      setRows(sheet);
      setHeaderRow(found);
      setColumns(guessSettlementColumns(sheet[found]));
    } catch {
      ToasterService.error(t("Could not read the file. Use the CSV or Excel report downloaded from the acquirer's or gateway's portal."));
    }
  };

  const parsed: SettlementRow[] = useMemo(
    () => (columns ? toSettlementRows(rows, headerRow, columns, order) : []),
    [rows, headerRow, columns, order]
  );
  const undated = parsed.filter((row) => !row.takingsDate).length;
  const noGross = parsed.filter((row) => row.gross == null).length;
  const notAddingUp = parsed.filter((row) => settlementAddsUp(row) === false).length;
  const totals = parsed.reduce((sum, row) => ({
    gross: sum.gross + (row.gross ?? 0),
    fees: sum.fees + (row.fees ?? (row.gross != null && row.net != null ? row.gross - (row.refunds ?? 0) - row.net : 0)),
    net: sum.net + (row.net ?? (row.gross ?? 0) - (row.refunds ?? 0) - (row.fees ?? 0)),
  }), { gross: 0, fees: 0, net: 0 });
  const ready = !!columns && columns.takingsDate >= 0 && columns.gross >= 0 && (columns.fees >= 0 || columns.net >= 0);

  const setColumn = (key: keyof SettlementColumns, value: string) =>
    setColumns((current) => (current ? { ...current, [key]: value === "" ? -1 : Number(value) } : current));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready) return ToasterService.error(t("Choose the takings date and amount columns, and the fees or the net paid out"));
    if (undated > 0) return ToasterService.error(t("{count} line(s) have no takings date the chosen order can read", { count: undated }));
    if (noGross > 0) return ToasterService.error(t("{count} line(s) have no takings amount", { count: noGross }));
    if (notAddingUp > 0) return ToasterService.error(t("{count} line(s) don't add up: takings less refunds and fees isn't the net", { count: notAddingUp }));
    setBusy(true);
    try {
      const res = await axios.post<SettlementImportResult>(`${BANK_API}/${bankAccountId}/settlements`, {
        source,
        provider: provider.trim() || null,
        batch: fileName,
        rows: parsed,
      });
      const { imported, duplicates, payouts, autoMatch } = res.data;
      const matched = autoMatchSummary(autoMatch, currency);
      ToasterService.success([
        t("{count} line(s) imported in {payouts} payout(s)", { count: imported, payouts }),
        duplicates ? t("{count} were already there", { count: duplicates }) : "",
        matched || (imported ? t("no bank line to match yet") : ""),
      ].filter(Boolean).join("; "));
      onImported();
      onClose();
    } catch (err) {
      ToasterService.error(apiError(err, t("Could not import the report")));
    } finally {
      setBusy(false);
    }
  };

  const select = (label: string, key: keyof SettlementColumns) => (
    <FloatingSelect1 label={t(label)} name={key} value={columns && columns[key] >= 0 ? String(columns[key]) : ""}
      options={columnOptions} emptyOptionLabel="—" onChange={(e) => setColumn(key, e.target.value)} />
  );

  return (
    <PaginatedPopup
      isOpen
      title={t("Import settlement report")}
      subtitle={t("The report your card acquirer or payment gateway sends: each day's takings, refunds, fees and what it paid out. Lines already imported are skipped.")}
      onClose={onClose}
      maxWidthClassName="max-w-4xl"
      content={
        <form onSubmit={submit} className="flex flex-col">
          <div className="max-h-[65dvh] space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <FloatingSelect1 label={t("Report from")} name="source" value={source} options={SOURCE_OPTIONS.map((o) => ({ ...o, name: t(o.name) }))}
                includeEmptyOption={false} onChange={(e) => setSource(e.target.value as SettlementSource)} />
              <FloatingInput label={t("Provider (optional)")} name="provider" value={provider} maxLength={80}
                onChange={(e) => setProvider(e.target.value)} />
            </div>
            <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={(e) => read(e.target.files?.[0])}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-cyan-50 file:px-3 file:py-1.5 file:text-cyan-700" />
            {columns && (
              <>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FloatingInput label={t("Header row")} name="headerRow" type="number" value={String(headerRow + 1)}
                    onChange={(e) => {
                      const row = Math.max(0, Math.min(rows.length - 1, Number(e.target.value) - 1));
                      setHeaderRow(row);
                      setColumns(guessSettlementColumns(rows[row] ?? []));
                    }} />
                  {select("Takings date", "takingsDate")}
                  <FloatingSelect1 label={t("Dates are written")} name="order" value={order} options={DATE_ORDER_OPTIONS.map((o) => ({ ...o, name: t(o.name) }))}
                    includeEmptyOption={false} onChange={(e) => setOrder(e.target.value as DateOrder)} />
                  {select("Terminal", "terminal")}
                  {select("Takings (gross)", "gross")}
                  {select("Refunds", "refunds")}
                  {select("Fees", "fees")}
                  {select("Tax on fees", "feeTax")}
                  {select("Net paid out", "net")}
                  {select("Payout date", "payoutDate")}
                  {select("Payout reference", "payoutRef")}
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-2 py-1.5">{t("Takings date")}</th>
                        <th className="px-2 py-1.5">{t("Terminal")}</th>
                        <th className="px-2 py-1.5 text-right">{t("Gross")}</th>
                        <th className="px-2 py-1.5 text-right">{t("Refunds")}</th>
                        <th className="px-2 py-1.5 text-right">{t("Fees")}</th>
                        <th className="px-2 py-1.5 text-right">{t("Net")}</th>
                        <th className="px-2 py-1.5">{t("Paid out")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.slice(0, 8).map((row, index) => (
                        <tr key={index} className={settlementAddsUp(row) === false ? "bg-rose-50" : ""}>
                          <td className={`px-2 py-1 ${row.takingsDate ? "text-slate-700" : "font-medium text-rose-600"}`}>{row.takingsDate ? dateLabel(row.takingsDate) : t("can't read")}</td>
                          <td className="px-2 py-1 text-slate-500">{row.terminal}</td>
                          <td className="px-2 py-1 text-right">{row.gross != null ? money(row.gross, currency) : "—"}</td>
                          <td className="px-2 py-1 text-right text-slate-500">{row.refunds ? money(row.refunds, currency) : ""}</td>
                          <td className="px-2 py-1 text-right text-slate-500">{row.fees != null ? money(row.fees, currency) : ""}</td>
                          <td className="px-2 py-1 text-right">{row.net != null ? money(row.net, currency) : ""}</td>
                          <td className="px-2 py-1 text-slate-500">{row.payoutDate ? dateLabel(row.payoutDate) : ""}{row.payoutRef ? ` · ${row.payoutRef}` : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-slate-500">
                  {t("{count} line(s): takings {gross}, fees {fees}, paid out {net}.", {
                    count: parsed.length, gross: money(totals.gross, currency), fees: money(totals.fees, currency), net: money(totals.net, currency),
                  })}
                  {undated > 0 && <span className="text-rose-600"> {t("{count} line(s) have no readable date: check “Dates are written”.", { count: undated })}</span>}
                  {notAddingUp > 0 && <span className="text-rose-600"> {t("{count} line(s) don't add up: check the fees and tax columns.", { count: notAddingUp })}</span>}
                </p>
              </>
            )}
          </div>
          <DialogFooter onCancel={onClose} submitLabel={parsed.length ? t("Import {count} line(s)", { count: parsed.length }) : t("Import")} busy={busy}
            disabled={!ready || parsed.length === 0} />
        </form>
      }
    />
  );
};

export default BankPayoutsDialog;
