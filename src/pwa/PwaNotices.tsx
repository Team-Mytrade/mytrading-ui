import React, { useContext, useState } from "react";
import { Link, useLocation } from "react-router";
import { t } from "../i18n/i18n";
import { AuthContext } from "../context/AuthContext";
import { getSelectedTenant } from "../access/access";
import { useQueuedReceipts } from "../offline/outbox";
import { useQueuedSales } from "../offline/posQueue";
import { useQueuedMoves } from "../offline/siteMoves";
import { useQueuedCollections } from "../offline/vanCollect";
import { useQueuedPunches } from "../offline/punchQueue";
import { useQueuedCounts } from "../offline/countQueue";
import { offlineOwner } from "../offline/store";
import { applyUpdate, usePwa } from "./pwa";

const RECEIVE = "/purchase-service/receive";
const TILL = "/sales-pos";
const SITE = "/site-moves";
const SYNC = "/sync";
const PUNCH = "/att_punch";

/**
 * At the foot of the screen: the device is offline, a new version is ready (backlog 9.1.3 step 2), or goods receipts
 * made without a connection haven't been sent (step 4; Receive Goods sends them, and says so itself).
 */
const PwaNotices: React.FC = () => {
  const { offline, updateReady } = usePwa();
  const { access, user, isLoggedIn } = useContext(AuthContext);
  const tenant = access.superAdmin ? getSelectedTenant() : access.tenantId;
  const queued = useQueuedReceipts(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const sales = useQueuedSales(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const moves = useQueuedMoves(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const collections = useQueuedCollections(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const punches = useQueuedPunches(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const counts = useQueuedCounts(isLoggedIn && tenant ? offlineOwner(tenant, String(user?.userId || user?.id || "")) : null);
  const [later, setLater] = useState(false);
  const [hidden, setHidden] = useState(0);
  // Receive Goods says itself that it's offline and what waits
  const path = useLocation().pathname;
  const receiving = path === RECEIVE || path === TILL || path === SITE || path === SYNC || path === PUNCH || path === "/van-collect" || path === "/cycle-counts";
  // LEAD-13: more than one kind waits, or site moves / punches (LEAD-14): the Sync page shows them all
  const kinds = [queued.length, sales.length, moves.length, punches.length, collections.length, counts.length].filter((n) => n > 0).length;
  const unsent = queued.length + sales.length + moves.length + punches.length + collections.length + counts.length;
  const openAt = kinds > 1 || moves.length > 0 || punches.length > 0 || collections.length > 0 || counts.length > 0 ? SYNC : sales.length > 0 ? TILL : RECEIVE;
  const showOffline = offline && !receiving;
  const showUpdate = updateReady && !later && !offline;
  const showQueued = unsent > hidden && !offline && !showUpdate && !receiving;
  if (!showOffline && !showUpdate && !showQueued) return null;
  return (
    // On a phone above the save bar of its full-screen pages (Rep Mode, Receive Goods)
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[70] flex justify-center p-3 sm:bottom-0 print:hidden" role="status" aria-live="polite">
      <div className={`pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg px-4 py-2 text-sm shadow-lg ${offline ? "bg-amber-100 text-amber-900" : "bg-slate-800 text-white"}`}>
        <span>
          {offline
            ? t("You're offline, or MyTrade can't be reached. Only what was made ready for offline works until it's back.")
            : showUpdate
              ? t("A new version is ready. Reload when you've saved what you're doing.")
              : kinds > 1 || moves.length > 0 || punches.length > 0 || collections.length > 0 || counts.length > 0 ? t("{count} item(s) on this device haven't been sent.", { count: unsent })
              : sales.length > 0 ? t("{count} counter sale(s) on this device haven't been sent.", { count: sales.length })
              : t("{count} goods receipt(s) on this device haven't been sent.", { count: queued.length })}
        </span>
        {showQueued && (
          <span className="flex gap-2">
            <Link to={openAt} className="rounded-md bg-cyan-500 px-3 py-1 font-medium text-white hover:bg-cyan-400">{t("Open")}</Link>
            <button type="button" onClick={() => setHidden(unsent)} className="rounded-md px-2 py-1 font-medium text-slate-200 hover:text-white">{t("Later")}</button>
          </span>
        )}
        {showUpdate && (
          <span className="flex gap-2">
            <button type="button" onClick={applyUpdate} className="rounded-md bg-cyan-500 px-3 py-1 font-medium text-white hover:bg-cyan-400">{t("Reload")}</button>
            <button type="button" onClick={() => setLater(true)} className="rounded-md px-2 py-1 font-medium text-slate-200 hover:text-white">{t("Later")}</button>
          </span>
        )}
      </div>
    </div>
  );
};

export default PwaNotices;
