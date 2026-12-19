import { useContext, useEffect } from "react";
import { AuthContext } from "../context/AuthContext";
import { getSelectedTenant } from "../access/access";
import { usePwa } from "../pwa/pwa";
import { offlineOwner } from "./store";
import { packsOf, reportDevice, sendEverything, syncItemsNow } from "./sync";

const EVERY_MS = 15 * 60 * 1000;

/**
 * In the background on every page (backlog 10.15 LEAD-13 step 2): when the device is in reach, sends what waits in any
 * queue and tells the server how much is left, so a device out of reach for a day with work on it is noticed. Draws
 * nothing; does nothing on a device that never worked offline.
 */
export default function SyncReporter() {
  const { access, user, isLoggedIn } = useContext(AuthContext);
  const { offline } = usePwa();
  const tenant = (access.superAdmin ? getSelectedTenant() : access.tenantId) ?? "";
  const userId = String(user?.userId || user?.id || "");

  useEffect(() => {
    if (!isLoggedIn || !tenant || !userId || offline) return;
    const owner = offlineOwner(tenant, userId);
    let live = true;
    const run = async () => {
      if (!live) return;
      const before = await syncItemsNow(owner, tenant, userId);
      if (before.some((i) => !i.refused && i.kind !== "rep")) await sendEverything(owner);
      if (!live) return;
      const after = await syncItemsNow(owner, tenant, userId);
      await reportDevice(owner, after, (await packsOf(owner)).length > 0);
    };
    // A moment after the page opens, then now and then
    const first = window.setTimeout(() => void run(), 5000);
    const timer = window.setInterval(() => void run(), EVERY_MS);
    return () => {
      live = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [isLoggedIn, tenant, userId, offline]);

  return null;
}
