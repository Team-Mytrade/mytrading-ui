import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  FuelIcon,
  MapPinIcon,
  NavigationIcon,
  PackageCheckIcon,
  PackageIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  RouteIcon,
  SmartphoneIcon,
  SquareIcon,
  TruckIcon,
  WifiOffIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import LoadProblem, { CenterMessage, MESSAGE_BUTTON } from "../../components/common/LoadProblem";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import PageMeta from "../../components/common/PageMeta";
import { PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY, PHONE_RED, Sheet } from "../../components/phone/PhoneUi";
import { canAccessPath, hasPermission, pageDenied } from "../../access/access";
import { AuthContext } from "../../context/AuthContext";
import { DASH_CARD, DASH_SUBTITLE, DashboardLayout, EmptyState, KpiCard, Panel, toneIcon } from "../Dashboard/dashboardKit";
import { PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON } from "../Payroll/hrmsUi";
import { DeliveryOrder, DeliveryStatus, StatusBadge, apiError, formatDateTime } from "./deliveryShared";
import { DRIVER_API, DriverVehicle, LocationPoint, Trip, directionsUrl } from "./trackingApi";
import { formatNumber, formatTime } from "../../company/format";
import { currentCompanyCountry } from "../../company/companyApi";
import DriverFuelSheet from "./DriverFuelSheet";
import { ago, td } from "./driverWords";
import { tf } from "./fuelShared";
import PhotoCheck from "./PhotoCheck";
import { PhotoPicker, ProofBadge, SignaturePad, SignaturePadHandle, shrinkPhoto, tp } from "./proofOfDelivery";
import { t } from "../../i18n/i18n";
import "../../styles/DriverMode.css";

// Driver Mode: the driver's phone shares the vehicle's location during a trip and updates deliveries.
// Browsers only give GPS to HTTPS pages (or localhost) and pause it when the page is in the background,
// so the screen is kept awake and the page asks the driver to keep it open.
// The cards are the dashboards' (dashboardKit); their places are in styles/DriverMode.css.

const RECORD_EVERY_MS = 10_000;   // at most one fix per 10 s ...
const RECORD_MIN_MOVE_M = 25;     // ... unless the vehicle moved 25 m
const SEND_EVERY_MS = 15_000;
const SEND_BATCH = 100;
const MAX_QUEUE = 500;
const DELIVERIES_REFRESH_MS = 60_000;
// The page says itself what happened, and the position goes out every few seconds: no "Saved successfully" (AuthContext)
const QUIET = { quiet: true } as object;
const queueKey = (tripId: number) => `driverLocationQueue:${tripId}`;

type GpsState = "idle" | "watching" | "denied" | "unavailable";

interface StatusAction {
  order: DeliveryOrder;
  status: DeliveryStatus;
}

const ACTION_LABEL: Partial<Record<DeliveryStatus, string>> = {
  IN_TRANSIT: "Start delivery",
  DELIVERED: "Delivered",
  PARTIAL: "Partly delivered",
  RETURNED: "Not delivered",
};

const metresBetween = (a: LocationPoint, b: LocationPoint) => {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
};

const readQueue = (tripId: number): LocationPoint[] => {
  try {
    return JSON.parse(localStorage.getItem(queueKey(tripId)) ?? "[]");
  } catch {
    return [];
  }
};

const writeQueue = (tripId: number, queue: LocationPoint[]) => {
  try {
    if (queue.length) localStorage.setItem(queueKey(tripId), JSON.stringify(queue));
    else localStorage.removeItem(queueKey(tripId));
  } catch {
    /* storage unavailable: the queue still lives in memory */
  }
};

