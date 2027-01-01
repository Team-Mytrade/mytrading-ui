import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import RecordDetailDrawer from "../../components/common/RecordDetailDrawer";
import { DrawerFooter, DrawerSection, RecordLine } from "../../components/common/DrawerParts";
import {
  MagnifyingGlassIcon,
  UserPlusIcon,
  TrashIcon,
  CheckIcon,
  EyeIcon,
} from "@heroicons/react/24/outline";
import { ToasterService } from "../../Services/ToasterService";
import { usePermissions } from "../../access/usePermissions";

import { isRightToLeft, t } from "../../i18n/i18n";
import { useTextMatch } from "../../names/arabicNames";
/* ---------------- Types ---------------- */

export interface SegmentCustomer {
  customerId: number;
  customerName: string;
  customerCode: string;
  active: boolean;
  email?: string;
  phone?: string;
  assignedAt?: string;
}

export interface Customer {
  id: number;
  customerName?: string;
  customerCode?: string;
  email?: string;
  phone?: string;
  // Inactive customers are marked and can't be added to a segment
  active?: boolean;
  status?: string;
}

interface ManageCustomersDrawerProps {
  isOpen: boolean;
  segmentId: number | null;
  segmentName?: string;
  segmentDescription?: string;
  segmentCode?: string;
  // The segment's own active flag (shown as a badge)
  segmentActive?: boolean;
  assignedCustomers: SegmentCustomer[];
  allCustomers: Customer[];
  onClose: () => void;
  onRefresh: () => void | Promise<void>;
  onViewCustomer: (customerId: number) => void;
}

const API_URL = "/v1/api/crm/segments";

/* ---------------- Helpers ---------------- */

const formatDate = (iso?: string) => {
  if (!iso) return "--";
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
};

/* ---------------- Component ---------------- */

