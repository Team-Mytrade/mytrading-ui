import React from "react";
import {
  ArrowPathIcon,
  FunnelIcon,
  ListBulletIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  ShareIcon,
} from "@heroicons/react/24/outline";
import { usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";
import "../../styles/Statscard.css";

export interface TableToolbarProps {
  onListView?: () => void;
  onShare?: () => void;
  onSearch?: () => void;
  onFilter?: () => void;
  onRefresh?: () => void;
  filterControl?: React.ReactNode;
  /** A page that gathers from several modules says here whether its list may be exported; the page's own right still counts. */
  exportAllowed?: boolean;
}

const notifyTable = (type: "export" | "share" | "refresh", source: HTMLElement) =>
  window.dispatchEvent(new CustomEvent(`reusable-table:${type}`, { detail: { source } }));

/** Standalone compact toolbar with the same 5 actions as StatsCardActions.
 *  Can be used independently of StatsCard anywhere in the app.
 */
const TableToolbar: React.FC<TableToolbarProps> = ({
  onListView,
  onShare,
  onSearch,
  onFilter,
  onRefresh,
  filterControl,
  exportAllowed = true,
}) => {
  const permissions = usePermissions();
  const canExport = permissions.canExport && exportAllowed;
  const [showQuickSearch, setShowQuickSearch] = React.useState(false);
  const [quickSearch, setQuickSearch] = React.useState("");
  const columnsButtonRef = React.useRef<HTMLButtonElement>(null);

  const toggleColumns = () => {
    // Use the ref directly so positioning always works regardless of offsetParent
    const rect = columnsButtonRef.current?.getBoundingClientRect();
    window.dispatchEvent(
      new CustomEvent("reusable-table:toggle-columns", {
        detail: rect ? { left: rect.left, bottom: rect.bottom } : undefined,
      })
    );
  };

  const toggleColumnFilters = () =>
    window.dispatchEvent(new Event("reusable-table:toggle-column-filters"));

  const toggleQuickSearch = () => {
    setShowQuickSearch((current) => {
      if (current) {
        setQuickSearch("");
        window.dispatchEvent(
          new CustomEvent("reusable-table:quick-search", { detail: "" })
        );
      }
      return !current;
    });
  };

  const handleQuickSearch = (value: string) => {
    setQuickSearch(value);
    window.dispatchEvent(
      new CustomEvent("reusable-table:quick-search", { detail: value })
    );
  };

  // The table cleared its search (Clear filters): empty the box here too
  React.useEffect(() => {
    const sync = (event: Event) => {
      if (!String((event as CustomEvent<string>).detail ?? "")) setQuickSearch("");
    };
    window.addEventListener("reusable-table:quick-search", sync);
    return () => window.removeEventListener("reusable-table:quick-search", sync);
  }, []);

  const handleShare = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (onShare) onShare();
    else notifyTable("export", event.currentTarget);
  };

  const handleRefresh = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Refresh starts afresh: the search typed before is cleared (the table clears its column filters)
    if (quickSearch) {
      setQuickSearch("");
      window.dispatchEvent(new CustomEvent("reusable-table:quick-search", { detail: "" }));
    }
    onRefresh?.();
    notifyTable("refresh", event.currentTarget);
  };

  return (
    <div className="stats-card-actions" aria-label={t("List tools")}>
      {/* 1. Choose Columns */}
      <button
        ref={columnsButtonRef}
        type="button"
        className="stats-card-actions__button"
        data-table-tool="columns"
        onClick={onListView ?? toggleColumns}
        title={t("Choose columns")}
        aria-label={t("Choose columns")}
      >
        <ListBulletIcon />
      </button>

      {/* 2. Export the associated reusable table (needs the module's EXPORT permission). */}
      {canExport && (
        <button
          type="button"
          className="stats-card-actions__button"
          onClick={handleShare}
          title={t("Export")}
          aria-label={t("Export table")}
        >
          <ArrowDownTrayIcon />
        </button>
      )}

      {/* 2b. Share the associated table (WhatsApp, email, the device's share sheet): it hands data out, so export permission */}
      {canExport && (
        <button
          type="button"
          className="stats-card-actions__button"
          onClick={(event) => notifyTable("share", event.currentTarget)}
          title={t("Share table")}
          aria-label={t("Share table")}
        >
          <ShareIcon />
        </button>
      )}

      {/* 3. Search — inline quick-search input */}
      {showQuickSearch && (
        <input
          className="stats-card-actions__search"
          type="search"
          value={quickSearch}
          onChange={(event) => handleQuickSearch(event.target.value)}
          placeholder={t("Search table...")}
          aria-label={t("Search table")}
          autoFocus
        />
      )}
      <button
        type="button"
        className="stats-card-actions__button"
        onClick={onSearch ?? toggleQuickSearch}
        title={t("Search")}
        aria-label={t("Search")}
      >
        <MagnifyingGlassIcon />
      </button>

      {/* 4. Filter */}
      {filterControl ? (
        filterControl
      ) : (
        <button
          type="button"
          className="stats-card-actions__button"
          onClick={onFilter ?? toggleColumnFilters}
          title={t("Filter")}
          aria-label={t("Filter")}
        >
          <FunnelIcon />
        </button>
      )}

      {/* 5. Refresh */}
      <button
        type="button"
        className="stats-card-actions__button"
        onClick={handleRefresh}
        title={t("Refresh")}
        aria-label={t("Refresh")}
      >
        <ArrowPathIcon />
      </button>
    </div>
  );
};

export default TableToolbar;
