import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Camera, Check, Download, LogIn, LogOut, RefreshCw, X } from "lucide-react";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import { ToasterService } from "../../Services/ToasterService";
import { AuthContext } from "../../context/AuthContext";
import { getSelectedTenant } from "../../access/access";
import { usePermissions } from "../../access/usePermissions";
import { formatDate, formatDateTime } from "../../company/format";
import { offlineOwner } from "../../offline/store";
import { newReference } from "../../offline/sendOnce";
import { deviceId } from "../../offline/sync";
import PunchChecks from "../../smartchecks/PunchChecks";
import {
  CrewMember, discardPunch, fetchCrew, queuePunch, readCrewPack, retryPunch, saveCrewPack, sendQueuedPunches, SentPunch, shrinkPhoto,
  useQueuedPunches,
} from "../../offline/punchQueue";
import { usePwa } from "../../pwa/pwa";
import { CARD, CARD_TITLE, PAGE_BODY, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { apiError, ATTENDANCE_API } from "./attendanceApi";
import { t, useLanguage } from "../../i18n/i18n";

/**
 * Offline Punches (backlog 10.16 LEAD-14 step 2): a site supervisor punches the crew in and out with a photo of each
 * person, with or without a connection, and approvers accept or refuse the offline punches kept to check.
 */

const API = `${ATTENDANCE_API}/offline-punches`;
const INPUT =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none dark:border-gray-700 dark:bg-gray-900 dark:text-white/90";
const CREW_DAYS = 3;

export default function OfflinePunchesPage() {
  useLanguage();
  const { canCreate, canUpdate } = usePermissions();
  const { access, user } = useContext(AuthContext);
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const owner = offlineOwner(tenant, String(user?.userId || user?.id || ""));
  const { offline } = usePwa();
  const [tab, setTab] = useState<"crew" | "check">("crew");

  return (
    <div className={PAGE_BODY}>
      <PageMeta title={t("Offline Punches")} description="Punch the crew in and out on site, and check punches taken offline" />
      <PageBreadcrumb pageTitle="Offline Punches" />
      <div className="mb-3 flex gap-1" role="tablist">
        {([["crew", t("Punch for my crew")], ["check", t("Punches to check")]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`filter-button rounded-lg px-3 py-1.5 text-sm font-medium ${tab === key ? "bg-cyan-600 text-white" : "border border-slate-300 text-slate-700 dark:border-gray-700 dark:text-gray-200"}`}>
            {label}
          </button>
        ))}
      </div>
      {tab === "crew" ? <CrewPunch owner={owner} tenant={tenant} offline={offline} canPunch={canCreate} />
        : <><ToCheck offline={offline} canDecide={canUpdate} />{!offline && <PunchChecks />}</>}
    </div>
  );
}