const DriverMode: React.FC = () => {
  const { access } = useContext(AuthContext);
  const secure = typeof window !== "undefined" && window.isSecureContext;
  const hasGps = typeof navigator !== "undefined" && "geolocation" in navigator;

  const [vehicles, setVehicles] = useState<DriverVehicle[]>([]);
  const [vehicleId, setVehicleId] = useState("");
  const [trip, setTrip] = useState<Trip | null>(null);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [runStops, setRunStops] = useState<Map<number, RunStop>>(new Map());
  // The deliveries are being read; why they, or the vehicles, couldn't be
  const [reading, setReading] = useState(false);
  const [deliveriesFailed, setDeliveriesFailed] = useState<string | null>(null);
  const [vehiclesFailed, setVehiclesFailed] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [gps, setGps] = useState<GpsState>("idle");
  const [lastFix, setLastFix] = useState<LocationPoint | null>(null);
  const [pending, setPending] = useState(0);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [sendFailing, setSendFailing] = useState(false);
  const [wasHidden, setWasHidden] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  // LEAD-17: what was filled at the pump, for the trip's vehicle or the one chosen
  const [addingFuel, setAddingFuel] = useState(false);
  const [action, setAction] = useState<StatusAction | null>(null);
  const [remarks, setRemarks] = useState("");
  const [reason, setReason] = useState("");
  // Proof of delivery (Delivered / Partly delivered)
  const [receiverName, setReceiverName] = useState("");
  const [receiverMobile, setReceiverMobile] = useState("");
  const [signed, setSigned] = useState(false);
  const [photos, setPhotos] = useState<File[]>([]);
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState<{ sentTo: string; channels: string[]; code?: string | null } | null>(null);
  const [sendingCode, setSendingCode] = useState(false);
  const [doorFix, setDoorFix] = useState<LocationPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const signatureRef = useRef<SignaturePadHandle>(null);
  const [, setTick] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const queueRef = useRef<LocationPoint[]>([]);
  const lastRecordedRef = useRef<LocationPoint | null>(null);
  const tripRef = useRef<Trip | null>(null);
  const sendingRef = useRef(false);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  // The page is still open; the latest reading of the deliveries (an older one that answers later is dropped)
  const liveRef = useRef(true);
  const readingRef = useRef(0);

  // ================= Data =================

  const loadDeliveries = useCallback(async (forVehicle?: string) => {
    const mine = ++readingRef.current;
    const latest = () => mine === readingRef.current;
    setReading(true);
    try {
      const { data } = await axios.get<DeliveryOrder[]>(`${DRIVER_API}/deliveries`, {
        params: forVehicle ? { vehicleId: forVehicle } : {},
      });
      if (!latest()) return;
      setDeliveries(data);
      setDeliveriesFailed(null);
      // LEAD-12: today's run for the vehicle puts the deliveries in stop order with planned arrivals (none: as before)
      axios.get<DriverRun | "">(`${DRIVER_API}/run`, { params: forVehicle ? { vehicleId: forVehicle } : {}, quiet: true } as object)
        .then((r) => latest() && setRunStops(new Map((r.data ? r.data.stops : []).map((s) => [s.order.id, {
          sequence: s.sequence, plannedEta: s.liveEta ?? s.plannedEta, latitude: s.order.latitude, longitude: s.order.longitude }]))))
        .catch(() => latest() && setRunStops(new Map()));
    } catch (err) {
      if (latest()) setDeliveriesFailed(td(apiError(err, "Could not load your deliveries")));
    } finally {
      if (latest()) setReading(false);
    }
  }, []);

  const loadVehicles = useCallback(async () => {
    const { data } = await axios.get<DriverVehicle[]>(`${DRIVER_API}/vehicles`);
    setVehicles(data);
    return data;
  }, []);

  // ================= Location sharing =================

  const flush = useCallback(async () => {
    const current = tripRef.current;
    if (!current || sendingRef.current || queueRef.current.length === 0) return;
    sendingRef.current = true;
    const batch = queueRef.current.slice(0, SEND_BATCH);
    try {
      const { data } = await axios.post<Trip>(`${DRIVER_API}/trips/${current.id}/locations`, { points: batch }, QUIET);
      queueRef.current = queueRef.current.slice(batch.length);
      writeQueue(current.id, queueRef.current);
      setPending(queueRef.current.length);
      setTrip(data);
      tripRef.current = data;
      setLastSentAt(Date.now());
      setSendFailing(false);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 409) {
        // Ended elsewhere (e.g. by a dispatcher)
        stopWatching();
        writeQueue(current.id, []);
        queueRef.current = [];
        setPending(0);
        setTrip(null);
        tripRef.current = null;
        setNotice(td("This trip was ended. Start a new trip to keep sharing your location."));
      } else {
        setSendFailing(true);
      }
    } finally {
      sendingRef.current = false;
    }
  }, []);

  const onPosition = useCallback(
    (position: GeolocationPosition) => {
      const { latitude, longitude, accuracy, speed, heading } = position.coords;
      const point: LocationPoint = {
        latitude,
        longitude,
        accuracy: Number.isFinite(accuracy) ? Math.round(accuracy) : undefined,
        speedKmh: speed != null && Number.isFinite(speed) ? Math.round(speed * 3.6 * 10) / 10 : undefined,
        heading: heading != null && Number.isFinite(heading) ? Math.round(heading) : undefined,
        timestamp: position.timestamp || Date.now(),
      };
      setGps("watching");
      setLastFix(point);
      const previous = lastRecordedRef.current;
      if (previous && point.timestamp - previous.timestamp < RECORD_EVERY_MS && metresBetween(previous, point) < RECORD_MIN_MOVE_M) {
        return;
      }
      lastRecordedRef.current = point;
      queueRef.current = [...queueRef.current, point].slice(-MAX_QUEUE);
      if (tripRef.current) writeQueue(tripRef.current.id, queueRef.current);
      setPending(queueRef.current.length);
      if (queueRef.current.length >= 10) flush();
    },
    [flush]
  );

  const onPositionError = useCallback((err: GeolocationPositionError) => {
    setGps(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
  }, []);

  const requestWakeLock = useCallback(async () => {
    try {
      wakeLockRef.current = await navigator.wakeLock?.request("screen");
    } catch {
      /* not supported or refused: the driver keeps the screen on */
    }
  }, []);

  const startWatching = useCallback(
    (current: Trip) => {
      tripRef.current = current;
      queueRef.current = readQueue(current.id);
      setPending(queueRef.current.length);
      if (!secure || !hasGps) return;
      if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = navigator.geolocation.watchPosition(onPosition, onPositionError, {
        enableHighAccuracy: true,
        maximumAge: 5_000,
        timeout: 30_000,
      });
      requestWakeLock();
    },
    [secure, hasGps, onPosition, onPositionError, requestWakeLock]
  );

  const stopWatching = () => {
    if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
    wakeLockRef.current?.release?.().catch(() => undefined);
    wakeLockRef.current = null;
    setGps("idle");
  };

  // ================= Lifecycle =================

  /** The vehicles, and the trip already running: after the page was reloaded mid-trip it carries on. */
  const resume = useCallback(async () => {
    try {
      const [list, tripRes] = await Promise.all([loadVehicles(), axios.get<Trip | "">(`${DRIVER_API}/trip`)]);
      if (!liveRef.current) return;
      setVehiclesFailed(null);
      const active = tripRes.status === 200 && tripRes.data ? (tripRes.data as Trip) : null;
      if (active) {
        setTrip(active);
        setVehicleId(String(active.vehicleId));
        startWatching(active);
        void loadDeliveries();
      } else if (list.length === 1 && !list[0].trackedBy) {
        setVehicleId(String(list[0].id));
      }
    } catch (err) {
      if (liveRef.current) setVehiclesFailed(td(apiError(err, "Could not load your vehicles")));
    } finally {
      if (liveRef.current) setLoading(false);
    }
  }, [loadVehicles, loadDeliveries, startWatching]);

  useEffect(() => {
    liveRef.current = true;
    void resume();
    return () => {
      liveRef.current = false;
      if (watchIdRef.current != null) navigator.geolocation.clearWatch(watchIdRef.current);
      wakeLockRef.current?.release?.().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Send queued fixes regularly; refresh deliveries; keep the "last sent" label ticking
  useEffect(() => {
    if (!trip) return;
    const send = window.setInterval(flush, SEND_EVERY_MS);
    const refresh = window.setInterval(() => loadDeliveries(), DELIVERIES_REFRESH_MS);
    const tick = window.setInterval(() => setTick((n) => n + 1), 5_000);
    return () => {
      window.clearInterval(send);
      window.clearInterval(refresh);
      window.clearInterval(tick);
    };
  }, [trip?.id, flush, loadDeliveries]); // eslint-disable-line react-hooks/exhaustive-deps

  // Browsers pause GPS in the background: on return, take the screen lock again and send what is queued
  useEffect(() => {
    const onVisibility = () => {
      if (!tripRef.current) return;
      if (document.visibilityState === "hidden") {
        setWasHidden(true);
      } else {
        requestWakeLock();
        flush();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", flush);
    };
  }, [flush, requestWakeLock]);

  // Before a trip, show the chosen vehicle's deliveries
  useEffect(() => {
    if (trip) return;
    setDeliveries([]);
    setDeliveriesFailed(null);
    if (vehicleId) void loadDeliveries(vehicleId);
  }, [vehicleId, trip, loadDeliveries]);

  // ================= Actions =================

  const startTrip = async () => {
    if (!vehicleId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { data } = await axios.post<Trip>(`${DRIVER_API}/trips`, { vehicleId: Number(vehicleId) }, QUIET);
      setTrip(data);
      startWatching(data);
      loadDeliveries();
      loadVehicles();
    } catch (err) {
      setError(td(apiError(err, "Could not start the trip")));
    } finally {
      setBusy(false);
    }
  };

  const endTrip = async () => {
    if (!trip) return;
    setBusy(true);
    setError(null);
    await flush();
    try {
      await axios.put(`${DRIVER_API}/trips/${trip.id}/end`, null, QUIET);
      stopWatching();
      writeQueue(trip.id, []);
      queueRef.current = [];
      setPending(0);
      setTrip(null);
      tripRef.current = null;
      setConfirmEnd(false);
      setWasHidden(false);
      setNotice(td("Trip ended. {km} km recorded.", { km: formatNumber(trip.distanceKm, 1, 1) }));
      loadVehicles();
    } catch (err) {
      setError(td(apiError(err, "Could not end the trip")));
    } finally {
      setBusy(false);
    }
  };

  const needsProof = (status?: DeliveryStatus) => status === "DELIVERED" || status === "PARTIAL";

  const openAction = (order: DeliveryOrder, status: DeliveryStatus) => {
    setError(null);
    setAction({ order, status });
    setRemarks("");
    setReason("");
    setReceiverName(order.proofs?.[0]?.receiverName ?? "");
    setReceiverMobile(order.proofs?.[0]?.receiverMobile ?? "");
    setSigned(false);
    setPhotos([]);
    setCode("");
    setCodeSent(null);
    setDoorFix(null);
    // A fresh position at the door (HTTPS only); otherwise the last trip fix is used
    if (needsProof(status) && secure && hasGps) {
      setLocating(true);
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setDoorFix({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracy: Math.round(p.coords.accuracy), timestamp: p.timestamp || Date.now() });
          setLocating(false);
        },
        () => setLocating(false),
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 15_000 }
      );
    }
  };

  const sendCode = async () => {
    if (!action) return;
    if (!receiverMobile.trim()) {
      setError(tp("Enter the customer's mobile number"));
      return;
    }
    setSendingCode(true);
    setError(null);
    try {
      const { data } = await axios.post(`${DRIVER_API}/deliveries/${action.order.id}/code`, {
        mobile: receiverMobile.trim(),
        country: currentCompanyCountry(),
      }, QUIET);
      setCodeSent(data);
    } catch (err) {
      setError(td(apiError(err, "Could not send the code")));
    } finally {
      setSendingCode(false);
    }
  };

  // Delivered / partly delivered: one request with the receiver, signature, photos, position and code
  const submitProof = async () => {
    if (!action) return;
    if (receiverName.trim().length < 2) {
      setError(tp("Enter the receiver's name"));
      return;
    }
    const signature = await signatureRef.current?.toBlob();
    if (!signature && !code.trim()) {
      setError(tp("Ask the receiver to sign, or to read back the code"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      const fix = doorFix ?? lastFix;
      form.append("status", action.status);
      form.append("receiverName", receiverName.trim());
      if (receiverMobile.trim()) form.append("receiverMobile", receiverMobile.trim());
      if (remarks.trim()) form.append("remarks", remarks.trim());
      if (code.trim()) form.append("code", code.trim());
      if (fix) {
        form.append("latitude", String(fix.latitude));
        form.append("longitude", String(fix.longitude));
        if (fix.accuracy != null) form.append("accuracy", String(fix.accuracy));
      }
      if (signature) form.append("signature", signature, "signature.png");
      for (const [i, photo] of photos.entries()) {
        const small = await shrinkPhoto(photo);
        form.append("photos", small, `photo-${i + 1}.${small.type === "image/png" ? "png" : "jpg"}`);
      }
      await axios.post(`${DRIVER_API}/deliveries/${action.order.id}/proof`, form, QUIET);
      setNotice(`${action.order.deliveryOrderNumber}: ${tp("Proof of delivery saved")}`);
      setAction(null);
      loadDeliveries();
    } catch (err) {
      setError(td(apiError(err, "Could not update the delivery")));
    } finally {
      setBusy(false);
    }
  };

  const submitAction = async () => {
    if (!action) return;
    if (needsProof(action.status)) return submitProof();
    if (action.status === "RETURNED" && !reason.trim()) {
      setError(td("Say why the delivery did not go through"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await axios.put(`${DRIVER_API}/deliveries/${action.order.id}/status`, {
        status: action.status,
        remarks: remarks.trim() || undefined,
        failureReason: action.status === "RETURNED" ? reason.trim() : undefined,
        latitude: lastFix?.latitude,
        longitude: lastFix?.longitude,
      }, QUIET);
      setNotice(`${action.order.deliveryOrderNumber}: ${t(ACTION_LABEL[action.status] ?? "")}`);
      setAction(null);
      loadDeliveries();
    } catch (err) {
      setError(td(apiError(err, "Could not update the delivery")));
    } finally {
      setBusy(false);
    }
  };

  // ================= Render =================

  const selectedVehicle = vehicles.find((v) => String(v.id) === vehicleId);
  const taken = !!selectedVehicle?.trackedBy && !selectedVehicle.trackedByMe;
  const inOrder = useMemo(() => inRunOrder(deliveries, runStops), [deliveries, runStops]);
  const openDeliveries = inOrder.filter((d) => !isDone(d));
  const doneDeliveries = inOrder.filter(isDone);
  // The one on its way comes first, whatever its place on the run
  // Not read at all: the figures are not known, which is not the same as none
  const unread = !!deliveriesFailed && deliveries.length === 0;
  const next = openDeliveries.find((d) => d.status === "IN_TRANSIT") ?? openDeliveries[0];
  const sharingHealthy = !!trip && gps === "watching" && !sendFailing;
  const mayAddVehicle = hasPermission(access, "DELIVERY:CREATE") && canAccessPath(access, "/vehicle") && !pageDenied(access, "/vehicle", "CREATE");
  const refresh = () => {
    if (vehiclesFailed) return void resume();
    loadVehicles().catch(() => undefined);
    if (trip || vehicleId) void loadDeliveries(trip ? undefined : vehicleId);
  };

  return (
    <>
      <PageMeta title={t("Driver Mode")} description="Share your vehicle's location and update deliveries" />
      <PageBreadcrumb
        pageTitle="Driver Mode"
        actions={(
          <button type="button" className={TOOL_BUTTON} title={t("Refresh")} disabled={loading || reading} onClick={refresh}>
            <RefreshCwIcon className={`h-3.5 w-3.5 ${reading ? "animate-spin" : ""}`} /> <span className="max-sm:sr-only">{t("Refresh")}</span>
          </button>
        )}
      />
      <DashboardLayout
        panelClass={trip ? "dash-body--drive" : "dash-body--drive dash-body--start"}
        links={(
          <>
            {!secure && (
              <Banner tone="red" icon={<AlertTriangleIcon className="h-5 w-5" />}>
                {t("Location sharing needs a secure (HTTPS) connection. Ask your administrator to enable HTTPS for myTrading. You can still update deliveries.")}
              </Banner>
            )}
            {secure && !hasGps && (
              <Banner tone="red" icon={<AlertTriangleIcon className="h-5 w-5" />}>{t("This browser cannot share its location.")}</Banner>
            )}
            {error && !action && !confirmEnd && (
              <Banner tone="red" icon={<AlertTriangleIcon className="h-5 w-5" />} onClose={() => setError(null)}>{error}</Banner>
            )}
            {notice && (
              <Banner tone="green" icon={<CheckCircle2Icon className="h-5 w-5" />} onClose={() => setNotice(null)}>{notice}</Banner>
            )}
            {trip && gps === "denied" && (
              <Banner tone="red" icon={<MapPinIcon className="h-5 w-5" />}>
                {t("Location is blocked for this site. Allow location in the browser settings, then reload this page.")}
              </Banner>
            )}
            {trip && gps === "unavailable" && (
              <Banner tone="amber" icon={<MapPinIcon className="h-5 w-5" />}>{t("No GPS signal yet. Make sure location is switched on.")}</Banner>
            )}
            {trip && sendFailing && (
              <Banner tone="amber" icon={<WifiOffIcon className="h-5 w-5" />}>
                {t("No connection.")} {pending > 0 && td("{n} position(s) are kept on this phone and sent when you are back online.", { n: pending })}
              </Banner>
            )}
            {trip && wasHidden && (
              <Banner tone="amber" icon={<AlertTriangleIcon className="h-5 w-5" />} onClose={() => setWasHidden(false)}>{t(KEEP_OPEN)}</Banner>
            )}
            {trip && (
              <section className={`flex flex-none flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 ${DASH_CARD}`} data-trip={trip.id}>
                <span className={`grid h-11 w-11 flex-none place-items-center rounded-xl ${toneIcon(sharingHealthy ? "emerald" : "amber")}`}>
                  <TruckIcon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1 basis-52">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="text-lg font-bold leading-tight text-slate-900 dark:text-white"><bdi>{trip.vehiclePlate}</bdi></h2>
                    <span role="status"
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${sharingHealthy
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300"
                        : "bg-amber-50 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200"}`}>
                      <span className={`h-2 w-2 rounded-full ${sharingHealthy ? "bg-emerald-500 motion-safe:animate-pulse" : "bg-amber-500"}`} />
                      {td(sharingHealthy ? "Sharing location" : secure && hasGps && gps === "idle" ? "Starting GPS…" : "Location isn't shared")}
                    </span>
                  </div>
                  <p className={`mt-0.5 ${DASH_SUBTITLE}`}>{t("On trip")} · {t("Since")} {formatTime(trip.startedAt)}</p>
                  {!wasHidden && <p className={`mt-0.5 ${DASH_SUBTITLE}`}>{t(KEEP_OPEN)}</p>}
                </div>
                <div className="flex flex-none gap-2 max-sm:w-full max-sm:[&>button]:flex-1">
                  <button type="button" onClick={() => setAddingFuel(true)} className={`${SECONDARY_BUTTON} min-h-11`}>
                    <FuelIcon className="h-4 w-4" /> {tf("Add fuel")}
                  </button>
                  <button type="button" onClick={() => { setError(null); setConfirmEnd(true); }} disabled={busy} className={`${RED_BUTTON} min-h-11`}>
                    <SquareIcon className="h-4 w-4" /> {t("End Trip")}
                  </button>
                </div>
              </section>
            )}
          </>
        )}
        kpis={trip && (
          <>
            <KpiCard label={td("To deliver")} value={unread ? "—" : openDeliveries.length} icon={PackageIcon} tone={unread || openDeliveries.length ? "amber" : "emerald"} loading={reading && deliveries.length === 0}
              hint={next ? <span className="flex gap-1"><span className="flex-none">{td("Next:")}</span><span dir="auto" className="truncate">{customerOf(next)}</span></span> : <>{unread ? td("Could not load your deliveries") : td("Nothing left to deliver")}</>} />
            <KpiCard label={td("Done today")} value={unread ? "—" : doneDeliveries.length} icon={CheckCircle2Icon} tone={unread ? "amber" : "emerald"} loading={reading && deliveries.length === 0}
              hint={<>{unread ? td("Could not load your deliveries") : td("{done} of {all} deliveries", { done: doneDeliveries.length, all: deliveries.length })}</>} />
            <KpiCard label={t("Distance")} value={tf("{km} km", { km: formatNumber(trip.distanceKm, 1, 1) })} icon={RouteIcon} tone="cyan" loading={false}
              hint={<>{td("By GPS, since {time}", { time: formatTime(trip.startedAt) })}</>} />
            <KpiCard label={t("Last sent")} value={lastSentAt ? ago(lastSentAt) : pending ? td("Waiting") : "—"} icon={MapPinIcon} tone={sharingHealthy ? "cyan" : "amber"} loading={false}
              hint={<>{lastFix?.accuracy != null ? td("GPS within {m} m", { m: lastFix.accuracy }) : td("No position yet")}</>} />
          </>
        )}
      >
        {!trip && (
          <Panel title="Start a trip" icon={TruckIcon} bodyClass="flex flex-col gap-4 p-4">
            {loading ? (
              <EmptyState loading height={160}>{null}</EmptyState>
            ) : vehiclesFailed ? (
              <LoadProblem message={vehiclesFailed} onRetry={resume} size="small" />
            ) : vehicles.length === 0 ? (
              <CenterMessage icon={TruckIcon} size="small"
                title={mayAddVehicle ? td("No vehicles are set up yet") : t("No vehicles are set up yet. Ask the office to add one.")}
                hint={mayAddVehicle ? td("Add your delivery vehicles first. Drivers then choose theirs here.") : undefined}>
                {mayAddVehicle && <Link to="/vehicle" className={MESSAGE_BUTTON}><PlusIcon className="h-4 w-4" aria-hidden="true" /> {td("Add a vehicle")}</Link>}
              </CenterMessage>
            ) : (
              <>
                <p className="text-sm text-slate-600 dark:text-gray-300">{t("Choose your vehicle. Its location is shared until you end the trip.")}</p>
                <div>
                  <label className={PHONE_LABEL} htmlFor="driver-vehicle">{t("Vehicle")}</label>
                  <select id="driver-vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)} className={`${PHONE_INPUT} min-h-11`}>
                    <option value="">{t("Choose a vehicle")}</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id} disabled={!!v.trackedBy && !v.trackedByMe}>
                        {[v.licensePlate, v.model, v.trackedBy && !v.trackedByMe && td("On a trip with {name}", { name: v.trackedBy })].filter(Boolean).join(" · ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-2">
                  <button type="button" onClick={startTrip} disabled={!vehicleId || busy || taken} className={`${PRIMARY_BUTTON} min-h-12 w-full !text-base !font-semibold`}>
                    <PlayIcon className="h-5 w-5 rtl:rotate-180" /> {t(busy ? "Starting…" : "Start Trip")}
                  </button>
                  {vehicleId && (
                    <button type="button" onClick={() => setAddingFuel(true)} className={`${SECONDARY_BUTTON} min-h-11 w-full`}>
                      <FuelIcon className="h-4 w-4" /> {tf("Add fuel")}
                    </button>
                  )}
                </div>
                <ul className="space-y-3 border-t border-[var(--page-line)] pt-4">
                  <Hint icon={SmartphoneIcon}>{t(KEEP_OPEN)}</Hint>
                  <Hint icon={PackageCheckIcon}>{td("At the customer, tap Delivered, Partly or Not delivered.")}</Hint>
                </ul>
              </>
            )}
          </Panel>
        )}

        <Panel title="Deliveries" icon={PackageIcon} bodyClass="flex flex-col gap-3 p-3 sm:p-4"
          action={openDeliveries.length > 0 && <span className={COUNT}>{openDeliveries.length}</span>}>
          {!trip && !vehicleId ? (
            <Nothing icon={PackageIcon}>{td("Choose a vehicle to see its deliveries.")}</Nothing>
          ) : deliveries.length === 0 ? (
            reading ? <EmptyState loading height={160}>{null}</EmptyState>
              : deliveriesFailed ? <LoadProblem message={deliveriesFailed} onRetry={() => loadDeliveries(trip ? undefined : vehicleId)} size="small" />
                : <Nothing icon={PackageCheckIcon}>{t("No deliveries are assigned to this vehicle.")}</Nothing>
          ) : (
            <>
              {deliveriesFailed && <p className="text-xs font-medium text-amber-700 dark:text-amber-300" role="status">{td("The list may be out of date: it couldn't be read again.")}</p>}
              {!trip && <p className={DASH_SUBTITLE}>{t("Start the trip to update these deliveries.")}</p>}
              {openDeliveries.length > 0 && (
                <ul className={trip ? CARDS_WIDE : CARDS}>
                  {openDeliveries.map((order) => (
                    <DeliveryCard key={order.id} order={order} stop={runStops.get(order.id)} next={!!trip && order === next} canAct={!busy} onAction={trip ? openAction : undefined} />
                  ))}
                </ul>
              )}
              {doneDeliveries.length > 0 && (
                <>
                  <h4 className="mt-1 flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-gray-300">{td("Done today")} <span className={COUNT}>{doneDeliveries.length}</span></h4>
                  <ul className={trip ? CARDS_WIDE : CARDS}>
                    {doneDeliveries.map((order) => <DeliveryCard key={order.id} order={order} canAct={false} />)}
                  </ul>
                </>
              )}
            </>
          )}
        </Panel>
      </DashboardLayout>

      {addingFuel && (trip || vehicleId) && (
        <DriverFuelSheet
          vehicleId={trip ? trip.vehicleId : Number(vehicleId)}
          beforeSend={flush}
          onClose={() => setAddingFuel(false)}
          onSaved={(message) => { setAddingFuel(false); setNotice(message); }}
        />
      )}

      {/* End trip confirmation */}
      {confirmEnd && trip && (
        <Sheet onClose={() => { setConfirmEnd(false); setError(null); }} title={t("End this trip?")}>
          <p className="text-sm text-slate-600 dark:text-gray-300">
            {td("{plate} stops sharing its location.", { plate: trip.vehiclePlate })} {openDeliveries.length > 0 && td("Deliveries still open: {n}.", { n: openDeliveries.length })}
          </p>
          {error && <div className="mt-3"><Banner tone="red" icon={<AlertTriangleIcon className="h-5 w-5" />}>{error}</Banner></div>}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => { setConfirmEnd(false); setError(null); }} className={PHONE_PLAIN}>{t("Keep going")}</button>
            <button type="button" onClick={endTrip} disabled={busy} className={PHONE_RED}>
              {t(busy ? "Ending…" : "End Trip")}
            </button>
          </div>
        </Sheet>
      )}

      {/* Delivery status */}
      {action && (
        <Sheet onClose={() => { setAction(null); setError(null); }} title={`${t(ACTION_LABEL[action.status] ?? "")} · ${action.order.deliveryOrderNumber}`}>
          <p className="text-sm text-slate-600 dark:text-gray-300"><bdi>{action.order.customerName}</bdi></p>
          {action.status === "RETURNED" && (
            <>
              <label className={`${PHONE_LABEL} mt-4`} htmlFor="driver-reason">{t("Reason *")}</label>
              <input
                id="driver-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t("e.g. Customer not available, shop closed")}
                className={PHONE_INPUT}
              />
            </>
          )}
          {needsProof(action.status) && (
            <div className="mt-3 space-y-3" data-testid="proof-capture">
              {!secure && (
                <Banner tone="amber" icon={<AlertTriangleIcon className="h-5 w-5" />}>
                  {tp("Camera and location need HTTPS. Signature and receiver name still work; photos can be chosen from the gallery.")}
                </Banner>
              )}
              <div>
                <label className={PHONE_LABEL} htmlFor="pod-receiver">{tp("Receiver's name *")}</label>
                <input id="pod-receiver" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} maxLength={100}
                  placeholder={tp("e.g. Ahmed Ali, store keeper")} autoComplete="off"
                  className={PHONE_INPUT} />
              </div>
              <div>
                <label className={PHONE_LABEL} htmlFor="pod-mobile">{tp("Receiver's mobile")}</label>
                <input id="pod-mobile" value={receiverMobile} onChange={(e) => setReceiverMobile(e.target.value)} maxLength={30}
                  type="tel" inputMode="tel" placeholder="05x xxx xxxx" dir="ltr"
                  className={PHONE_INPUT} />
              </div>
              <div>
                <p className={PHONE_LABEL}>{tp(code.trim() ? "Signature" : "Signature *")}</p>
                <div className="mt-1"><SignaturePad ref={signatureRef} onChange={setSigned} /></div>
              </div>
              <div>
                <p className={PHONE_LABEL}>{tp("Photos")}</p>
                <PhotoPicker photos={photos} onChange={setPhotos} />
                {/* Other photos: the last answer no longer holds */}
                {photos.length > 0 && (
                  <PhotoCheck key={photos.map((p) => `${p.name}-${p.size}-${p.lastModified}`).join("|")} driver
                    photos={() => Promise.all(photos.map((p) => shrinkPhoto(p)))} />
                )}
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-gray-800">
                <p className={PHONE_LABEL}>{tp("One-time code (optional)")}</p>
                <div className="mt-1 grid grid-cols-[1fr_auto] gap-2">
                  <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric"
                    placeholder={tp("6-digit code")} aria-label={tp("6-digit code")} dir="ltr"
                    className={`${PHONE_INPUT} tracking-widest`} />
                  <button type="button" onClick={sendCode} disabled={sendingCode || busy}
                    className={SECONDARY_BUTTON}>
                    {tp(sendingCode ? "Sending…" : "Send code")}
                  </button>
                </div>
                {codeSent && (
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
                    {tp("Code sent to {to} by {channels}. Ask the receiver to read it out.", { to: codeSent.sentTo, channels: codeSent.channels.join(" + ") })}
                    {codeSent.code ? ` (${codeSent.code})` : ""}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-400">{tp("With a confirmed code, the signature is optional.")}</p>
              </div>
              <p className="text-xs text-slate-400">
                {locating ? tp("Getting your location…")
                  : (doorFix ?? lastFix) ? tp("Location: phone GPS (±{m} m)", { m: (doorFix ?? lastFix)?.accuracy ?? "?" })
                  : tp("No GPS: the trip's last position is used.")}
              </p>
            </div>
          )}
          <label className={`${PHONE_LABEL} mt-4`} htmlFor="driver-remarks">{t("Note (optional)")}</label>
          <textarea
            id="driver-remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            rows={2}
            placeholder={action.status === "DELIVERED" ? td("e.g. Signed by store manager") : ""}
            className={PHONE_INPUT}
          />
          {!needsProof(action.status) && (
            <p className="mt-2 text-xs text-slate-400">
              {t(lastFix ? "Your current location is saved with this update." : "No GPS fix yet; the trip's last position is used.")}
            </p>
          )}
          {error && <div className="mt-3"><Banner tone="red" icon={<AlertTriangleIcon className="h-5 w-5" />} onClose={() => setError(null)}>{error}</Banner></div>}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => { setAction(null); setError(null); }} className={PHONE_PLAIN}>{t("Cancel")}</button>
            <button
              type="button"
              onClick={submitAction}
              disabled={busy || (needsProof(action.status) && (receiverName.trim().length < 2 || (!signed && code.length !== 6)))}
              className={action.status === "RETURNED" ? PHONE_RED : PHONE_PRIMARY}
            >
              {t(busy ? "Saving…" : "Confirm")}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
};

/* ================= Pieces ================= */

const KEEP_OPEN = "Keep this page open while driving. Location is not shared while you use other apps.";
const COUNT = "inline-block min-w-[1.5rem] rounded-full bg-[var(--page-wash)] px-2 py-0.5 text-center text-xs font-bold tabular-nums text-[var(--page-head)]";
const CARDS = "grid gap-3 md:grid-cols-2 2xl:grid-cols-3";
const CARDS_WIDE = "grid gap-3 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";
const RED_BUTTON = "inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";

// LEAD-12: a delivery's place on today's run
interface RunStop { sequence: number; plannedEta: string | null; latitude: number | null; longitude: number | null }
// liveEta: from the van's last GPS point once the run started (step 2)
interface DriverRun { stops: { sequence: number; plannedEta: string | null; liveEta?: string | null; order: { id: number; latitude: number | null; longitude: number | null } }[] }

const isDone = (d: DeliveryOrder) => ["DELIVERED", "RETURNED", "CANCELLED"].includes(d.status);
const customerOf = (d: DeliveryOrder) => d.customerName || `${t("Customer")} #${d.customerId}`;

// Open deliveries in stop order (those off the run after them), finished ones last as before
const inRunOrder = (deliveries: DeliveryOrder[], stops: Map<number, RunStop>) => {
  if (stops.size === 0) return deliveries;
  return [...deliveries].sort((a, b) => {
    if (isDone(a) !== isDone(b)) return isDone(a) ? 1 : -1;
    return (stops.get(a.id)?.sequence ?? 9999) - (stops.get(b.id)?.sequence ?? 9999);
  });
};

const Hint: React.FC<{ icon: LucideIcon; children: React.ReactNode }> = ({ icon: Icon, children }) => (
  <li className="flex items-start gap-3 text-xs leading-5 text-slate-600 dark:text-gray-300">
    <span className="grid h-7 w-7 flex-none place-items-center rounded-lg bg-[var(--page-wash)] text-[var(--page-head)]"><Icon className="h-4 w-4" aria-hidden="true" /></span>
    <span className="pt-1">{children}</span>
  </li>
);

/** The card says in its middle that there is nothing to show. */
const Nothing: React.FC<{ icon: LucideIcon; children: React.ReactNode }> = ({ icon: Icon, children }) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-3 py-8 text-center">
    <span className="grid h-12 w-12 place-items-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-300"><Icon className="h-6 w-6" aria-hidden="true" /></span>
    <p className="max-w-md text-sm text-slate-600 dark:text-gray-300">{children}</p>
  </div>
);

const DeliveryCard: React.FC<{
  order: DeliveryOrder;
  stop?: RunStop;
  /** The one to go to now. */
  next?: boolean;
  canAct: boolean;
  /** Without it the card only shows the delivery: before the trip. */
  onAction?: (order: DeliveryOrder, status: DeliveryStatus) => void;
}> = ({ order, stop, next = false, canAct, onAction }) => {
  const done = isDone(order);
  const waiting = order.status === "PENDING" || order.status === "CONFIRMED";
  const plain = `${SECONDARY_BUTTON} min-h-11 !px-2`;
  return (
    <li data-delivery={order.status}
      className={`flex flex-col gap-3 rounded-xl border p-3.5 ${next ? "border-[rgb(var(--brand-500,6_182_212))] bg-[var(--page-hover)]" : "border-[var(--page-edge)] bg-[var(--page-paper)]"}`}>
      <div className="flex items-start gap-3">
        {stop && !done && (
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-[var(--page-wash)] text-sm font-bold tabular-nums text-[var(--page-head)]" aria-hidden="true">{stop.sequence}</span>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 break-words pt-0.5 text-sm font-semibold text-slate-900 dark:text-white"><bdi>{customerOf(order)}</bdi></p>
            <StatusBadge status={order.status} />
          </div>
          <p className={DASH_SUBTITLE}><bdi>{order.deliveryOrderNumber}</bdi> · {td("Due {date}", { date: formatDateTime(order.deliveryDate) })}</p>
          {stop && !done && (
            <p className="mt-0.5 text-xs font-semibold text-cyan-700 dark:text-cyan-300">
              {stop.plannedEta
                ? t("Stop {n} · about {time}", { n: stop.sequence, time: formatTime(stop.plannedEta) })
                : t("Stop {n}", { n: stop.sequence })}
            </p>
          )}
        </div>
      </div>

      {order.deliveryAddress && !done && (
        <a
          href={stop?.latitude != null && stop?.longitude != null ? directionsUrl(`${stop.latitude},${stop.longitude}`) : directionsUrl(order.deliveryAddress)}
          target="_blank"
          rel="noreferrer"
          className="flex min-h-11 items-center gap-2 rounded-lg bg-[var(--page-wash)] px-3 py-2 text-sm text-slate-700 hover:underline dark:text-gray-200"
        >
          <MapPinIcon className="h-4 w-4 flex-none text-cyan-600 dark:text-cyan-400" aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words"><bdi>{order.deliveryAddress}</bdi></span>
          <span className="flex flex-none items-center gap-1 text-xs font-semibold text-cyan-700 dark:text-cyan-300"><NavigationIcon className="h-3.5 w-3.5" aria-hidden="true" />{t("Navigate")}</span>
        </a>
      )}

      <div className="space-y-1">
        <p className="flex items-start gap-2 text-sm text-slate-600 dark:text-gray-300">
          <PackageIcon className="mt-0.5 h-4 w-4 flex-none text-slate-400" aria-hidden="true" />
          <span className="min-w-0 break-words">
            {order.items.map((i, at) => <React.Fragment key={i.id ?? at}>{at > 0 && " · "}<bdi>{i.productName || `#${i.productId}`} × {formatNumber(i.quantity)}</bdi></React.Fragment>)}
          </span>
        </p>
        {order.remarks && <p className={DASH_SUBTITLE}>{t("Note:")} <bdi>{order.remarks}</bdi></p>}
      </div>

      {done ? (
        (order.tracking || order.proofs?.[0]) && (
          <div className="mt-auto space-y-1">
            {order.tracking && (
              <p className={DASH_SUBTITLE}><bdi>{order.tracking.remarks || order.tracking.failureReason || t("Done")}</bdi> · {formatDateTime(order.tracking.statusUpdatedAt)}</p>
            )}
            {order.proofs?.[0] && <p><ProofBadge proof={order.proofs[0]} /></p>}
          </div>
        )
      ) : !onAction ? null : waiting ? (
        <button type="button" disabled={!canAct} onClick={() => onAction(order, "IN_TRANSIT")} className={`${next ? PRIMARY_BUTTON : SECONDARY_BUTTON} mt-auto min-h-11 w-full`}>
          <TruckIcon className="h-4 w-4 rtl:-scale-x-100" aria-hidden="true" /> {t("Start delivery")}
        </button>
      ) : (
        <div className="mt-auto space-y-2">
          <button type="button" disabled={!canAct} onClick={() => onAction(order, "DELIVERED")} className={`${PRIMARY_BUTTON} min-h-11 w-full`}>
            <CheckCircle2Icon className="h-4 w-4" aria-hidden="true" /> {t("Delivered")}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!canAct} onClick={() => onAction(order, "PARTIAL")} className={plain}>{t("Partly")}</button>
            <button type="button" disabled={!canAct} onClick={() => onAction(order, "RETURNED")} className={`${plain} !text-rose-700 dark:!text-rose-300`}>{t("Not delivered")}</button>
          </div>
        </div>
      )}
    </li>
  );
};

const BANNER = {
  red: "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200",
  amber: "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
  green: "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100",
};

const Banner: React.FC<{ tone: keyof typeof BANNER; icon: React.ReactNode; onClose?: () => void; children: React.ReactNode }> = ({ tone, icon, onClose, children }) => (
  <div className={`flex flex-none items-start gap-2 rounded-xl border px-3 py-2.5 text-sm ${BANNER[tone]}`} role={tone === "red" ? "alert" : "status"}>
    <span className="flex-none">{icon}</span>
    <span className="min-w-0 flex-1">{children}</span>
    {onClose && (
      <button type="button" onClick={onClose} className="flex-none rounded p-0.5 opacity-70 hover:opacity-100" aria-label={t("Dismiss")}><XIcon className="h-4 w-4" /></button>
    )}
  </div>
);

export default DriverMode;
