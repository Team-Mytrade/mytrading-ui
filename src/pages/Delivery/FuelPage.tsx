import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { Link, useSearchParams } from "react-router";
import { CameraIcon, CheckIcon, PencilIcon, Trash2Icon, XIcon } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { AddButton } from "../../components/common/AddButton";
import StatsCard from "../../components/common/Statscard";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import DynamicPopup from "../../components/common/Popup";
import { FloatingInput, FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";
import { companyCurrency, formatDateTime, formatMoney, formatNumber, todayIso } from "../../company/format";
import { t, useLanguage } from "../../i18n/i18n";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, ROW_ICON_BUTTON, ROW_ICON_BUTTON_DANGER, SECONDARY_BUTTON, STATS_ROW, TOOL_INPUT } from "../Payroll/hrmsUi";
import { useAuthImage } from "./proofOfDelivery";
import Co2Factors from "./Co2Factors";
import { FUEL_API, FuelBoard, FuelEntry, FuelUnit, VehicleFuel, companyNow, doubts, fuelError, fuelForm, fuelTypeLabel, newReference, tf, typedNumber,
  unitLabel } from "./fuelShared";
<<<<<<< Updated upstream
=======
import { DrawerHeader } from "../../components/common/DrawerParts";
import LoadProblem from "../../components/common/LoadProblem";
>>>>>>> Stashed changes

/**
 * Vehicle fuel (LEAD-17 step 1): what each vehicle was filled with, entered here or by drivers in Driver Mode, what it really
 * uses from one full tank to the next, and the entries that look wrong. Nothing here posts to finance.
 */

const TH = "px-3 py-2 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-gray-400";
const TD = "px-3 py-2 text-sm text-slate-700 dark:text-gray-200";
const ENOUGH = 3;

interface Draft {
  id: number | null;
  vehicleId: string;
  filledAt: string;
  quantity: string;
  amount: string;
  odometerKm: string;
  fullTank: boolean;
  station: string;
  receiptNumber: string;
  driverName: string;
  note: string;
  hasPhoto: boolean;
  reference: string;
}

const text = (value: unknown) => (value == null ? "" : String(value));
const emptyDraft = (vehicleId: string): Draft => ({ id: null, vehicleId, filledAt: companyNow(), quantity: "", amount: "", odometerKm: "", fullTank: true,
  station: "", receiptNumber: "", driverName: "", note: "", hasPhoto: false, reference: newReference() });