const ManageCustomersDrawer: React.FC<ManageCustomersDrawerProps> = ({
  isOpen,
  segmentId,
  segmentName,
  segmentDescription,
  segmentCode,
  segmentActive,
  assignedCustomers,
  allCustomers,
  onClose,
  onRefresh,
  onViewCustomer,
}) => {
  const token = localStorage.getItem("accessToken");
  // Adding a customer to a segment is a create, removing one a delete
  const { canCreate, canDelete } = usePermissions();

  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [showAddPanel, setShowAddPanel] = useState(false);

  const [width, setWidth] = useState(() =>
    Math.min(Math.max(520, window.innerWidth * 0.55), window.innerWidth - 60)
  );
  const [isResizing, setIsResizing] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSearch("");
      setSelectedIds([]);
      setBusy(false);
      setShowAddPanel(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e: PointerEvent) => {
      const next = Math.min(
        Math.max(400, isRightToLeft() ? e.clientX : window.innerWidth - e.clientX),
        window.innerWidth - 60
      );
      setWidth(next);
    };
    const onUp = () => setIsResizing(false);
    document.addEventListener("pointermove", onMove);
    document.addEventListener("pointerup", onUp);
    return () => {
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerup", onUp);
    };
  }, [isResizing]);

  /* ------- Deduped assigned ------- */
  const assigned = useMemo(() => {
    const seen = new Set<number>();
    return assignedCustomers.filter((c) => {
      if (seen.has(c.customerId)) return false;
      seen.add(c.customerId);
      return true;
    });
  }, [assignedCustomers]);

  /* ------- Available for add ------- */
  const available = useMemo(() => {
    const existing = new Set(assigned.map((c) => c.customerId));
    return allCustomers.filter((c) => !existing.has(c.id));
  }, [allCustomers, assigned]);

  const sourceList: any[] = showAddPanel ? available : assigned;
  const isInactive = (c: any) => c.active === false || String(c.status ?? "").toUpperCase() === "INACTIVE";
  // Adding: an inactive customer is shown (marked) but can't be picked
  // Selecting only matters when the user may add (or remove) the selection
  const canSelect = showAddPanel ? canCreate : canDelete;

  const matches = useTextMatch(search);
  const filtered = useMemo(
    () => sourceList.filter((c: any) => matches(c.customerName, c.nameArabic, c.email, c.phone, c.customerCode)),
    [sourceList, matches],
  );

  const toggle = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  // "Select all" covers the rows shown after a search, never hidden ones (nor, when adding, inactive customers)
  const selectable = filtered.filter((c: any) => !(showAddPanel && isInactive(c)));
  const allSelected =
    selectable.length > 0 &&
    selectable.every((c: any) => selectedIds.includes(c.customerId ?? c.id));

  const toggleAll = () => {
    if (allSelected) {
      const visible = new Set(selectable.map((c: any) => c.customerId ?? c.id));
      setSelectedIds((prev) => prev.filter((id) => !visible.has(id)));
    } else {
      const merged = new Set([
        ...selectedIds,
        ...selectable.map((c: any) => c.customerId ?? c.id),
      ]);
      setSelectedIds(Array.from(merged));
    }
  };

  // One request at a time: each one saves the whole segment, so parallel saves could drop each other's customer
  const forEachSelected = async (send: (cid: number) => Promise<unknown>) => {
    const results: PromiseSettledResult<unknown>[] = [];
    for (const cid of selectedIds) {
      try {
        results.push({ status: "fulfilled", value: await send(cid) });
      } catch (reason) {
        results.push({ status: "rejected", reason });
      }
    }
    return results;
  };

  const handleAdd = async () => {
    if (!segmentId || selectedIds.length === 0) return;
    try {
      setBusy(true);
      const results = await forEachSelected((cid) =>
        axios.post(
          `${API_URL}/${segmentId}/customers/${cid}`,
          {},
          { headers: { Authorization: `Bearer ${token}` } }
        )
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      if (fail === 0) ToasterService.success(`${ok} customer(s) added`);
      else if (ok === 0) ToasterService.error(`All ${fail} failed`);
      else ToasterService.error(`${ok} added, ${fail} failed`);
      setSelectedIds([]);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!segmentId || selectedIds.length === 0) return;
    try {
      setBusy(true);
      const results = await forEachSelected((cid) =>
        axios.delete(`${API_URL}/${segmentId}/customers/${cid}`, {
          headers: { Authorization: `Bearer ${token}` },
        })
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      if (fail === 0) ToasterService.success(`${ok} customer(s) removed`);
      else if (ok === 0) ToasterService.error(`All ${fail} failed`);
      else ToasterService.error(`${ok} removed, ${fail} failed`);
      setSelectedIds([]);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  if (!isOpen) return null;

  return createPortal(
      <RecordDetailDrawer
        isOpen
        title={segmentName || "Segment"}
        subtitle={
          <RecordLine code={segmentCode} name={t("Customer segment details")} status={segmentActive !== undefined && (
            <span className={`rounded-full font-semibold ${segmentActive ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300" : "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400"}`}>
              {t(segmentActive ? "Active" : "Inactive")}
            </span>
          )} />
        }
        onClose={onClose}
        drawerWidth={width}
        isResizing={isResizing}
        resizeHandle={
          <button
            type="button"
            aria-label={t("Resize drawer")}
            onPointerDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
            }}
            className="record-detail-drawer__resize-handle"
          />
        }
        footer={
          <DrawerFooter info={selectedIds.length > 0 ? (
            <span className="flex items-center gap-1.5">
              <CheckIcon className="h-4 w-4 text-green-600 dark:text-green-400" />
              {selectedIds.length} selected
            </span>
          ) : t("None selected")}>
            <button type="button" className="drawer-button" onClick={onClose}>{t("Close")}</button>
            {showAddPanel ? (
              <button type="button" className="drawer-button drawer-button--main" onClick={handleAdd} disabled={selectedIds.length === 0 || busy}>
                <UserPlusIcon />
                {busy ? "Adding..." : `Add${selectedIds.length ? ` (${selectedIds.length})` : ""}`}
              </button>
            ) : canDelete && (
              <button type="button" className="drawer-button drawer-button--danger" onClick={handleRemove} disabled={selectedIds.length === 0 || busy}>
                <TrashIcon />
                {busy ? "Removing..." : `Remove${selectedIds.length ? ` (${selectedIds.length})` : ""}`}
              </button>
            )}
          </DrawerFooter>
        }
      >
          <DrawerSection title={t("Description")} aside={<>{t("Customers")}: {assigned.length}</>}>
            <p className="break-words text-sm text-gray-800 dark:text-gray-200">{segmentDescription || "--"}</p>
          </DrawerSection>

          <DrawerSection
            title={t(showAddPanel ? "Add customers to this segment" : "Customers in this segment")}
            aside={canCreate && (
              <button
                type="button"
                onClick={() => {
                  setShowAddPanel((v) => !v);
                  setSelectedIds([]);
                  setSearch("");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-200 px-3 py-1.5 text-sm font-medium text-cyan-700 transition-colors hover:bg-cyan-50 dark:border-cyan-800/60 dark:text-cyan-400 dark:hover:bg-cyan-950/30"
              >
                {showAddPanel ? t("← Back to segment") : t("+ Add customers")}
              </button>
            )}
          >

            {/* ---------- Search and select all: only when there is something to search ---------- */}
            {sourceList.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <MagnifyingGlassIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                  <input
                    type="text"
                    placeholder={t("Search by name, email, phone, code...")}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500"
                  />
                </div>
                <span className="whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">
                  {search.trim()
                    ? `${filtered.length} ${t("of")} ${sourceList.length}`
                    : `${sourceList.length} ${t(showAddPanel ? "available" : "in segment")}`}
                </span>
                {selectable.length > 0 && canSelect && (
                  <label className="flex cursor-pointer items-center gap-2 whitespace-nowrap text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={toggleAll}
                      className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500 dark:border-gray-600"
                    />
                    {t(search.trim() ? "Select all shown" : "Select all")}
                  </label>
                )}
              </div>
            )}

            {/* ---------- Compact rows: checkbox, name, code, email, status ---------- */}
            {filtered.length === 0 ? (
              <div className="rounded-xl border border-dashed border-gray-200 py-10 text-center dark:border-gray-800">
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {showAddPanel
                    ? available.length === 0
                      ? t("All customers are already in this segment")
                      : t("No customers match your search")
                    : sourceList.length === 0
                      ? t("No customers in this segment yet")
                      : t("No customers match your search")}
                </p>
                {!showAddPanel && sourceList.length === 0 && canCreate && (
                  <button
                    type="button"
                    onClick={() => { setShowAddPanel(true); setSelectedIds([]); setSearch(""); }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-cyan-700"
                  >
                    <UserPlusIcon className="h-4 w-4" />
                    {t("Add customers")}
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-800">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 [&_th]:text-left text-[11px] uppercase tracking-wider text-gray-500 dark:bg-gray-800/60 dark:text-gray-400">
                    <tr>
                      {canSelect && <th className="w-9 px-3 py-2" aria-label={t("Select")} />}
                      <th className="px-3 py-2">{t("Customer")}</th>
                      <th className="hidden px-3 py-2 sm:table-cell">{t("Email")}</th>
                      <th className="px-3 py-2">{t("Status")}</th>
                      <th className="w-10 px-3 py-2" aria-label={t("View")} />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                    {filtered.map((c: any) => {
                      const id = c.customerId ?? c.id;
                      const selected = selectedIds.includes(id);
                      const inactive = isInactive(c);
                      const locked = showAddPanel && inactive;
                      const name = c.customerName || "Unnamed Customer";
                      return (
                        <tr key={id} className={`align-top ${selected ? "bg-cyan-50/60 dark:bg-cyan-950/20" : ""} ${inactive ? "text-gray-400" : ""}`}>
                          {canSelect && (
                            <td className="px-3 py-2.5">
                              <input
                                type="checkbox"
                                checked={selected}
                                disabled={locked}
                                onChange={() => toggle(id)}
                                aria-label={`${t("Select")} ${name}`}
                                title={locked ? t("Inactive customers can't be added to a segment") : undefined}
                                className="h-4 w-4 rounded border-gray-300 text-cyan-600 focus:ring-cyan-500 disabled:cursor-not-allowed disabled:opacity-40 dark:border-gray-600"
                              />
                            </td>
                          )}
                          <td className="min-w-0 px-3 py-2.5">
                            <button type="button" onClick={() => onViewCustomer(id)}
                              className="break-words text-left font-semibold text-cyan-700 hover:underline dark:text-cyan-300" title={name}>
                              {name}
                            </button>
                            <div className="break-all font-mono text-xs text-gray-500 dark:text-gray-400">{c.customerCode || "--"}</div>
                            {/* A phone has no room for the email column */}
                            <div className="break-words text-xs text-gray-700 dark:text-gray-300 sm:hidden">
                              {c.email && <div>{c.email}</div>}
                              {c.phone && <div>{c.phone}</div>}
                            </div>
                            {c.assignedAt && !showAddPanel && (
                              <div className="text-[11px] text-gray-400">{t("Added")} {formatDate(c.assignedAt)}</div>
                            )}
                          </td>
                          <td className="hidden px-3 py-2.5 sm:table-cell">
                            <div className="break-all text-gray-700 dark:text-gray-300">{c.email || "--"}</div>
                            {c.phone && <div className="text-xs text-gray-500 dark:text-gray-400">{c.phone}</div>}
                          </td>
                          <td className="px-3 py-2.5">
                            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${inactive ? "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400" : "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"}`}>
                              {t(inactive ? "Inactive" : "Active")}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            <button
                              type="button"
                              onClick={() => onViewCustomer(id)}
                              className="rounded p-1.5 text-gray-400 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/30 dark:hover:text-blue-400"
                              title={t("View customer profile")}
                              aria-label={`${t("View customer profile")}: ${name}`}
                            >
                              <EyeIcon className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </DrawerSection>
      </RecordDetailDrawer>,
    document.body
  );
};

export default ManageCustomersDrawer;