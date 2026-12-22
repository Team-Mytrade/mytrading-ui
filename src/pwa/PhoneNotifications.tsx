import { useCallback, useContext, useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { formatDateTime } from "../company/format";
import { CATEGORY_LABELS } from "../notifications/notificationsApi";
import { t } from "../i18n/i18n";
import { PushDevice, PushObstacle, PushStatus, pushHere, pushObstacle, pushSettled, pushStatus, removePushDevice, testPush, turnOffPush, turnOnPush } from "./push";

const OBSTACLES: Record<PushObstacle, string> = {
  insecure: "Notifications need MyTrade opened at a secure address (https). Ask your administrator.",
  iphone: "On an iPhone or iPad, first add MyTrade to the Home Screen (Share → Add to Home Screen), open it from its icon, then turn notifications on here.",
  unsupported: "This browser can't show notifications from MyTrade. Try Chrome, Edge, Firefox or Safari.",
  blocked: "Notifications from MyTrade are blocked in this browser. Allow them in the browser's site settings, then come back.",
  noWorker: "Notifications work in the published app only, not on a developer's server.",
};

export interface PushState {
  /** Null while it is being found out, or when the notification service gave no answer. */
  status: PushStatus | null;
  obstacle: PushObstacle | null;
  /** This phone or browser in the person's list; null when notifications are off here. */
  here: PushDevice | null;
  busy: boolean;
  turnOn: () => Promise<boolean>;
  turnOff: () => Promise<void>;
  remove: (device: PushDevice) => Promise<void>;
  test: () => Promise<void>;
}

/** Phone notifications of the signed-in person, on this device and their others. */
export const usePush = (enabled = true): PushState => {
  const { user } = useContext(AuthContext);
  const owner = String(user?.userId || user?.id || "");
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [here, setHere] = useState<PushDevice | null>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback(async (next: PushStatus) => {
    setHere(await pushHere(next).catch(() => null));
    setStatus(next);
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    pushSettled().then(pushStatus).then((next) => (live ? show(next) : undefined)).catch(() => live && setStatus(null));
    return () => {
      live = false;
    };
  }, [enabled, show]);

  const run = async (work: () => Promise<void>, failed: string): Promise<boolean> => {
    setBusy(true);
    try {
      await work();
      return true;
    } catch (err) {
      const own = err instanceof Error && !(err as { isAxiosError?: boolean }).isAxiosError ? err.message : "";
      ToasterService.error(own || t(apiError(err, failed)));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return {
    status, here, busy, obstacle: pushObstacle(),
    turnOn: () => run(async () => {
      await show(await turnOnPush(status?.publicKey ?? "", owner));
      ToasterService.success(t("Notifications are on for this device."));
    }, "Notifications couldn't be turned on"),
    turnOff: async () => void (await run(async () => {
      await show(await turnOffPush());
      ToasterService.success(t("Notifications are off for this device."));
    }, "Notifications couldn't be turned off")),
    remove: async (device) => void (await run(async () => show(await removePushDevice(device.id)), "The device couldn't be removed")),
    test: async () => void (await run(async () => {
      const result = await testPush();
      if (result.sent) ToasterService.success(t("Test sent. It should appear in a moment."));
      else ToasterService.error(t("The test didn't go through"), result.detail ? t(result.detail) : undefined);
      await show(await pushStatus());
    }, "The test didn't go through")),
  };
};

/** Can be turned on here now: for a page that offers it before being asked. */
export const canTurnOnPush = (push: PushState) => !!push.status?.available && push.status.channelOn && !push.obstacle && !push.here;

const HINT = "text-xs text-slate-500 dark:text-gray-400";
const LINK = "text-xs font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-400";

/** The switch, a test, and the person's other devices; the page gives the card around it and the button's look. */
export default function PhoneNotifications({ push, className, titleClass, buttonClass }: {
  push: PushState; className: string; titleClass: string; buttonClass: string;
}) {
  const { status, here, obstacle, busy } = push;
  if (!status) return null;
  const kinds = status.kinds.map((kind) => t(CATEGORY_LABELS[kind] ?? kind)).join(", ");
  const others = status.devices.filter((device) => device.id !== here?.id);
  return (
    <section className={className} data-push={here ? "on" : "off"}>
      <h3 className={`${titleClass} mb-1 flex items-center gap-2`}>
        <Smartphone className="h-4 w-4 text-cyan-600" aria-hidden="true" />
        {t("Phone notifications")}
      </h3>
      <p className={HINT}>
        {status.channelOn && kinds
          ? t("Alerts on this phone or computer even when MyTrade is closed: {kinds}.", { kinds })
          : t("Alerts on this phone or computer even when MyTrade is closed.")}
      </p>

      {!status.available ? (
        <p className="mt-3 text-sm text-slate-600 dark:text-gray-300">{t("Phone notifications aren't set up on the MyTrade server yet. Ask your administrator.")}</p>
      ) : (
        <>
          {!status.channelOn && <p className="mt-3 text-sm text-amber-700 dark:text-amber-400">{t("Your company has phone notifications switched off (Notification Settings → Alert channels).")}</p>}
          {here ? (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">{t("On for this device")}</span>
              <button type="button" className={LINK} disabled={busy} onClick={() => void push.test()} data-push-test>{t("Send a test")}</button>
              <button type="button" className={LINK} disabled={busy} onClick={() => void push.turnOff()} data-push-off>{t("Turn off")}</button>
            </div>
          ) : obstacle ? (
            <p className="mt-3 text-sm text-slate-600 dark:text-gray-300" data-push-obstacle={obstacle}>{t(OBSTACLES[obstacle])}</p>
          ) : (
            <button type="button" className={`mt-3 ${buttonClass}`} disabled={busy} onClick={() => void push.turnOn()} data-push-on>
              {t("Turn on for this device")}
            </button>
          )}
        </>
      )}

      {others.length > 0 && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-gray-800">
          <p className={HINT}>{t("Your other devices")}</p>
          <ul className="mt-1 space-y-1">
            {others.map((device) => (
              <li key={device.id} className="flex items-center justify-between gap-3 text-sm text-slate-700 dark:text-gray-300">
                <span className="min-w-0">
                  <span className="block truncate">{device.device || t("A device")}</span>
                  <span className={`${HINT} block`}>
                    {device.lastSentAt ? t("Last alert {time}", { time: formatDateTime(device.lastSentAt) }) : t("Added {time}", { time: formatDateTime(device.added) })}
                  </span>
                </span>
                <button type="button" className={LINK} disabled={busy} onClick={() => void push.remove(device)}>{t("Remove")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
