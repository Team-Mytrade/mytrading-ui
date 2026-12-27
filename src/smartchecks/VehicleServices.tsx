import { FormEvent, useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { TrashIcon } from "@heroicons/react/24/outline";
import { hasPermission, pageDenied } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { formatDate, formatNumber, todayIso } from "../company/format";
import DynamicPopup from "../components/common/Popup";
import { FloatingInput, FloatingSelect1 } from "../components/inputfeild/FloatingInput";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { language, t } from "../i18n/i18n";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";

/**
 * Vehicles: the services and repairs noted per vehicle and when the next one is due, by the kilometres and the months, and
 * what says a vehicle needs looking at sooner (smart check delivery.vehicle-service).
 */

interface Next {
  kind: string; lastOn: string; lastKm: number | null; state: "OVERDUE" | "SOON" | "LATER" | "UNKNOWN"; by: "KM" | "TIME" | null;
  dueOn: string | null; dueKm: number | null; kmLeft: number | null; learned: boolean;
}
interface Kept { id: number; kind: string; doneOn: string; odometerKm: number | null; everyKm: number | null; everyMonths: number | null; workshop: string | null; note: string | null }
interface Row {
  vehicleId: number; plate: string | null; model: string | null; odometerKm: number | null; perDay: number | null; next: Next[]; repairs: number; manyRepairs: boolean;
  fuelPercentOver: number | null; records: Kept[];
}
interface View { on: boolean; vehicles: Row[] }

const URL = "/v1/api/delivery/vehicles/services";
const KINDS: Record<string, string> = {
  GENERAL: "General service", OIL: "Oil change", TYRES: "Tyres", BRAKES: "Brakes", BATTERY: "Battery", INSPECTION: "Inspection", REPAIR: "Repair",
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Vehicle service forecast": "توقع صيانة المركبات",
  "General service": "صيانة عامة",
  "Oil change": "تغيير الزيت",
  "Tyres": "الإطارات",
  "Brakes": "المكابح",
  "Battery": "البطارية",
  "Inspection": "الفحص الفني",
  "Repair": "إصلاح",
  "No services noted yet: note the last one of each vehicle.": "لا صيانات مسجلة بعد: سجّل آخر صيانة لكل مركبة.",
  "Overdue: {overdue} · Due soon: {soon}": "متأخرة: {overdue} · قريبة: {soon}",
  "Nothing is due soon.": "لا شيء مستحق قريبًا.",
  "Note a service": "سجّل صيانة",
  "Vehicle": "المركبة",
  "What was done": "ما الذي تم",
  "Done on": "تاريخ التنفيذ",
  "Odometer (km)": "العداد (كم)",
  "Due again after (km)": "تستحق مجددًا بعد (كم)",
  "Due again after (months)": "تستحق مجددًا بعد (أشهر)",
  "Workshop": "الورشة",
  "Note": "ملاحظة",
  "The service couldn't be saved": "تعذّر حفظ الصيانة",
  "The service couldn't be deleted": "تعذّر حذف الصيانة",
  "Service noted.": "سُجّلت الصيانة.",
  "Delete this service?": "حذف هذه الصيانة؟",
  "The forecast is worked out again without it.": "سيُحسب التوقع من جديد من دونها.",
  "Overdue": "متأخرة",
  "Due soon": "قريبة",
  "due {date}": "تستحق في {date}",
  "was due {date}": "كانت تستحق في {date}",
  "expected around {date}": "متوقعة نحو {date}",
  "{km} km to go": "بقي {km} كم",
  "{km} km over": "تجاوزت بـ {km} كم",
  "due at {km} km": "تستحق عند {km} كم",
  "last done {date}": "آخر مرة {date}",
  "interval taken from earlier services": "الفترة مأخوذة من صيانات سابقة",
  "can't say yet: enter how often it is due, and the odometer": "لا يمكن التحديد بعد: أدخل كل كم تستحق، وقراءة العداد",
  "About {km} km on the odometer now": "العداد الآن نحو {km} كم",
  "{km} km a day": "{km} كم يوميًا",
  "No service noted yet.": "لا صيانة مسجلة بعد.",
  "{n} repairs in 180 days: have it looked at as a whole.": "عدد الإصلاحات خلال 180 يومًا: {n}. افحص المركبة فحصًا شاملًا.",
  "Uses {percent}% more fuel than its usual: a service may be needed sooner.": "تستهلك وقودًا أكثر من المعتاد بنسبة {percent}%: قد تحتاج إلى صيانة أبكر.",
  "Services and repairs noted ({n})": "الصيانات والإصلاحات المسجلة ({n})",
  "Delete": "حذف",
  "The odometer comes from the fuel entries and the services, plus the trips since. The day is an estimate from how far the vehicle drove in the last 90 days. What a service costs is entered as an expense in finance.": "تأتي قراءة العداد من قيود الوقود والصيانات، مضافًا إليها الرحلات بعدها. واليوم تقدير من المسافة التي قطعتها المركبة في آخر 90 يومًا. أما تكلفة الصيانة فتُدخل كمصروف في المالية.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
const km = (n: number) => formatNumber(n, 0);
const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";
const empty = () => ({ vehicleId: "", kind: "GENERAL", doneOn: todayIso(), odometerKm: "", everyKm: "", everyMonths: "", workshop: "", note: "" });

function when(n: Next): string {
  if (n.state === "UNKNOWN") return tr("can't say yet: enter how often it is due, and the odometer");
  const said: string[] = [];
  if (n.by === "KM" && n.kmLeft !== null) {
    said.push(n.kmLeft > 0 ? tr("{km} km to go", { km: km(n.kmLeft) }) : n.kmLeft < 0 ? tr("{km} km over", { km: km(-n.kmLeft) }) : tr("due at {km} km", { km: km(n.dueKm ?? 0) }));
    if (n.kmLeft > 0 && n.dueOn) said.push(tr("expected around {date}", { date: formatDate(n.dueOn) }));
  } else if (n.dueOn) {
    said.push(tr(n.state === "OVERDUE" ? "was due {date}" : "due {date}", { date: formatDate(n.dueOn) }));
  }
  return said.join(" · ");
}

/** version: changes when the vehicles on the page do, so the box reads them again. */
export default function VehicleServices({ version }: { version: unknown }) {
  const { access } = useContext(AuthContext);
  const [view, setView] = useState<View | null>(null);
  const [form, setForm] = useState<ReturnType<typeof empty> | null>(null);
  const [deleting, setDeleting] = useState<Kept | null>(null);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);

  useEffect(() => {
    let current = true;
    axios.get<View>(URL).then((r) => { if (current) setView(r.data); }).catch(() => undefined);
    return () => { current = false; };
  }, [version, round]);

  if (!view?.on) return null;
  const may = (action: "CREATE" | "DELETE") => hasPermission(access, `DELIVERY:${action}`) && !pageDenied(access, "/vehicle", action);
  const all = view.vehicles.flatMap((v) => v.next);
  const overdue = all.filter((n) => n.state === "OVERDUE").length;
  const soon = all.filter((n) => n.state === "SOON").length;
  const signs = view.vehicles.some((v) => v.manyRepairs || v.fuelPercentOver !== null);
  const summary = overdue + soon > 0 ? tr("Overdue: {overdue} · Due soon: {soon}", { overdue, soon })
    : view.vehicles.some((v) => v.records.length > 0) ? tr("Nothing is due soon.") : tr("No services noted yet: note the last one of each vehicle.");

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form || busy) return;
    const repair = form.kind === "REPAIR";
    const whole = (v: string) => (v.trim() === "" ? null : Math.round(Number(v)));
    setBusy(true);
    try {
      await axios.post(URL, {
        vehicleId: Number(form.vehicleId), kind: form.kind, doneOn: form.doneOn, odometerKm: whole(form.odometerKm),
        everyKm: repair ? null : whole(form.everyKm), everyMonths: repair ? null : whole(form.everyMonths), workshop: form.workshop || null, note: form.note || null,
      });
      ToasterService.success(tr("Service noted."));
      setForm(null);
      again();
    } catch (err) {
      ToasterService.error(apiError(err, tr("The service couldn't be saved")));
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!deleting) return;
    try {
      await axios.delete(`${URL}/${deleting.id}`);
      again();
    } catch (err) {
      ToasterService.error(apiError(err, tr("The service couldn't be deleted")));
    } finally {
      setDeleting(null);
    }
  };
  const set = (name: keyof ReturnType<typeof empty>) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setForm((f) => f && { ...f, [name]: value });
  };

  return (
    <div className="mt-4">
      <FoldBox name="vehicle-service" title={tr("Vehicle service forecast")} summary={summary} warn={overdue > 0 || signs}>
        {may("CREATE") && !form && view.vehicles.length > 0 && (
          <button type="button" data-note-service className={LINK} onClick={() => setForm(empty())}>{tr("Note a service")}</button>
        )}
        {form && (
          <form onSubmit={save} className="mb-2 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
            <div className="grid grid-cols-1 gap-x-3 sm:grid-cols-2 lg:grid-cols-4">
              <FloatingSelect1 label={tr("Vehicle")} name="serviceVehicle" required value={form.vehicleId} onChange={set("vehicleId")}
                options={view.vehicles.map((v) => ({ id: String(v.vehicleId), name: v.plate || String(v.vehicleId) }))} />
              <FloatingSelect1 label={tr("What was done")} name="serviceKind" required includeEmptyOption={false} value={form.kind} onChange={set("kind")}
                options={Object.keys(KINDS).map((k) => ({ id: k, name: tr(KINDS[k]) }))} />
              <FloatingInput label={tr("Done on")} name="serviceDoneOn" type="date" required max={todayIso()} value={form.doneOn} onChange={set("doneOn")} />
              <FloatingInput label={tr("Odometer (km)")} name="serviceOdometer" type="number" min="0" step="1" value={form.odometerKm} onChange={set("odometerKm")} />
              {form.kind !== "REPAIR" && (
                <>
                  <FloatingInput label={tr("Due again after (km)")} name="serviceEveryKm" type="number" min="100" step="1" value={form.everyKm} onChange={set("everyKm")} />
                  <FloatingInput label={tr("Due again after (months)")} name="serviceEveryMonths" type="number" min="1" max="120" step="1" value={form.everyMonths} onChange={set("everyMonths")} />
                </>
              )}
              <FloatingInput label={tr("Workshop")} name="serviceWorkshop" maxLength={120} value={form.workshop} onChange={set("workshop")} />
              <FloatingInput label={tr("Note")} name="serviceNote" maxLength={500} value={form.note} onChange={set("note")} />
            </div>
            <div className="mt-2 flex justify-end gap-3">
              <button type="button" className={LINK} onClick={() => setForm(null)}>{t("Cancel")}</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-cyan-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-cyan-700 disabled:opacity-50">{t("Save")}</button>
            </div>
          </form>
        )}
        <ul className="mt-1 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
          {view.vehicles.map((v) => (
            <li key={v.vehicleId} data-vehicle={v.vehicleId} className="space-y-0.5 py-2 text-xs text-slate-600 dark:text-gray-300">
              <p>
                <Name>{v.plate || "—"}</Name>{v.model && <> · <bdi>{v.model}</bdi></>}
                {v.odometerKm !== null && <> · {tr("About {km} km on the odometer now", { km: km(v.odometerKm) })}</>}
                {v.perDay !== null && <> · {tr("{km} km a day", { km: km(v.perDay) })}</>}
              </p>
              {v.next.length === 0 && <p className={NOTE}>{tr("No service noted yet.")}</p>}
              {v.next.map((n) => (
                <p key={n.kind} data-kind={n.kind} data-state={n.state}>
                  <span className="font-medium text-slate-800 dark:text-white">{tr(KINDS[n.kind] ?? n.kind)}</span>
                  {n.state === "OVERDUE" && <span className="font-medium text-red-700 dark:text-red-300"> · {tr("Overdue")}</span>}
                  {n.state === "SOON" && <span className={WARN}> · {tr("Due soon")}</span>}
                  {" · "}{when(n)}
                  <span className={NOTE}> · {tr("last done {date}", { date: formatDate(n.lastOn) })}{n.learned && n.state !== "UNKNOWN" && <> · {tr("interval taken from earlier services")}</>}</span>
                </p>
              ))}
              {v.manyRepairs && <p className={WARN}>{tr("{n} repairs in 180 days: have it looked at as a whole.", { n: v.repairs })}</p>}
              {v.fuelPercentOver !== null && <p className={WARN}>{tr("Uses {percent}% more fuel than its usual: a service may be needed sooner.", { percent: v.fuelPercentOver })}</p>}
              {v.records.length > 0 && (
                <details>
                  <summary className="cursor-pointer text-cyan-700 dark:text-cyan-400">{tr("Services and repairs noted ({n})", { n: v.records.length })}</summary>
                  <ul className="mt-1 space-y-0.5 ps-4">
                    {v.records.map((r) => (
                      <li key={r.id}>
                        {formatDate(r.doneOn)} · {tr(KINDS[r.kind] ?? r.kind)}
                        {r.odometerKm !== null && <> · <bdi>{km(r.odometerKm)} km</bdi></>}
                        {r.workshop && <> · <bdi>{r.workshop}</bdi></>}
                        {r.note && <> · <bdi>{r.note}</bdi></>}
                        {may("DELETE") && <> · <button type="button" className={LINK} onClick={() => setDeleting(r)}>{tr("Delete")}</button></>}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
        <p className={`mt-2 ${NOTE}`}>
          {tr("The odometer comes from the fuel entries and the services, plus the trips since. The day is an estimate from how far the vehicle drove in the last 90 days. What a service costs is entered as an expense in finance.")}
        </p>
      </FoldBox>
      <DynamicPopup
        isPopupOpen={deleting !== null}
        setIsPopupOpen={(open: boolean) => { if (!open) setDeleting(null); }}
        icon={<TrashIcon className="h-6 w-6 text-red-600" />}
        iconBg="bg-red-100"
        innerText={tr("Delete this service?")}
        subText={tr("The forecast is worked out again without it.")}
        confirmLabel={tr("Delete")}
        cancelLabel={t("Cancel")}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
        confirmBtnClass="bg-red-600 hover:bg-red-700 focus:ring-red-500 text-white"
      />
    </div>
  );
}