export default function FuelPage() {
  useLanguage();
  const { canCreate, canUpdate, canDelete } = usePermissions();
  const [from, setFrom] = useState(() => `${todayIso().slice(0, 8)}01`);
  const [to, setTo] = useState(todayIso);
  // One vehicle can be asked for in the address: the over-use alert opens the page on it
  const [params, setParams] = useSearchParams();
  const vehicleId = /^\d+$/.test(params.get("vehicle") ?? "") ? params.get("vehicle")! : "";
  const setVehicleId = (id: string) => setParams(id ? { vehicle: id } : {}, { replace: true });  const [onlyToCheck, setOnlyToCheck] = useState(false);
  const [board, setBoard] = useState<FuelBoard | null>(null);
  const [vehicles, setVehicles] = useState<{ id: number; licensePlate: string; fuelType?: string | null }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [accepting, setAccepting] = useState<FuelEntry | null>(null);
  const [deleting, setDeleting] = useState<FuelEntry | null>(null);
  const [photoOf, setPhotoOf] = useState<FuelEntry | null>(null);
  const asked = useRef(0);

  const load = useCallback(async () => {
    const mine = ++asked.current;
    setLoading(true);
    try {
      const { data } = await axios.get<FuelBoard>(FUEL_API, { params: { from, to, vehicleId: vehicleId || undefined } });
      if (mine !== asked.current) return;
      setBoard(data);
      setError(null);
    } catch (err) {
      if (mine !== asked.current) return;
      setBoard(null);
      setError(fuelError(err, tf("Could not load the fuel")));
    } finally {
      if (mine === asked.current) setLoading(false);
    }
  }, [from, to, vehicleId]);

  useEffect(() => { if (from && to) load(); }, [load, from, to]);
  useEffect(() => {
    axios.get("/v1/api/delivery/vehicles").then((r) => setVehicles(Array.isArray(r.data) ? r.data : [])).catch(() => setVehicles([]));
  }, []);

  const edit = (e: FuelEntry) => setDraft({ id: e.id, vehicleId: String(e.vehicleId), filledAt: e.filledAt.slice(0, 16), quantity: text(e.quantity),
    amount: text(e.amount), odometerKm: text(e.odometerKm), fullTank: e.fullTank, station: text(e.station), receiptNumber: text(e.receiptNumber),
    driverName: text(e.driverName), note: text(e.note), hasPhoto: e.hasPhoto, reference: "" });

  const remove = async () => {
    if (!deleting) return;
    try {
      await axios.delete(`${FUEL_API}/${deleting.id}`);
      ToasterService.success(tf("Fuel entry deleted"));
      load();
    } catch (err) {
      ToasterService.error(fuelError(err, tf("Could not delete the fuel entry")));
    } finally {
      setDeleting(null);
    }
  };

  const shown = useMemo(() => (board?.entries ?? []).filter((e) => !onlyToCheck || e.toCheck), [board, onlyToCheck]);
  const filled = Object.entries(board?.quantities ?? {}).map(([unit, n]) => `${formatNumber(n, 0)} ${unitLabel(unit as FuelUnit)}`).join(" + ") || "0";
  const fleet = board?.vehicles ?? [];

  const columns: ColumnDef<FuelEntry>[] = [
    { key: "filledAt", label: tf("Filled at"), sortable: true, minWidth: 150, render: (e) => <span className="text-sm">{formatDateTime(e.filledAt)}</span>,
      exportValueGetter: (e) => formatDateTime(e.filledAt) },
    { key: "vehiclePlate", label: t("Vehicle"), sortable: true, minWidth: 120, render: (e) => (
      <span className="text-sm font-semibold text-slate-900 dark:text-white">
        {e.vehiclePlate}
        <span className="block text-xs font-normal text-slate-500 dark:text-gray-400">{e.driverName || tf(e.source === "DRIVER" ? "By driver" : "By office")}</span>
      </span>) },
    { key: "quantity", label: tf("Filled"), sortable: true, minWidth: 110, headerClassName: "text-right", className: "text-right", render: (e) => (
      <span className="text-sm">
        {formatNumber(e.quantity)} {unitLabel(e.unit)}
        {e.fullTank && <span className="block text-xs text-slate-500 dark:text-gray-400">{tf("Full tank")}</span>}
      </span>), exportValueGetter: (e) => `${formatNumber(e.quantity)} ${unitLabel(e.unit)}` },
    { key: "amount", label: tf("Amount paid"), sortable: true, minWidth: 110, headerClassName: "text-right", className: "text-right",
      render: (e) => <span className="text-sm">{e.amount == null ? "—" : formatMoney(e.amount)}</span>, exportValueGetter: (e) => (e.amount == null ? "" : formatMoney(e.amount)) },
    { key: "odometerKm", label: tf("Odometer"), sortable: true, minWidth: 110, headerClassName: "text-right", className: "text-right",
      render: (e) => <span className="text-sm">{e.odometerKm == null ? "—" : tf("{km} km", { km: formatNumber(e.odometerKm, 0) })}</span> },
    { key: "tankPer100Km", label: tf("Last tank"), sortable: true, minWidth: 130, headerClassName: "text-right", className: "text-right",
      render: (e) => e.tankPer100Km == null ? <span className="text-sm">—</span> : (
        <span className="text-sm">
          {formatNumber(e.tankPer100Km)} {unitLabel(e.unit)} / 100 {t("km")}
          <span className="block text-xs text-slate-500 dark:text-gray-400">{tf("{km} km", { km: formatNumber(e.tankKm, 0) })}</span>
        </span>) },
    { key: "toCheck", label: tf("To check"), minWidth: 240, sortValueGetter: (e) => (e.toCheck ? 0 : 1), sortable: true,
      exportValueGetter: (e) => doubts(e).join(" "), detailFormatter: (e) => doubts(e).join(" ") || "—",
      render: (e) => {
        const why = doubts(e);
        if (why.length) return <span className="block whitespace-normal text-xs text-amber-700 dark:text-amber-300">{why.join(" ")}</span>;
        return e.checkedBy ? (
          <span className="block whitespace-normal text-xs text-slate-500 dark:text-gray-400">{tf("Checked by {name}", { name: e.checkedBy })}{e.checkNote ? `: ${e.checkNote}` : ""}</span>
        ) : <span className="text-sm">—</span>;
      } },
    { key: "actions", label: t("Action"), minWidth: 130, excludeFromDetails: true, filterable: false, headerClassName: "text-right", className: "text-right", render: (e) => (
      <div className="flex items-center justify-end gap-0.5" onClick={(x) => x.stopPropagation()}>
        {e.hasPhoto && <button type="button" className={ROW_ICON_BUTTON} title={tf("Show the photo")} aria-label={tf("Show the photo")} onClick={() => setPhotoOf(e)}><CameraIcon className="h-4 w-4" /></button>}
        {canUpdate && e.toCheck && <button type="button" className={ROW_ICON_BUTTON} title={tf("It is right")} aria-label={tf("It is right")} onClick={() => setAccepting(e)}><CheckIcon className="h-4 w-4" /></button>}
        {canUpdate && <button type="button" className={ROW_ICON_BUTTON} title={t("Edit")} aria-label={t("Edit")} onClick={() => edit(e)}><PencilIcon className="h-4 w-4" /></button>}
        {canDelete && <button type="button" className={ROW_ICON_BUTTON_DANGER} title={t("Delete")} aria-label={t("Delete")} onClick={() => setDeleting(e)}><Trash2Icon className="h-4 w-4" /></button>}
      </div>) },
  ];

  return (
    <>
      <PageMeta title={tf("Fuel")} description="What each vehicle was filled with and what it really uses" />
      <PageBreadcrumb pageTitle={tf("Fuel")} actions={
        <div className="flex flex-wrap items-center gap-2">
          <select className={TOOL_INPUT} value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} aria-label={t("Vehicle")}>
            <option value="">{tf("All vehicles")}</option>
            {vehicles.map((v) => <option key={v.id} value={v.id}>{v.licensePlate}</option>)}
          </select>
          <input type="date" className={TOOL_INPUT} value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label={t("From")} />
          <input type="date" className={TOOL_INPUT} value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label={t("To")} />
          {canCreate && <AddButton label={tf("Add fuel")} onClick={() => setDraft(emptyDraft(vehicleId))} />}
        </div>
      } />

      <div className={PAGE_BODY}>
        {error ? <LoadProblem message={error} onRetry={load} size="page" card /> : (
        <>

        <div className={STATS_ROW}>
          <StatsCard label={tf("Filled")} value={filled} gradient="from-cyan-50 to-blue-50" labelColor="text-cyan-600" />
          <StatsCard label={tf("Amount paid")} value={formatMoney(board?.amount ?? 0)} gradient="from-green-50 to-emerald-50" labelColor="text-green-600" />
          <StatsCard label={tf("Vehicles measured")} value={tf("{n} of {m}", { n: fleet.filter((v) => v.consumption?.enough).length, m: fleet.length })} />
          <StatsCard label={tf("To check")} value={board?.toCheck ?? 0} gradient="from-amber-50 to-orange-50" labelColor="text-amber-600"
            selected={onlyToCheck} onClick={() => setOnlyToCheck((v) => !v)} onRefresh={load} />
        </div>

        <div className={`${CARD} mb-4 p-4`}>
          <h2 className={CARD_TITLE}>{tf("What each vehicle uses")}</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">
            {tf("Real use is all the fuel between full tanks over the odometer's kilometres, in the year up to the end of the period. Entries to check are left out.")}
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[46rem]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-gray-700">
                  <th className={TH}>{t("Vehicle")}</th>
                  <th className={TH}>{tf("Fuel type")}</th>
                  <th className={`${TH} text-end`}>{tf("Filled")}</th>
                  <th className={`${TH} text-end`}>{tf("Amount paid")}</th>
                  <th className={`${TH} text-end`}>{tf("Real use / 100 km")}</th>
                  <th className={`${TH} text-end`}>{tf("Expected")}</th>
                  <th className={`${TH} text-end`}>{tf("Against expected")}</th>
                </tr>
              </thead>
              <tbody>{fleet.map((v) => <VehicleRow key={v.vehicleId} v={v} />)}</tbody>
            </table>
          </div>
        </div>

        <ReusableTable<FuelEntry>
          data={shown}
          columns={columns}
          loading={loading}
          pageSize={10}
          defaultSortKey="filledAt"
          defaultSortOrder="desc"
          searchFields={["vehiclePlate", "driverName", "station", "receiptNumber", "note"]}
          rowDetailsTitle={(e) => `${e.vehiclePlate} · ${formatDateTime(e.filledAt)}`}
          hiddenDetailKeys={["id", "vehicleId", "flags", "unit", "hasPhoto", "source", "fuelType", "tankKm", "fullTank", "checkedAt"]}
          detailLabels={{ station: tf("Station"), receiptNumber: tf("Receipt number"), driverName: tf("Driver") }}
          emptyState={<p className="py-10 text-center text-sm text-slate-500">{tf(onlyToCheck ? "Nothing to check in this period" : "No fuel entered in this period")}</p>}
        />
        <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
          {tf("Amounts are for information. Book the fuel bill in finance on the vehicle's cost centre as usual.")}
        </p>
        <div className="mt-4"><Co2Factors /></div>
        </>
        )}
      </div>

      {draft && <FuelDialog draft={draft} vehicles={vehicles} entries={board?.entries ?? []} onClose={() => setDraft(null)} onSaved={() => { setDraft(null); load(); }} />}
      {accepting && <AcceptDialog entry={accepting} onClose={() => setAccepting(null)} onDone={() => { setAccepting(null); load(); }} />}
      {photoOf && <PhotoDialog entry={photoOf} onClose={() => setPhotoOf(null)} />}
      <DynamicPopup
        isPopupOpen={!!deleting}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<Trash2Icon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={tf("Delete this fuel entry?")}
        subText={`${deleting ? `${deleting.vehiclePlate}, ${formatNumber(deleting.quantity)} ${unitLabel(deleting.unit)}. ` : ""}${tf("It and its photo are deleted for good.")}`}
        confirmLabel={t("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </>
  );
}

const VehicleRow = ({ v }: { v: VehicleFuel }) => {
  const real = v.consumption;
  const off = real && v.expectedPer100Km ? Math.round((real.per100Km / v.expectedPer100Km - 1) * 100) : null;
  const unit = unitLabel(v.unit);
  const over = v.overUse?.over ? v.overUse : null;
  return (
    <>
    <tr className={over ? "" : "border-b border-slate-100 dark:border-gray-800"}>
      <td className={`${TD} font-semibold`}>
        {v.vehiclePlate}
        {v.model && <span className="block text-xs font-normal text-slate-500 dark:text-gray-400">{v.model}</span>}
      </td>
      <td className={TD}>{v.fuelType ? fuelTypeLabel(v.fuelType) : <Link to="/vehicle" className="text-cyan-700 hover:underline dark:text-cyan-400">{tf("Set the fuel type")}</Link>}</td>
      <td className={`${TD} text-end`}>{v.entries ? `${formatNumber(v.quantity)} ${unit}` : "—"}</td>
      <td className={`${TD} text-end`}>{v.amount > 0 ? formatMoney(v.amount) : "—"}</td>
      <td className={`${TD} text-end`}>
        {real ? (
          <>
            <span className={real.enough ? "font-semibold" : "text-slate-500 dark:text-gray-400"}>{formatNumber(real.per100Km)} {unit}</span>
            <span className="block text-xs text-slate-500 dark:text-gray-400">
              {tf("{n} full tank(s), {km} km", { n: real.tanks, km: formatNumber(real.km, 0) })}
              {!real.enough && ` · ${tf("{n} more to rely on it", { n: ENOUGH - real.tanks })}`}
            </span>
          </>
        ) : <span className="text-xs text-slate-500 dark:text-gray-400">{tf("No full tanks measured yet")}</span>}
        {over && (
          <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
            {tf("{percent}% more than usual", { percent: over.percent })}
          </span>
        )}
      </td>
      <td className={`${TD} text-end`}>{v.expectedPer100Km ? `${formatNumber(v.expectedPer100Km)} ${unit}` : "—"}</td>
      <td className={`${TD} text-end`}>
        {off == null ? "—" : <span dir="ltr" className={real?.enough && off >= 15 ? "font-semibold text-amber-700 dark:text-amber-300" : ""}>{off > 0 ? "+" : ""}{off}%</span>}
      </td>
    </tr>
    {over && (
      <tr className="border-b border-slate-100 dark:border-gray-800">
        <td colSpan={7} className="px-3 pb-2 text-xs text-amber-800 dark:text-amber-200">
          {/* Stays in view while the table scrolls sideways */}
          <span className="sticky start-3 block max-w-[70vw] sm:max-w-2xl">
            {tf("Its last {n} full tanks ({km} km) took {recent} {unit} per 100 km, against its usual {usual}: about {extra} {unit} more. Check the load, the tyres, the entries and the engine.", {
              n: over.recentTanks, km: formatNumber(over.recentKm, 0), recent: formatNumber(over.recentPer100Km), usual: formatNumber(over.usualPer100Km),
              extra: formatNumber(over.extra, 0), unit })}
          </span>
        </td>
      </tr>
    )}
    </>
  );
};

const Dialog = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => createPortal(
  <div data-overlay-dim data-overlay className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black bg-opacity-50 p-4 backdrop-blur-sm sm:items-center">
    <div data-overlay-panel role="dialog" aria-modal="true" aria-label={title}
      className="mx-auto max-h-[calc(100vh-2rem)] w-full max-w-2xl overflow-y-auto rounded-xl bg-white shadow-xl dark:bg-[#191919]">
      <div data-overlay-header className="flex items-center justify-between border-b border-gray-100 p-5 dark:border-gray-800">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h3>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label={t("Close")}><XIcon className="h-5 w-5" /></button>
      </div>
      <div className="p-5">{children}</div>
    </div>
  </div>, document.body);

const FuelDialog = ({ draft, vehicles, entries, onClose, onSaved }: {
  draft: Draft; vehicles: { id: number; licensePlate: string; fuelType?: string | null }[]; entries: FuelEntry[]; onClose: () => void; onSaved: () => void;
}) => {
  const [form, setForm] = useState(draft);
  const [photo, setPhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof Draft) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // An entry keeps the unit it was filled in; a vehicle taken out of use stays in the list of its own entry
  const entry = entries.find((e) => e.id === form.id);
  const own = entry && !vehicles.some((v) => v.id === entry.vehicleId) ? [{ id: entry.vehicleId, licensePlate: entry.vehiclePlate, fuelType: entry.fuelType }] : [];
  const chosen = [...vehicles, ...own].find((v) => String(v.id) === form.vehicleId);
  const unit: FuelUnit = entry && String(entry.vehicleId) === form.vehicleId ? entry.unit
    : chosen?.fuelType === "CNG" ? "KG" : chosen?.fuelType === "ELECTRIC" ? "KWH" : "L";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = typedNumber(form.quantity);
    const amount = typedNumber(form.amount);
    const odometerKm = typedNumber(form.odometerKm);
    if (!form.vehicleId) return setError(tf("Choose a vehicle"));
    if (quantity == null || !(quantity > 0)) return setError(tf("Enter how much was filled"));
    if (Number.isNaN(amount)) return setError(tf("{field}: enter a number", { field: tf("Amount paid") }));
    if (odometerKm != null && !Number.isInteger(odometerKm)) return setError(tf("{field}: enter a number", { field: tf("Odometer (km)") }));
    setSaving(true);
    setError(null);
    try {
      const body = await fuelForm({ vehicleId: Number(form.vehicleId), filledAt: form.filledAt, quantity, amount, odometerKm, fullTank: form.fullTank,
        station: form.station, receiptNumber: form.receiptNumber, note: form.note, driverName: form.driverName, clientReference: form.reference }, photo);
      const { data } = form.id ? await axios.put<FuelEntry>(`${FUEL_API}/${form.id}`, body) : await axios.post<FuelEntry>(FUEL_API, body);
      const why = doubts(data);
      if (why.length) ToasterService.warning(`${tf("Fuel saved")}. ${tf("To check")}: ${why.join(" ")}`);
      else ToasterService.success(tf("Fuel saved"));
      onSaved();
    } catch (err) {
      setError(fuelError(err, tf("Could not save the fuel")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog title={tf(form.id ? "Change the fuel entry" : "Add fuel")} onClose={onClose}>
      <form onSubmit={save}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FloatingSelect label={t("Vehicle")} name="vehicleId" value={form.vehicleId} onChange={set("vehicleId")} required
            options={[...vehicles, ...own].map((v) => ({ id: String(v.id), name: v.licensePlate }))} />
          <FloatingInput label={tf("Filled at")} name="filledAt" type="datetime-local" value={form.filledAt} onChange={set("filledAt")} required />
          <FloatingInput label={tf("How much ({unit})", { unit: unitLabel(unit) })} name="quantity" inputMode="decimal" value={form.quantity} onChange={set("quantity")} required />
          <FloatingInput label={tf("Amount paid ({currency})", { currency: companyCurrency() })} name="amount" inputMode="decimal" value={form.amount} onChange={set("amount")} />
          <FloatingInput label={tf("Odometer (km)")} name="odometerKm" inputMode="numeric" value={form.odometerKm} onChange={set("odometerKm")} />
          <FloatingInput label={tf("Driver")} name="driverName" maxLength={100} value={form.driverName} onChange={set("driverName")} />
          <FloatingInput label={tf("Station")} name="station" maxLength={120} value={form.station} onChange={set("station")} />
          <FloatingInput label={tf("Receipt number")} name="receiptNumber" maxLength={60} value={form.receiptNumber} onChange={set("receiptNumber")} />
          <div className="md:col-span-2">
            <FloatingInput label={t("Note (optional)")} name="note" maxLength={500} value={form.note} onChange={set("note")} />
          </div>
        </div>
        <label className="mt-4 flex items-start gap-2 text-sm text-slate-700 dark:text-gray-200">
          <input type="checkbox" className="mt-0.5" checked={form.fullTank} onChange={(e) => setForm((f) => ({ ...f, fullTank: e.target.checked }))} />
          <span>
            {tf("Filled to the top")}
            <span className="block text-xs text-slate-500 dark:text-gray-400">{tf("Real consumption is measured from one full tank to the next, so tick it when you fill up.")}</span>
          </span>
        </label>
        <div className="mt-4">
          <label className="block text-sm text-slate-700 dark:text-gray-200" htmlFor="fuel-photo">{tf("Photo of the receipt")}</label>
          <input id="fuel-photo" type="file" accept="image/*" className="mt-1 block w-full text-sm text-slate-600 dark:text-gray-300" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          {form.hasPhoto && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{tf("A new photo replaces the one kept.")}</p>}
        </div>
        {error && <p className="mt-3 text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
        <div className="mt-5 flex flex-col justify-end gap-2 border-t border-gray-100 pt-4 dark:border-gray-800 sm:flex-row">
          <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
          <button type="submit" className={PRIMARY_BUTTON} disabled={saving}>{t(saving ? "Saving…" : "Save")}</button>
        </div>
      </form>
    </Dialog>
  );
};

const AcceptDialog = ({ entry, onClose, onDone }: { entry: FuelEntry; onClose: () => void; onDone: () => void }) => {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accept = async () => {
    setSaving(true);
    try {
      await axios.put(`${FUEL_API}/${entry.id}/checked`, { note });
      ToasterService.success(tf("Entry kept as it is"));
      onDone();
    } catch (err) {
      setError(fuelError(err, tf("Could not save the fuel")));
      setSaving(false);
    }
  };
  return (
    <Dialog title={tf("Keep this entry as it is?")} onClose={onClose}>
      <p className="text-sm font-semibold text-slate-800 dark:text-white">{entry.vehiclePlate} · {formatDateTime(entry.filledAt)} · {formatNumber(entry.quantity)} {unitLabel(entry.unit)}</p>
      <ul className="mt-2 list-disc ps-5 text-sm text-amber-700 dark:text-amber-300">{doubts(entry).map((d) => <li key={d}>{d}</li>)}</ul>
      <p className="mb-3 mt-3 text-sm text-slate-600 dark:text-gray-300">{tf("It counts in the consumption from now on. Say why if it helps (a new odometer, a second tank).")}</p>
      <FloatingInput label={t("Note (optional)")} name="note" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
      {error && <p className="mt-2 text-sm text-rose-700 dark:text-rose-400" role="alert">{error}</p>}
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={SECONDARY_BUTTON} onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className={PRIMARY_BUTTON} onClick={accept} disabled={saving}>{tf("It is right")}</button>
      </div>
    </Dialog>
  );
};

const PhotoDialog = ({ entry, onClose }: { entry: FuelEntry; onClose: () => void }) => {
  const src = useAuthImage(`${FUEL_API}/${entry.id}/photo`);
  return (
    <Dialog title={`${tf("Receipt photo")} · ${entry.vehiclePlate}`} onClose={onClose}>
      {src ? <img src={src} alt={tf("Receipt photo")} className="mx-auto max-h-[70vh] rounded-lg" />
        : <p className="py-10 text-center text-sm text-slate-500">{t("Loading…")}</p>}
    </Dialog>
  );
};
