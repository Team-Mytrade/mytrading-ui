import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { CameraIcon, ChevronLeftIcon, ChevronRightIcon, MapPinIcon, PlusIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { Notice, PHONE_CARD, PHONE_GREEN, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY, Sheet } from "../../components/phone/PhoneUi";
import { ToasterService } from "../../Services/ToasterService";
import { apiError } from "../../utils/apiError";
import { formatDate, todayIso } from "../../company/format";
import { useUserDirectory, userOptions } from "../../access/useUserDirectory";
import { t } from "../../i18n/i18n";
import DictateButton from "../../voice/DictateButton";
import CallNotesPanel, { NotesParty, visitNotesLabel } from "./CallNotesPanel";
import { tv } from "./fieldVisits/visitShared";
import ShelfCheck, { SHELF_STATUS, ShelfStatus, shelfText } from "./fieldVisits/ShelfCheck";
import { useCheck } from "../../smartchecks/SmartCheckPanels";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { askText } from "../../Services/dialogs";
import { BriefButton } from "./BriefButton";
import NoteNextSteps from "./NoteNextSteps";
import { NoteView, readNote } from "./noteText";

// CRM → Visits (backlog 8.6.3 step 1): a rep's visits for the day on the phone — plan them, check in and out with
// where they are (once they agreed to share it), say how it went and add a photo. Managers see their team's.

const API = "/v1/api/crm/visits";

interface Visit {
  id: number;
  partyType: "CUSTOMER" | "LEAD";
  partyId: number;
  partyName?: string | null;
  rep: string;
  repName?: string | null;
  plannedDate: string;
  plannedTime?: string | null;
  purpose?: string | null;
  status: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  distanceMeters?: number | null;
  outcome?: string | null;
  cancelReason?: string | null;
  photoName?: string | null;
}
interface View { visit: Visit; status: string; far: boolean; minutesOnSite?: number | null; mine: boolean }
interface Consent { agreed: boolean; agreedAt?: string | null; withdrawnAt?: string | null }
interface Party { id: number; name: string }

const STATUS: Record<string, { label: string; tone: string }> = {
  PLANNED: { label: "Planned", tone: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-200" },
  CHECKED_IN: { label: "Checked in", tone: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200" },
  DONE: { label: "Done", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  MISSED: { label: "Missed", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  CANCELLED: { label: "Cancelled", tone: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200" },
};

const shiftDay = (iso: string, by: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + by);
  return d.toISOString().slice(0, 10);
};
// The service keeps check-in times in UTC without a zone
const clock = (utc?: string | null) =>
  utc ? new Date(/[zZ]|[+-]\d\d:\d\d$/.test(utc) ? utc : `${utc}Z`).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

/** Where the phone is, once; a refusal or no fix says why. */
const whereAmI = () =>
  new Promise<{ lat: number; lng: number; accuracy: number }>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error(t("This browser can't tell your location.")));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => reject(new Error(e.code === e.PERMISSION_DENIED
        ? t("Location is blocked for this site. Allow it in the browser's site settings, then try again.")
        : t("Your location could not be found. Move to an open spot and try again."))),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 },
    );
  });