function CrewPunch({ owner, tenant, offline, canPunch }: { owner: string; tenant: string; offline: boolean; canPunch: boolean }) {
  const [crew, setCrew] = useState<CrewMember[]>([]);
  const [crewAt, setCrewAt] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<CrewMember | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const queued = useQueuedPunches(tenant ? owner : null).filter((q) => !!q.crew);

  const download = useCallback(async () => {
    try {
      const fresh = await fetchCrew();
      setCrew(fresh);
      setCrewAt((await saveCrewPack(owner, fresh)).at);
    } catch (e) {
      ToasterService.error(apiError(e, t("Could not download the crew")));
    }
  }, [owner]);

  useEffect(() => {
    if (!tenant) return;
    void readCrewPack(owner).then((pack) => {
      if (pack) {
        setCrew(pack.data);
        setCrewAt(pack.at);
      }
      if (!offline && (!pack || Date.now() - pack.at > 60 * 60 * 1000)) void download();
    });
  }, [owner, tenant, offline, download]);

  const sendKept = useCallback(async () => {
    const sent = await sendQueuedPunches(owner).catch(() => [] as SentPunch[]);
    const toCheck = sent.filter((s) => s.status === "TO_CHECK").length;
    if (toCheck) ToasterService.error(t("{n} punch(es) sent and kept for your manager to check", { n: toCheck }));
  }, [owner]);

  useEffect(() => {
    if (offline || !tenant) return;
    void sendKept();
    const timer = window.setInterval(() => void sendKept(), 30_000);
    return () => window.clearInterval(timer);
  }, [offline, tenant, sendKept]);

  const old = crewAt != null && Date.now() - crewAt > CREW_DAYS * 24 * 60 * 60 * 1000;
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? crew.filter((c) => `${c.name} ${c.code ?? ""}`.toLowerCase().includes(q)) : crew;
  }, [crew, search]);

  const punchNow = async (type: "IN" | "OUT") => {
    if (!picked) return;
    if (!photo) {
      ToasterService.error(t("Take a photo of the person first"));
      return;
    }
    setBusy(true);
    const position = await new Promise<GeolocationPosition | null>((resolve) =>
      navigator.geolocation ? navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }) : resolve(null));
    try {
      await queuePunch({
        reference: newReference(), owner, at: Date.now(), crew: { employeeId: picked.id, name: picked.name },
        body: {
          punchType: type, attendanceMode: "OFFICE", takenAt: new Date().toISOString(),
          latitude: position?.coords.latitude ?? null, longitude: position?.coords.longitude ?? null,
          accuracyMeters: position && Number.isFinite(position.coords.accuracy) ? Math.round(position.coords.accuracy) : null,
          photo, deviceId: deviceId(),
        },
      });
      ToasterService.success(type === "IN" ? t("{name} checked in", { name: picked.name }) : t("{name} checked out", { name: picked.name }));
      setPicked(null);
      setPhoto(null);
      if (!offline) void sendKept();
    } catch {
      ToasterService.error(t("This phone couldn't keep the punch. Free some space or try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
      <div className={`${CARD} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={CARD_TITLE}>{t("My crew")}</h2>
          <button type="button" className={SECONDARY_BUTTON} disabled={offline} onClick={() => void download()}>
            <Download size={14} /> {t("Download the crew")}
          </button>
        </div>
        <p className={`mt-1 text-xs ${old ? "text-amber-700 dark:text-amber-300" : "text-slate-500 dark:text-gray-400"}`}>
          {crewAt ? t("Downloaded {time}", { time: formatDateTime(new Date(crewAt).toISOString()) }) : t("Not downloaded yet: download it while there's a connection.")}
          {old ? ` ${t("More than 3 days old: download it again when you can.")}` : ""}
        </p>
        <input className={`${INPUT} mt-3`} placeholder={t("Search by name or code")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="mt-2 max-h-[28rem] divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
          {shown.length === 0 ? <li className="py-3 text-sm text-slate-500 dark:text-gray-400">{t("Nobody to punch for.")}</li> : shown.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => { setPicked(c); setPhoto(null); }}
                className={`flex w-full items-center justify-between px-2 py-2 text-start text-sm ${picked?.id === c.id ? "bg-cyan-50 dark:bg-cyan-950/40" : "hover:bg-slate-50 dark:hover:bg-white/5"}`}>
                <span><b className="text-slate-800 dark:text-white/90">{c.name}</b>{c.code ? <span className="ms-2 text-xs text-slate-500">{c.code}</span> : null}</span>
                <span className="text-xs text-slate-500 dark:text-gray-400">{c.designation ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-4">
        <div className={`${CARD} p-4`}>
          <h2 className={CARD_TITLE}>{picked ? picked.name : t("Pick a person")}</h2>
          {picked && canPunch && (
            <div className="mt-3 space-y-3">
              <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) shrinkPhoto(file).then(setPhoto).catch((err) => ToasterService.error(err instanceof Error ? err.message : String(err)));
                }} />
              {photo ? (
                <div className="flex items-center gap-2">
                  <img src={photo} alt={t("Punch photo")} className="h-20 w-20 rounded-lg object-cover" />
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => photoInput.current?.click()}><Camera size={14} /> {t("Take again")}</button>
                </div>
              ) : (
                <button type="button" className={SECONDARY_BUTTON} onClick={() => photoInput.current?.click()}><Camera size={14} /> {t("Take their photo")}</button>
              )}
              <div className="flex gap-2">
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || !photo} onClick={() => void punchNow("IN")}><LogIn size={14} /> {t("Check in")}</button>
                <button type="button" className={PRIMARY_BUTTON} disabled={busy || !photo} onClick={() => void punchNow("OUT")}><LogOut size={14} /> {t("Check out")}</button>
              </div>
              <p className="text-xs text-slate-500 dark:text-gray-400">{t("The punch counts from now. Without a connection it is kept on this phone and sent later.")}</p>
            </div>
          )}
        </div>

        {queued.length > 0 && (
          <div className={`${CARD} p-4`}>
            <h2 className={CARD_TITLE}>{t("Waiting on this phone")}</h2>
            <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-gray-800">
              {queued.map((q) => (
                <li key={q.reference} className="py-2">
                  <span className="text-slate-800 dark:text-white/90">{q.crew?.name}</span> · {q.body.punchType === "IN" ? t("Check-in") : t("Check-out")} · {formatDateTime(q.body.takenAt)}
                  {q.refused ? (
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-rose-700 dark:text-rose-400">{t("Not taken:")} {q.refused}</span>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => void retryPunch(q).then(sendKept)}>{t("Send again")}</button>
                      <button type="button" className={SECONDARY_BUTTON} onClick={() => void discardPunch(q)}>{t("Discard")}</button>
                    </span>
                  ) : <span className="block text-xs text-amber-700 dark:text-amber-300">{t("Waiting to send")}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

function ToCheck({ offline, canDecide }: { offline: boolean; canDecide: boolean }) {
  const [rows, setRows] = useState<SentPunch[]>([]);
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState<Record<number, string>>({});

  const load = useCallback(() => {
    setLoading(true);
    axios.get<SentPunch[]>(`${API}/to-check`).then((r) => setRows(r.data))
      .catch((e) => ToasterService.error(apiError(e, t("Could not load the punches to check"))))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { if (!offline) load(); }, [offline, load]);

  const decide = (row: SentPunch, action: "accept" | "refuse") => {
    const note = (notes[row.id] ?? "").trim();
    if (action === "refuse" && !note) {
      ToasterService.error(t("Say why the punch is refused"));
      return;
    }
    axios.post<SentPunch>(`${API}/${row.id}/${action}`, { note: note || null })
      .then(() => {
        ToasterService.success(action === "accept" ? t("Punch accepted") : t("Punch refused"));
        setRows((all) => all.filter((r) => r.id !== row.id));
      })
      .catch((e) => ToasterService.error(apiError(e, t("Could not save the decision"))));
  };

  return (
    <div className={`${CARD} p-4`}>
      <div className="flex items-center justify-between">
        <h2 className={CARD_TITLE}>{t("Offline punches waiting for a decision")}</h2>
        <button type="button" className={SECONDARY_BUTTON} disabled={offline || loading} onClick={load}><RefreshCw size={14} /> {t("Refresh")}</button>
      </div>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500 dark:text-gray-400">{loading ? t("Loading…") : t("Nothing to check.")}</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap gap-3 rounded-lg border border-slate-200 p-3 dark:border-gray-700">
              {row.hasPhoto && <PunchPhoto id={row.id} />}
              <div className="min-w-[14rem] flex-1 text-sm">
                <p className="font-medium text-slate-800 dark:text-white/90">
                  {row.employeeName} · {row.punchType === "IN" ? t("Check-in") : t("Check-out")} {formatDateTime(row.takenAt)}
                </p>
                <p className="text-xs text-slate-500 dark:text-gray-400">
                  {t("Day {date}", { date: formatDate(row.attendanceDate) })} · {t("sent {time}", { time: formatDateTime(row.receivedAt) })}
                  {row.distanceMeters != null ? ` · ${t("{m} m from the office", { m: row.distanceMeters })}` : ""}
                  {row.punchedBy ? ` · ${t("punched by {who}", { who: row.punchedBy })}` : ""}
                </p>
                <ul className="mt-1 list-disc ps-5 text-xs text-amber-800 dark:text-amber-300">
                  {row.reasons.map((r) => <li key={r}>{r}</li>)}
                </ul>
                {canDecide && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input className={`${INPUT} h-9 max-w-xs`} maxLength={300} placeholder={t("Note (needed to refuse)")} value={notes[row.id] ?? ""}
                      onChange={(e) => setNotes({ ...notes, [row.id]: e.target.value })} />
                    <button type="button" className={PRIMARY_BUTTON} onClick={() => decide(row, "accept")}><Check size={14} /> {t("Accept")}</button>
                    <button type="button" className={SECONDARY_BUTTON} onClick={() => decide(row, "refuse")}><X size={14} /> {t("Refuse")}</button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-slate-500 dark:text-gray-400">
        {t("Accepting counts the punch at the time it was taken; if the day was closed, its automatic check-out gives way. A punch that doesn't fit the day's other punches can only be refused or corrected with a regularization.")}
      </p>
    </div>
  );
}

/** The photo with the punch, read with the reader's own rights. */
function PunchPhoto({ id }: { id: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let url: string | null = null;
    axios.get(`${API}/${id}/photo`, { responseType: "blob", quiet: true } as object)
      .then((r) => { url = URL.createObjectURL(r.data as Blob); setSrc(url); })
      .catch(() => setSrc(null));
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [id]);
  return src ? <img src={src} alt={t("Punch photo")} className="h-24 w-24 rounded-lg object-cover" /> : <div className="h-24 w-24 rounded-lg bg-slate-100 dark:bg-gray-800" />;
}
