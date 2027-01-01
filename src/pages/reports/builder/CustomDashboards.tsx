import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowDownIcon, ArrowUpIcon, PencilSquareIcon, PlusIcon, TrashIcon, XMarkIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { CARD, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON } from "../../Payroll/hrmsUi";
import { BarList } from "../center/reportKit";
import { emptyDesign } from "./engine";
import { sourceOf } from "./sources";
import { CUSTOM_REPORTS_API, SavedDashboard, SavedReport, Tile, cellText, loadDesigns, tb, useCanRead } from "./builderShared";
import { periodOfDesign, useReportResult } from "./ReportBuilder";
import { askConfirm } from "../../../Services/dialogs";
import LoadProblem from "../../../components/common/LoadProblem";

const INPUT = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const TOP = 10;

/** One saved report, shown small. */
function TileView({ report, show }: { report: SavedReport | undefined; show: Tile["show"] }) {
  const canRead = useCanRead();
  const source = sourceOf(report?.design?.source);
  const design = source && report ? { ...emptyDesign(source), ...report.design } : null;
  const readable = !!source && canRead(source);
  const [period] = useState(() => (source && design ? periodOfDesign(source, design) : { preset: "all" as const, from: "", to: "" }));
  const { rows, result } = useReportResult(readable ? source : undefined, readable ? design : null, period as never);
  let body: React.ReactNode;
  if (!report || !source) body = <p className="text-sm text-slate-500">{tb("This report isn't shared with you.")}</p>;
  else if (!readable) body = <p className="text-sm text-slate-500">{tb("You can't open these records.")}</p>;
  else if (rows === null) body = <p className="text-sm text-slate-400">{tb("Loading…")}</p>;
  else if (rows === "failed" || !result) body = <p className="text-sm text-rose-600">{tb("The data could not be loaded")}</p>;
  else {
    const grouped = !!design!.groupBy;
    const figure = result.columns[grouped ? (result.splitByCurrency ? 2 : 1) : 0];
    if (show === "number") {
      const money = result.columns.find((c) => result.totals?.[c.key] !== undefined && c.kind === "money");
      const shownColumn = grouped ? figure : money;
      body = (
        <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
          {shownColumn && result.totals?.[shownColumn.key] !== undefined ? cellText(shownColumn, result.totals) : result.count.toLocaleString()}
          <span className="mt-1 block text-xs font-normal text-slate-500">
            {shownColumn && result.totals?.[shownColumn.key] !== undefined ? tb(shownColumn.label) : tb("{count} records", { count: result.count })}
          </span>
        </p>
      );
    } else if (show === "bars" && grouped) {
      body = <BarList title={tb(figure.label)} empty="Nothing matches."
        rows={result.rows.slice(0, TOP).map((r, i) => ({ key: String(i), label: `${cellText(result.columns[0], r)}${result.splitByCurrency ? ` · ${r.__currency}` : ""}`, value: Number(figure.value(r) ?? 0), display: cellText(figure, r) }))} />;
    } else {
      const columns = result.columns.slice(0, 4);
      body = result.rows.length === 0 ? <p className="text-sm text-slate-500">{tb("Nothing matches.")}</p> : (
        <table className="w-full text-sm">
          <thead><tr>{columns.map((c) => <th key={c.key} className={`pb-1 text-xs font-semibold text-slate-500 ${c.kind === "money" || c.kind === "number" ? "text-end" : "text-start"}`}>{tb(c.label)}</th>)}</tr></thead>
          <tbody>
            {result.rows.slice(0, TOP).map((r, i) => (
              <tr key={i} className="border-t border-slate-100 dark:border-gray-800">
                {columns.map((c) => <td key={c.key} dir="auto" className={`py-1 text-slate-700 dark:text-gray-200 ${c.kind === "money" || c.kind === "number" ? "text-end tabular-nums" : ""}`}>{cellText(c, r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
  }
  return (
    <section className={`${CARD} space-y-2 p-4`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{report?.name ?? "—"}</h3>
        {report && <Link to={`/report-builder?report=${report.id}`} className="text-xs font-medium text-cyan-700 hover:underline">{tb("Open in the report builder")}</Link>}
      </div>
      {body}
    </section>
  );
}

/** Reports → My dashboards (COM-5, backlog 7.1.8). */
const CustomDashboards: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const [boards, setBoards] = useState<SavedDashboard[] | null | "failed">(null);
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [open, setOpen] = useState<{ id: number | null; name: string; shared: boolean; mine: boolean; removable: boolean; tiles: Tile[] } | null>(null);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState<Tile>({ reportId: 0, show: "number" });
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => loadDesigns().then((all) => {
    setBoards(all.filter((d) => d.kind === "DASHBOARD") as SavedDashboard[]);
    setReports(all.filter((d) => d.kind === "REPORT") as SavedReport[]);
  }).catch(() => setBoards("failed")), []);
  useEffect(() => {
    void reload();
  }, [reload]);
  const wanted = Number(params.get("dashboard"));
  useEffect(() => {
    if (!wanted || !Array.isArray(boards) || open?.id === wanted) return;
    const b = boards.find((x) => x.id === wanted);
    if (b) setOpen({ id: b.id, name: b.name, shared: b.shared, mine: b.mine, removable: b.removable, tiles: Array.isArray(b.design?.tiles) ? b.design.tiles : [] });
  }, [wanted, boards, open?.id]);

  const save = async () => {
    if (!open?.name.trim()) return;
    setBusy(true);
    try {
      const body = { kind: "DASHBOARD", name: open.name.trim(), shared: open.shared, design: { tiles: open.tiles } };
      const { data } = open.id ? await axios.put<SavedDashboard>(`${CUSTOM_REPORTS_API}/${open.id}`, body) : await axios.post<SavedDashboard>(CUSTOM_REPORTS_API, body);
      ToasterService.success(tb("Saved."));
      setOpen({ ...open, id: data.id });
      setEditing(false);
      setParams({ dashboard: String(data.id) }, { replace: true });
      await reload();
    } catch (err) {
      ToasterService.error(tb("It could not be saved"), errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!open?.id || !await askConfirm(tb(open.shared ? "Remove {name}? Everyone in the company loses it." : "Remove {name}?", { name: open.name }), "Remove")) return;
    try {
      await axios.delete(`${CUSTOM_REPORTS_API}/${open.id}`);
      ToasterService.success(tb("Removed."));
      setOpen(null);
      setParams({}, { replace: true });
      await reload();
    } catch (err) {
      ToasterService.error(tb("It could not be removed"), errorText(err, "Please try again."));
    }
  };
  const moveTile = (i: number, by: number) => {
    if (!open) return;
    const tiles = [...open.tiles];
    const j = i + by;
    if (j < 0 || j >= tiles.length) return;
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    setOpen({ ...open, tiles });
  };

  const list = Array.isArray(boards) ? boards : [];
  return (
    <>
      <PageMeta title={tb("My dashboards")} description="Dashboards of your own reports" />
      <PageBreadcrumb pageTitle="My dashboards" />
      <div className="w-full space-y-4 py-4">
        <p className="max-w-3xl text-sm text-slate-600 dark:text-gray-300">{tb("Put your reports side by side: a figure, bars or the top rows of each.")}</p>
        <div className="flex flex-wrap items-center gap-2">
          {boards === null ? <span className="text-sm text-slate-400">{tb("Loading…")}</span>
            : boards === "failed" ? <LoadProblem message={tb("The saved reports could not be loaded.")} onRetry={reload} size="page" card />
              : list.map((b) => (
                <button key={b.id} type="button" aria-current={open?.id === b.id ? "true" : undefined}
                  onClick={() => { setEditing(false); setOpen(null); setParams({ dashboard: String(b.id) }, { replace: true }); }}
                  className={open?.id === b.id ? PRIMARY_BUTTON : SECONDARY_BUTTON}>
                  {b.name}{b.shared ? ` · ${tb("Shared")}` : ""}
                </button>
              ))}
          <button type="button" className={SECONDARY_BUTTON} onClick={() => { setOpen({ id: null, name: "", shared: false, mine: true, removable: true, tiles: [] }); setEditing(true); setParams({}, { replace: true }); }}>
            <PlusIcon className="h-4 w-4" /> {tb("New dashboard")}
          </button>
        </div>
        {!open ? (
          <div className={`${CARD} p-8 text-center text-sm text-slate-500`}>{tb(list.length ? "Pick one on the left, or start a new one." : "Nothing saved yet.")}</div>
        ) : (
          <>
            {editing ? (
              <section className={`${CARD} space-y-3 p-4`}>
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-gray-300" htmlFor="db-name">{tb("Name")}</label>
                    <input id="db-name" className={INPUT} maxLength={80} value={open.name} onChange={(e) => setOpen({ ...open, name: e.target.value })} />
                  </div>
                  <label className="inline-flex items-start gap-2 self-end pb-1 text-sm text-slate-700 dark:text-gray-200">
                    <input type="checkbox" className="mt-0.5" checked={open.shared} onChange={(e) => setOpen({ ...open, shared: e.target.checked })} />
                    <span>{tb("Share with everyone in the company")}<span className="block text-xs text-slate-500">{tb("They see only what their own rights show.")}</span></span>
                  </label>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-gray-800">
                  {open.tiles.map((tile, i) => (
                    <li key={i} className="flex items-center justify-between gap-2 py-1.5 text-sm text-slate-700 dark:text-gray-200">
                      <span>{reports.find((r) => r.id === tile.reportId)?.name ?? `#${tile.reportId}`} · {tb(tile.show === "number" ? "A figure" : tile.show === "bars" ? "Bars" : "Top rows")}</span>
                      <span className="flex gap-1">
                        <button type="button" className={ROW_ICON_BUTTON} aria-label={tb("Move up")} disabled={i === 0} onClick={() => moveTile(i, -1)}><ArrowUpIcon className="h-4 w-4" /></button>
                        <button type="button" className={ROW_ICON_BUTTON} aria-label={tb("Move down")} disabled={i === open.tiles.length - 1} onClick={() => moveTile(i, 1)}><ArrowDownIcon className="h-4 w-4" /></button>
                        <button type="button" className={ROW_ICON_BUTTON_DANGER} aria-label={tb("Remove")} onClick={() => setOpen({ ...open, tiles: open.tiles.filter((_, j) => j !== i) })}><XMarkIcon className="h-4 w-4" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
                {reports.length === 0 ? <p className="text-sm text-slate-500">{tb("Save a report in the report builder first.")} <Link to="/report-builder" className="font-medium text-cyan-700 hover:underline">{tb("Report builder")}</Link></p> : open.tiles.length < 12 && (
                  <div className="flex flex-wrap items-end gap-2">
                    <select aria-label={tb("Reports")} className={`${INPUT} max-w-xs`} value={adding.reportId || ""} onChange={(e) => setAdding({ ...adding, reportId: Number(e.target.value) })}>
                      <option value="" />
                      {reports.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                    <select aria-label={tb("Show as")} className={`${INPUT} max-w-40`} value={adding.show} onChange={(e) => setAdding({ ...adding, show: e.target.value as Tile["show"] })}>
                      <option value="number">{tb("A figure")}</option>
                      <option value="bars">{tb("Bars")}</option>
                      <option value="table">{tb("Top rows")}</option>
                    </select>
                    <button type="button" className={SECONDARY_BUTTON} disabled={!adding.reportId} onClick={() => setOpen({ ...open, tiles: [...open.tiles, adding] })}><PlusIcon className="h-4 w-4" /> {tb("Add tile")}</button>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => { setEditing(false); if (!open.id) setOpen(null); else { setOpen(null); void reload(); } }}>{tb("Cancel")}</button>
                  <button type="button" className={PRIMARY_BUTTON} disabled={busy || !open.name.trim()} onClick={() => void save()}>{tb("Save")}</button>
                </div>
              </section>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">{open.name}</h2>
                <span className="flex gap-2">
                  {open.removable && <button type="button" className={SECONDARY_BUTTON} onClick={() => void remove()}><TrashIcon className="h-4 w-4" /> {tb("Remove")}</button>}
                  {open.mine && <button type="button" className={SECONDARY_BUTTON} onClick={() => setEditing(true)}><PencilSquareIcon className="h-4 w-4" /> {tb("Edit")}</button>}
                </span>
              </div>
            )}
            {open.tiles.length === 0 ? <p className="text-sm text-slate-500">{tb("No tiles yet. Click Edit and add your saved reports.")}</p> : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {open.tiles.map((tile, i) => <TileView key={`${i}-${tile.reportId}-${tile.show}`} report={reports.find((r) => r.id === tile.reportId)} show={tile.show} />)}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
};

export default CustomDashboards;