export default function Visits() {
  // ?day= from an alert or My day; another alert opened while the page shows changes it again
  const [params] = useSearchParams();
  const asked = params.get("day");
  const openAt = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked)) ? asked : null;
  const [day, setDay] = useState(openAt ?? todayIso());
  useEffect(() => { if (openAt) setDay(openAt); }, [openAt]);
  const [rows, setRows] = useState<View[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [consent, setConsent] = useState<Consent | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [planning, setPlanning] = useState<Partial<{ partyType: string; partyId: string; plannedDate: string; plannedTime: string; purpose: string; rep: string }> | null>(null);
  const [asking, setAsking] = useState<View | null>(null);
  const [closing, setClosing] = useState<{ view: View; outcome: string } | null>(null);
  // What the outcome just saved says to do next (smart check crm.call-notes)
  const [next, setNext] = useState<NoteView | null>(null);
  const [repFilter, setRepFilter] = useState("");
  const [customers, setCustomers] = useState<Party[]>([]);
  const [leads, setLeads] = useState<Party[]>([]);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  // crm.call-notes: the visit's outcome read into follow-up tasks and deal changes (the visit itself is the record)
  const [notesFor, setNotesFor] = useState<{ party: NotesParty; notes: string } | null>(null);
  // field.shelf-photo: the visit's photo read for facings, gaps and price tags
  const [shelfOf, setShelfOf] = useState<View | null>(null);
  const { access } = useContext(AuthContext);
  const shelf = useCheck<ShelfStatus>(hasPermission(access, "CRM:CREATE") ? SHELF_STATUS : null);
  const { users } = useUserDirectory();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await axios.get<View[]>(API, { params: { from: day, to: day } });
      // Timed visits in time order, then those with no time
      const byTime = (v: View) => v.visit.plannedTime || "99";
      setRows((Array.isArray(res.data) ? res.data : []).slice().sort((a, b) => byTime(a).localeCompare(byTime(b)) || a.visit.id - b.visit.id));
    } catch {
      setFailed(true);
    }
  }, [day]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    axios.get<Consent>(`${API}/consent`).then((r) => setConsent(r.data)).catch(() => undefined);
  }, []);
  // The customers and leads to pick from, when planning
  useEffect(() => {
    if (!planning || customers.length || leads.length) return;
    axios.get("/v1/api/common/customers").then((r) => setCustomers((Array.isArray(r.data) ? r.data : [])
      .map((c: { id: number; customerName?: string; name?: string }) => ({ id: c.id, name: c.customerName || c.name || `#${c.id}` }))
      .sort((a: Party, b: Party) => a.name.localeCompare(b.name)))).catch(() => undefined);
    axios.get("/v1/api/crm/leads").then((r) => setLeads((Array.isArray(r.data) ? r.data : [])
      .filter((l: { status?: string; converted?: boolean }) => !l.converted && l.status !== "DISQUALIFIED")
      .map((l: { id: number; name: string; companyName?: string }) => ({ id: l.id, name: l.companyName ? `${l.name} (${l.companyName})` : l.name }))
      .sort((a: Party, b: Party) => a.name.localeCompare(b.name)))).catch(() => undefined);
  }, [planning, customers.length, leads.length]);

  const team = useMemo(() => (rows ?? []).some((r) => !r.mine), [rows]);
  const shown = (rows ?? []).filter((r) => !repFilter || r.visit.rep.toLowerCase() === repFilter.toLowerCase());
  const reps = Array.from(new Map((rows ?? []).map((r) => [r.visit.rep.toLowerCase(), r.visit.repName || r.visit.rep])).entries());

  const replace = (view: View) => setRows((cur) => (cur ?? []).map((r) => (r.visit.id === view.visit.id ? view : r)));
  const failedWith = (err: unknown, fallback: string) => ToasterService.error(t(apiError(err, fallback)));

  const checkIn = async (view: View) => {
    if (!consent?.agreed) {
      setAsking(view);
      return;
    }
    await checkInAgreed(view);
  };

  const agreeAndCheckIn = async () => {
    const view = asking;
    setAsking(null);
    try {
      const res = await axios.post<Consent>(`${API}/consent`, {}, { quiet: true } as object);
      setConsent(res.data);
      if (view) await checkInAgreed(view);
    } catch (err) {
      failedWith(err, "Could not save your choice");
    }
  };
  const checkInAgreed = async (view: View) => {
    try {
      setBusy(view.visit.id);
      const spot = await whereAmI();
      const res = await axios.post<View>(`${API}/${view.visit.id}/check-in`, spot);
      replace(res.data);
      ToasterService.success(t("Checked in at {name}", { name: view.visit.partyName || "" }));
    } catch (err) {
      if (err instanceof Error && !(err as { response?: unknown }).response) ToasterService.error(err.message);
      else failedWith(err, "Could not check in");
    } finally {
      setBusy(null);
    }
  };

  const checkOut = async () => {
    if (!closing) return;
    const { view, outcome } = closing;
    try {
      setBusy(view.visit.id);
      // Where they are, if they share it; a lost fix doesn't stop the check-out
      const spot = consent?.agreed ? await whereAmI().catch(() => null) : null;
      const res = await axios.post<View>(`${API}/${view.visit.id}/check-out`, { ...(spot ?? {}), outcome });
      replace(res.data);
      setClosing(null);
      ToasterService.success(t("Visit saved"));
      setNext(await readNote("visits", view.visit.id));
    } catch (err) {
      failedWith(err, "Could not check out");
    } finally {
      setBusy(null);
    }
  };

  const addPhoto = async (view: View, file?: File | null) => {
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    try {
      setBusy(view.visit.id);
      const res = await axios.post<View>(`${API}/${view.visit.id}/photo`, body);
      replace(res.data);
      ToasterService.success(t("Photo added"));
    } catch (err) {
      failedWith(err, "Could not add the photo");
    } finally {
      setBusy(null);
    }
  };

  const showPhoto = async (view: View) => {
    try {
      const res = await axios.get(`${API}/${view.visit.id}/photo`, { responseType: "blob" });
      setPhotoUrl(URL.createObjectURL(res.data));
    } catch (err) {
      failedWith(err, "Could not open the photo");
    }
  };

  const cancel = async (view: View) => {
    const reason = await askText(t("Why is the visit cancelled? (optional)"));
    if (reason === null) return;
    try {
      setBusy(view.visit.id);
      replace((await axios.post<View>(`${API}/${view.visit.id}/cancel`, { reason })).data);
    } catch (err) {
      failedWith(err, "Could not cancel the visit");
    } finally {
      setBusy(null);
    }
  };

  const savePlan = async () => {
    if (!planning) return;
    try {
      await axios.post(API, {
        partyType: planning.partyType || "CUSTOMER",
        partyId: planning.partyId ? Number(planning.partyId) : null,
        plannedDate: planning.plannedDate || null,
        plannedTime: planning.plannedTime ? `${planning.plannedTime}:00` : null,
        purpose: planning.purpose || null,
        rep: planning.rep || null,
      });
      ToasterService.success(t("Visit planned"));
      if (planning.plannedDate && planning.plannedDate !== day) setDay(planning.plannedDate);
      else void load();
      setPlanning(null);
    } catch (err) {
      failedWith(err, "Could not plan the visit");
    }
  };

  const withdraw = async () => {
    try {
      setConsent((await axios.post<Consent>(`${API}/consent/withdraw`, {})).data);
      ToasterService.success(t("Your location is no longer shared"));
    } catch (err) {
      failedWith(err, "Could not save your choice");
    }
  };

  const isToday = day === todayIso();
  const pick = planning?.partyType === "LEAD" ? leads : customers;

  return (
    <>
      <PageMeta title={t("Visits")} description={t("Plan visits and check in and out on the phone")} />
      <PageBreadcrumb pageTitle={t("Visits")} />
      <div className="space-y-3 px-3 pb-10" data-visits>
        {/* One under the other on a phone, one row on a wide screen */}
        <div className="space-y-3 lg:flex lg:items-center lg:gap-4 lg:space-y-0">
        <div className="flex items-center justify-between gap-2 lg:w-80">
          <button type="button" onClick={() => setDay(shiftDay(day, -1))} aria-label={t("Previous day")}
            className="rounded-xl border border-slate-300 p-2.5 text-slate-600 dark:border-gray-700 dark:text-gray-300"><ChevronLeftIcon className="h-5 w-5 rtl:rotate-180" /></button>
          <div className="text-center">
            <div className="text-base font-semibold text-slate-800 dark:text-gray-100">{isToday ? t("Today") : formatDate(day)}</div>
            {!isToday && <button type="button" onClick={() => setDay(todayIso())} className="text-xs font-semibold text-cyan-700">{t("Back to today")}</button>}
          </div>
          <button type="button" onClick={() => setDay(shiftDay(day, 1))} aria-label={t("Next day")}
            className="rounded-xl border border-slate-300 p-2.5 text-slate-600 dark:border-gray-700 dark:text-gray-300"><ChevronRightIcon className="h-5 w-5 rtl:rotate-180" /></button>
        </div>

        <button type="button" className={`${PHONE_PRIMARY} lg:order-last lg:!w-auto lg:px-6`} onClick={() => setPlanning({ partyType: "CUSTOMER", plannedDate: day < todayIso() ? todayIso() : day })}>
          <PlusIcon className="h-5 w-5" /> {t("Plan a visit")}
        </button>
        <Link to={`/crm-visit-map?day=${day}`} data-to-map
          className="flex items-center justify-center gap-1.5 text-sm lg:me-auto font-semibold text-cyan-700 dark:text-cyan-300">
          <MapPinIcon className="h-4 w-4" /> {tv("See this day on the map")}
        </Link>

        {team && reps.length > 1 && (
          <select aria-label={t("Rep")} className={`${PHONE_INPUT} lg:!w-64`} value={repFilter} onChange={(e) => setRepFilter(e.target.value)}>
            <option value="">{t("Everyone")}</option>
            {reps.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
          </select>
        )}
        </div>

        {failed && <Notice tone="red">{t("The visits could not be loaded.")} <button type="button" className="font-semibold underline" onClick={() => void load()}>{t("Try again")}</button></Notice>}
        {rows && shown.length === 0 && <Notice tone="slate">{t("No visits on this day.")}</Notice>}

        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((view) => {
          const v = view.visit;
          const s = STATUS[view.status] ?? STATUS.PLANNED;
          return (
            <article key={v.id} className={PHONE_CARD} data-visit={view.status}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-semibold text-slate-900 dark:text-gray-100">{v.partyName}</h3>
                  <p className="text-xs text-slate-500">
                    {[t(v.partyType === "LEAD" ? "Lead" : "Customer"), v.plannedTime ? v.plannedTime.slice(0, 5) : null, view.mine ? null : v.repName || v.rep].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${s.tone}`}>{t(s.label)}</span>
              </div>
              {v.purpose && <p className="mt-2 text-sm text-slate-700 dark:text-gray-300">{v.purpose}</p>}
              {(v.checkInAt || v.checkOutAt) && (
                <p className="mt-2 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1"><MapPinIcon className="h-3.5 w-3.5" />{t("In {time}", { time: clock(v.checkInAt) })}</span>
                  {v.checkOutAt && <span>{t("Out {time}", { time: clock(v.checkOutAt) })}</span>}
                  {view.minutesOnSite != null && <span>{t("{count} min on site", { count: String(view.minutesOnSite) })}</span>}
                  {v.distanceMeters != null && (
                    <span className={view.far ? "font-semibold text-amber-700" : ""}>
                      {view.far ? t("{metres} m from the usual place", { metres: String(v.distanceMeters) }) : t("At the usual place")}
                    </span>
                  )}
                </p>
              )}
              {v.outcome && <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:bg-white/5 dark:text-gray-200">{v.outcome}</p>}
              {v.outcome && view.mine && view.status === "DONE" && v.outcome.trim().length >= 10 && (
                <button type="button" className="mt-1 text-sm font-semibold text-cyan-700" data-visit-notes
                  onClick={() => setNotesFor({ party: { kind: v.partyType, id: v.partyId, name: v.partyName ?? undefined }, notes: v.outcome ?? "" })}>
                  {visitNotesLabel()}
                </button>
              )}
              {v.cancelReason && <p className="mt-2 text-xs text-slate-500">{v.cancelReason}</p>}

              <div className="mt-3 grid gap-2">
                {(view.status === "PLANNED" || view.status === "CHECKED_IN") && <BriefButton kind={v.partyType === "LEAD" ? "leads" : "customers"} id={v.partyId} variant="wide" />}
                {view.mine && view.status === "PLANNED" && isToday && (
                  <button type="button" className={PHONE_GREEN} disabled={busy === v.id} onClick={() => void checkIn(view)} data-check-in>
                    <MapPinIcon className="h-5 w-5" /> {t(busy === v.id ? "Finding your location…" : "Check in")}
                  </button>
                )}
                {view.mine && view.status === "CHECKED_IN" && (
                  <button type="button" className={PHONE_PRIMARY} disabled={busy === v.id} onClick={() => setClosing({ view, outcome: "" })} data-check-out>
                    {t("Check out")}
                  </button>
                )}
                {view.mine && (view.status === "CHECKED_IN" || view.status === "DONE") && (
                  <label className={`${PHONE_PLAIN} cursor-pointer`}>
                    <CameraIcon className="h-5 w-5" /> {t(v.photoName ? "Replace the photo" : "Add a photo")}
                    <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden"
                      onChange={(e) => { void addPhoto(view, e.target.files?.[0]); e.target.value = ""; }} />
                  </label>
                )}
                {v.photoName && (
                  <button type="button" className="text-sm font-semibold text-cyan-700" onClick={() => void showPhoto(view)}>{t("See the photo")}</button>
                )}
                {v.photoName && shelf?.on && (
                  <button type="button" className="text-sm font-semibold text-cyan-700 dark:text-cyan-300" onClick={() => setShelfOf(view)} data-shelf-check>{shelfText("Check the shelf")}</button>
                )}
                {view.status === "MISSED" && view.mine && (
                  <button type="button" className={PHONE_PLAIN} onClick={() => setPlanning({ partyType: v.partyType, partyId: String(v.partyId), plannedDate: todayIso(), purpose: v.purpose || "" })}>
                    {t("Plan it again")}
                  </button>
                )}
                {(view.status === "PLANNED" || view.status === "MISSED") && (
                  <button type="button" className="text-sm font-semibold text-rose-600" disabled={busy === v.id} onClick={() => void cancel(view)}>{t("Cancel the visit")}</button>
                )}
              </div>
            </article>
          );
        })}        </div>


        <p className="pt-2 text-center text-xs text-slate-500">
          {consent?.agreed ? (
            <>
              {t("Your location is taken only when you check in and out.")}{" "}
              <button type="button" className="font-semibold text-cyan-700" onClick={() => void withdraw()}>{t("Stop sharing")}</button>
            </>
          ) : t("Your location is shared only after you agree, at your first check-in.")}
        </p>
      </div>

      {asking && (
        <Sheet title={t("Share your location at visits?")} onClose={() => setAsking(null)}>
          <div className="space-y-3 text-sm text-slate-700 dark:text-gray-300">
            <p>{t("When you check in and out of a visit, your location is saved with it, so your manager and your company's CRM administrators can see you were at the customer's. Colleagues who can see your visits see only the times and how far you were from the customer's usual place. It is never taken at other times.")}</p>
            <p>{t("You can stop sharing at any time at the foot of this page; then you can't check in until you agree again.")}</p>
            <button type="button" className={PHONE_GREEN} onClick={() => void agreeAndCheckIn()} data-agree>{t("Agree and check in")}</button>
            <button type="button" className={PHONE_PLAIN} onClick={() => setAsking(null)}>{t("Not now")}</button>
          </div>
        </Sheet>
      )}

      {closing && (
        <Sheet title={t("How did the visit go?")} onClose={() => setClosing(null)}>
          <label className="block">
            <span className={PHONE_LABEL}>{t("Outcome")}</span>
            <textarea className={`${PHONE_INPUT} min-h-[110px]`} maxLength={1000} value={closing.outcome} data-outcome
              placeholder={t("What was agreed, what to do next")}
              onChange={(e) => setClosing({ ...closing, outcome: e.target.value })} />
          </label>
          <DictateButton className="mt-2" value={closing.outcome} maxLength={1000} disabled={busy === closing.view.visit.id}
            onChange={(text) => setClosing((c) => (c ? { ...c, outcome: text } : c))} />
          <button type="button" className={`${PHONE_PRIMARY} mt-3`} disabled={busy === closing.view.visit.id || !closing.outcome.trim()} onClick={() => void checkOut()} data-save-out>
            {t("Check out")}
          </button>
        </Sheet>
      )}

      {next && <NoteNextSteps view={next} onClose={() => setNext(null)} />}

      {planning && (
        <Sheet title={t("Plan a visit")} onClose={() => setPlanning(null)}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Visit")}>
              {(["CUSTOMER", "LEAD"] as const).map((type) => (
                <button key={type} type="button" aria-pressed={planning.partyType === type}
                  onClick={() => setPlanning({ ...planning, partyType: type, partyId: "" })}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-semibold ${planning.partyType === type ? "border-cyan-500 bg-cyan-50 text-cyan-800 dark:bg-cyan-950/40 dark:text-cyan-200" : "border-slate-300 text-slate-600 dark:border-gray-700 dark:text-gray-300"}`}>
                  {t(type === "LEAD" ? "Lead" : "Customer")}
                </button>
              ))}
            </div>
            <label className="block">
              <span className={PHONE_LABEL}>{t(planning.partyType === "LEAD" ? "Lead" : "Customer")}</span>
              <select className={PHONE_INPUT} value={planning.partyId || ""} onChange={(e) => setPlanning({ ...planning, partyId: e.target.value })} data-party>
                <option value="">{t("Choose…")}</option>
                {pick.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className={PHONE_LABEL}>{t("Day")}</span>
                <input type="date" className={PHONE_INPUT} min={todayIso()} value={planning.plannedDate || ""} onChange={(e) => setPlanning({ ...planning, plannedDate: e.target.value })} />
              </label>
              <label className="block">
                <span className={PHONE_LABEL}>{t("Time (optional)")}</span>
                <input type="time" className={PHONE_INPUT} value={planning.plannedTime || ""} onChange={(e) => setPlanning({ ...planning, plannedTime: e.target.value })} />
              </label>
            </div>
            <label className="block">
              <span className={PHONE_LABEL}>{t("Purpose (optional)")}</span>
              <input className={PHONE_INPUT} maxLength={300} value={planning.purpose || ""} onChange={(e) => setPlanning({ ...planning, purpose: e.target.value })} />
            </label>
            {users.length > 1 && (
              <label className="block">
                <span className={PHONE_LABEL}>{t("Who visits")}</span>
                <select className={PHONE_INPUT} value={planning.rep || ""} onChange={(e) => setPlanning({ ...planning, rep: e.target.value })}>
                  <option value="">{t("Me")}</option>
                  {userOptions(users).filter((o) => o.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
            )}
            <button type="button" className={PHONE_PRIMARY} disabled={!planning.partyId || !planning.plannedDate} onClick={() => void savePlan()} data-save-plan>
              {t("Plan the visit")}
            </button>
          </div>
        </Sheet>
      )}

      {photoUrl && (
        <Sheet title={t("Visit photo")} onClose={() => { URL.revokeObjectURL(photoUrl); setPhotoUrl(null); }}>
          <img src={photoUrl} alt={t("Visit photo")} className="max-h-[70vh] w-full rounded-xl object-contain" />
        </Sheet>
      )}

      {shelfOf && (
        <ShelfCheck visitId={shelfOf.visit.id} message={shelf?.message ?? null} onClose={() => setShelfOf(null)}
          onUse={shelfOf.mine && shelfOf.status === "CHECKED_IN" ? (text) => { setClosing({ view: shelfOf, outcome: text }); setShelfOf(null); } : undefined} />
      )}

      <CallNotesPanel isOpen={notesFor != null} onClose={() => setNotesFor(null)} party={notesFor?.party} log={false} initialNotes={notesFor?.notes ?? ""} />
    </>
  );
}
