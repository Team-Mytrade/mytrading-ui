import { useContext, useState, useEffect, useRef, useCallback, type MouseEvent as ReactMouseEvent } from "react";
import { autoUpdate, offset, shift, useFloating } from "@floating-ui/react";
import { Link, useNavigate } from "react-router-dom";
import { t } from "../../i18n/i18n";
import {
  ATTENDANCE_NOTIFICATIONS_UPDATED,
  getStoredAttendanceNotifications,
  saveAttendanceNotifications,
  type AttendanceNotificationRecord,
} from "../../utils/attendanceNotifications";
import {
  Bell, Trash2, Clock, AlertCircle, CheckCircle, ClipboardCheck, Package, Receipt, Wallet,
  Calendar, Zap, TrendingUp, AlertTriangle, Eye, Inbox, Truck,
  CheckCheck, ChevronDown, ListFilter, Mail, Search, Settings2, X,
} from "lucide-react";
import { InboxItem, NOTIFICATIONS_CHANGED, notificationsApi } from "../../notifications/notificationsApi";
import { displayTimeZone, formatDateTime } from "../../company/format";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath, hasPermission } from "../../access/access";

// Server items (approvals, stock, invoices) and the attendance module's own items kept in the browser
type HeaderNotification = {
  key: string;
  id: number;
  source: "server" | "attendance";
  title: string;
  message: string;
  type: string;
  time: string;
  sortTime: number;
  read: boolean;
  resolved?: boolean;
  priority?: "LOW" | "MEDIUM" | "HIGH";
  link?: string | null;
};

// The unread count is checked this often (and whenever the window regains focus)
const POLL_MS = 60_000;

const getPriorityColor = (priority?: string) => {
  switch (priority) {
    case "HIGH": return "bg-rose-50 text-rose-700";
    case "MEDIUM": return "text-amber-600 dark:text-amber-400";
    case "LOW": return "bg-emerald-50 text-emerald-700";
    default: return "text-gray-500 dark:text-gray-400";
  }
};

const getTypeStyles = (type: string) => {
  switch (type) {
    case "approval": return "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/20 dark:text-cyan-300";
    case "stock": return "bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400";
    case "invoice": return "bg-rose-50 text-rose-600 dark:bg-rose-900/20 dark:text-rose-400";
    case "payment": return "bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400";
    case "attendance": return "bg-cyan-50 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-200";
    case "leave": return "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/20 dark:text-emerald-400";
    case "overtime": return "bg-purple-50 text-purple-600 dark:bg-purple-900/20 dark:text-purple-400";
    case "payroll": return "bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400";
    case "violation": return "bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400";
    case "reminder": return "bg-violet-50 text-violet-600 dark:bg-violet-900/20 dark:text-violet-300";
    case "delivery": return "bg-orange-50 text-orange-600 dark:bg-orange-900/20 dark:text-orange-300";
    case "system": return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
    default: return "bg-gray-50 text-gray-600 dark:bg-gray-800 dark:text-gray-400";
  }
};

const getTypeIcon = (type: string) => {
  switch (type) {
    case "approval": return <ClipboardCheck className="w-4 h-4" />;
    case "stock": return <Package className="w-4 h-4" />;
    case "invoice": return <Receipt className="w-4 h-4" />;
    case "payment": return <Wallet className="w-4 h-4" />;
    case "attendance": return <Clock className="w-4 h-4" />;
    case "leave": return <Calendar className="w-4 h-4" />;
    case "overtime": return <Zap className="w-4 h-4" />;
    case "payroll": return <TrendingUp className="w-4 h-4" />;
    case "violation": return <AlertTriangle className="w-4 h-4" />;
    case "reminder": return <Calendar className="w-4 h-4" />;
    case "delivery": return <Truck className="w-4 h-4" />;
    case "system": return <AlertCircle className="w-4 h-4" />;
    default: return <Bell className="w-4 h-4" />;
  }
};

const TYPE_LABELS: Record<string, string> = { approval: "Approval", stock: "Stock", invoice: "Invoice", payment: "Payment", system: "System", reminder: "Reminder", delivery: "Delivery" };

const categories = [
  { id: "approval", label: "Approvals" },
  { id: "stock", label: "Stock" },
  { id: "invoice", label: "Invoices" },
  { id: "attendance", label: "Attendance" },
  { id: "payment", label: "Payments" },
  { id: "reminder", label: "Reminders" },
  { id: "delivery", label: "Deliveries" },
  { id: "system", label: "System" },
];

/** Compare calendar days in the same time zone as the expanded timestamps. */
function groupByDay(items: HeaderNotification[], now: number) {
  let dates: Intl.DateTimeFormat;
  try {
    dates = new Intl.DateTimeFormat("en", { timeZone: displayTimeZone() });
  } catch {
    dates = new Intl.DateTimeFormat("en");
  }
  const calendarDay = (instant: number) => {
    const parts = dates.formatToParts(instant);
    const part = (type: string) => Number(parts.find((value) => value.type === type)?.value);
    return Date.UTC(part("year"), part("month") - 1, part("day"));
  };
  const today = calendarDay(now);
  const groups: Record<string, HeaderNotification[]> = { Today: [], Yesterday: [], Earlier: [] };
  for (const item of items) {
    const days = (today - calendarDay(item.sortTime)) / 86_400_000;
    groups[days <= 0 ? "Today" : days === 1 ? "Yesterday" : "Earlier"].push(item);
  }
  return Object.entries(groups).filter(([, entries]) => entries.length).map(([label, entries]) => ({ label, items: entries }));
}

/** Keep the exact company-formatted timestamp in the tooltip and expanded preview. */
const timeAgo = (at: number, now: number): string => {
  if (!at) return "";
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

const fromServer = (item: InboxItem): HeaderNotification => ({
  key: `s-${item.id}`,
  id: item.id,
  source: "server",
  title: item.title,
  message: item.message ?? "",
  type: item.category.toLowerCase(),
  time: item.raisedAt,
  sortTime: Date.parse(item.raisedAt) || 0,
  read: !!item.readAt,
  resolved: item.resolved,
  priority: item.priority ?? undefined,
  link: item.link,
});

const fromAttendance = (notification: AttendanceNotificationRecord, index: number): HeaderNotification => {
  const id = notification.id ?? Date.parse(notification.createdAt) + index;
  return {
    key: `a-${id}`,
    id,
    source: "attendance",
    title: notification.title,
    message: notification.message,
    type: notification.type.toLowerCase(),
    time: notification.createdAt,
    sortTime: Date.parse(notification.createdAt) || 0,
    read: notification.isRead,
    priority: notification.priority,
  };
};

export default function NotificationDropdown() {
  const navigate = useNavigate();
  const { access } = useContext(AuthContext);
  const [isOpen, setIsOpen] = useState(false);
  const [serverItems, setServerItems] = useState<HeaderNotification[]>([]);
  const [serverUnread, setServerUnread] = useState(0);
  const [localItems, setLocalItems] = useState<HeaderNotification[]>([]);
  const [activeTab, setActiveTab] = useState("all");
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const { refs, floatingStyles } = useFloating({
    open: isOpen,
    placement: "bottom-end",
    strategy: "fixed",
    middleware: [offset(8), shift({ padding: 8, crossAxis: true })],
    whileElementsMounted: autoUpdate,
  });

  const syncFromStore = useCallback(() => {
    setLocalItems(getStoredAttendanceNotifications().map(fromAttendance));
  }, []);

  // Count only: cheap enough to poll; the list loads when the bell opens
  const refreshCount = useCallback(() => {
    notificationsApi.unreadCount().then(setServerUnread, () => setServerUnread(0));
  }, []);

  const refreshList = useCallback(() => {
    notificationsApi.inbox(false, 30).then((items) => setServerItems(items.map(fromServer)), () => setServerItems([]));
    refreshCount();
  }, [refreshCount]);

  const notifications = [...serverItems, ...localItems].sort((a, b) => b.sortTime - a.sortTime);
  const unreadCount = serverUnread + localItems.filter((n) => !n.read).length;

  useEffect(() => {
    syncFromStore();
    refreshCount();
    const timer = window.setInterval(refreshCount, POLL_MS);
    window.addEventListener("focus", refreshCount);
    window.addEventListener(NOTIFICATIONS_CHANGED, refreshCount);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshCount);
      window.removeEventListener(NOTIFICATIONS_CHANGED, refreshCount);
    };
  }, [syncFromStore, refreshCount]);

  useEffect(() => {
    if (!isOpen) {
      setSearchOpen(false);
      setQuery("");
      setExpandedKey(null);
      return;
    }
    refreshList();
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), POLL_MS);
    return () => window.clearInterval(timer);
  }, [isOpen, refreshList]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handleNotificationsUpdated = () => syncFromStore();
    window.addEventListener(ATTENDANCE_NOTIFICATIONS_UPDATED, handleNotificationsUpdated);
    return () => window.removeEventListener(ATTENDANCE_NOTIFICATIONS_UPDATED, handleNotificationsUpdated);
  }, [syncFromStore]);

  const updateStoredNotifications = useCallback(
    (updater: (items: AttendanceNotificationRecord[]) => AttendanceNotificationRecord[]) => {
      saveAttendanceNotifications(updater(getStoredAttendanceNotifications()));
      syncFromStore();
    },
    [syncFromStore]
  );

  const setServerRead = useCallback((id: number, read: boolean) => {
    setServerItems((items) => items.map((n) => (n.source === "server" && n.id === id ? { ...n, read } : n)));
    notificationsApi.markRead(id, read).then(refreshCount, refreshList);
  }, [refreshCount, refreshList]);

  const setRead = useCallback((n: HeaderNotification, read: boolean) => {
    if (n.source === "server") {
      setServerRead(n.id, read);
    } else {
      updateStoredNotifications((prev) => prev.map((item) => (item.id === n.id ? { ...item, isRead: read } : item)));
    }
  }, [setServerRead, updateStoredNotifications]);

  const openNotification = useCallback((n: HeaderNotification) => {
    if (!n.read) setRead(n, true);
    setIsOpen(false);
    if (n.source === "server") navigate(n.link || "/");
    else navigate(`/notifications/${n.id}`);
  }, [navigate, setRead]);

  const markAllAsRead = useCallback(() => {
    setServerItems((items) => items.map((n) => ({ ...n, read: true })));
    notificationsApi.markAllRead().then(refreshCount, refreshList);
    updateStoredNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
  }, [refreshCount, refreshList, updateStoredNotifications]);

  const deleteNotification = useCallback((n: HeaderNotification, e?: ReactMouseEvent) => {
    if (e) e.stopPropagation();
    if (n.source === "server") {
      setServerItems((items) => items.filter((item) => item.key !== n.key));
      notificationsApi.dismiss(n.id).then(refreshCount, refreshList);
    } else {
      updateStoredNotifications((prev) => prev.filter((item) => item.id !== n.id));
    }
  }, [refreshCount, refreshList, updateStoredNotifications]);

  const search = query.trim().toLowerCase();
  const matches = notifications.filter((item) => {
    if (category === "attendance" && item.source !== "attendance") return false;
    if (category && category !== "attendance" && item.type !== category) return false;
    return !search || [item.title, item.message, item.type].some((text) => text?.toLowerCase().includes(search));
  });
  const unread = matches.filter((item) => !item.read);
  const filteredNotifications = activeTab === "unread" ? unread : matches;
  const tabs = [
    { id: "all", label: "All", count: matches.length },
    { id: "unread", label: "Unread", count: category || search ? unread.length : unreadCount },
  ];

  const groups = isOpen ? groupByDay(filteredNotifications, now) : [];

  return (
    <div
      className="relative"
      ref={dropdownRef}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.stopPropagation();
        setIsOpen(false);
        dropdownRef.current?.querySelector("button")?.focus();
      }}
    >
      {/* Bell Button */}
      <button
        className="relative flex items-center justify-center w-9 h-9 text-gray-500 transition-all rounded-lg hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
        ref={refs.setReference}
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        title={unreadCount > 0 ? t("Notifications, {count} unread", { count: unreadCount }) : t("Notifications")}
        aria-label={unreadCount > 0 ? t("Notifications, {count} unread", { count: unreadCount }) : t("Notifications")}
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[18px] h-4 px-1 text-[10px] font-semibold !text-white bg-red-500 rounded-full">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div
          ref={refs.setFloating}
          style={floatingStyles}
          className="z-50 flex w-[420px] max-w-[calc(100vw-1rem)] max-h-[min(100dvh-1rem,max(18rem,100dvh-12rem))] flex-col overflow-y-auto overscroll-contain rounded-xl border border-gray-200 bg-white shadow-lg lg:max-h-[calc(100dvh-4.5rem)] dark:border-gray-700 dark:bg-gray-900"
        >
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pt-3 pb-2">
            <h3 className="flex items-center gap-1.5 text-base font-bold text-gray-900">
              Notifications
              {unreadCount > 0 && (
                <span className="rounded-full bg-cyan-50 px-2 py-0.5 text-xs font-semibold text-cyan-800" aria-label={`${unreadCount} unread`}>
                  {unreadCount}
                </span>
              )}
            </h3>
            <div className="ms-auto flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllAsRead}
                  className="flex items-center gap-1 rounded-lg px-1.5 py-1.5 text-xs font-semibold text-cyan-700 hover:bg-cyan-50"
                >
                  <CheckCheck className="h-4 w-4" />
                  Mark all read
                </button>
              )}
              {canAccessPath(access, "/notification-settings") && hasPermission(access, "USERS:ADMIN") && (
                <Link
                  to="/notification-settings"
                  onClick={() => setIsOpen(false)}
                  title="Notification settings"
                  aria-label="Notification settings"
                  className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                >
                  <Settings2 className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 border-b border-gray-100 px-2 pb-2">
            <div className="flex shrink-0 rounded-lg bg-gray-100 p-0.5">
              {tabs.map((tab) => (
                <button
                  type="button"
                  key={tab.id}
                  aria-pressed={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold transition-colors ${activeTab === tab.id
                    ? "bg-white text-cyan-700 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"}`}
                >
                  {tab.label}
                  <span className="text-[10px] tabular-nums">{tab.count > 99 ? "99+" : tab.count}</span>
                </button>
              ))}
            </div>
            <label className={`relative ms-auto flex h-8 min-w-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold focus-within:ring-2 focus-within:ring-cyan-400 ${category ? "bg-cyan-50 text-cyan-700" : "text-gray-600 hover:bg-gray-100"}`}>
              <ListFilter className="h-4 w-4 shrink-0" />
              <span className="truncate">{categories.find((item) => item.id === category)?.label || "Filter"}</span>
              <ChevronDown className="h-3 w-3 shrink-0" />
              <select
                aria-label="Filter by category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              >
                <option value="">All categories</option>
                {categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <button
              type="button"
              aria-label={searchOpen ? "Close search" : "Search notifications"}
              aria-expanded={searchOpen}
              className="shrink-0 rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
              onClick={() => { setSearchOpen(!searchOpen); setQuery(""); }}
            >
              {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
            </button>
          </div>
          {searchOpen && (
            <div className="shrink-0 border-b border-gray-100 px-3 py-2">
              <input
                autoFocus
                type="search"
                aria-label="Search loaded notifications"
                placeholder="Search notifications…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-8 w-full rounded-lg border border-gray-200 bg-gray-50 px-3 text-xs text-gray-900 focus:border-cyan-400 focus:ring-cyan-400"
              />
            </div>
          )}

          <div key={`${activeTab}-${category}-${query}`} className="min-h-20 max-h-[460px] overflow-y-auto overscroll-contain">
            {filteredNotifications.length === 0 && (
              <div className="flex flex-col items-center gap-2 px-4 py-8 text-center text-sm text-gray-500">
                <Inbox className="h-6 w-6" />
                {query || category ? "No matching notifications" : activeTab === "unread" ? "No unread notifications" : "No notifications"}
                {(query || category) && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-cyan-700"
                    onClick={() => { setQuery(""); setCategory(""); }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}
            {groups.map(({ label, items }) => (
              <section key={label} aria-label={label}>
                <h4 className="sticky top-0 z-10 border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                  {label}
                </h4>
                <div className="divide-y divide-gray-100">
                  {items.map((notification) => {
                    const expanded = expandedKey === notification.key;
                    const timestamp = formatDateTime(notification.time, "");
                    const readLabel = notification.read ? "Mark as unread" : "Mark as read";
                    return (
                      <div
                        key={notification.key}
                        className={`group flex items-start gap-1 px-2 py-2.5 transition-colors hover:bg-gray-50 ${notification.read ? "" : "bg-cyan-50/40 dark:bg-cyan-400/5"}`}
                      >
                        <button
                          type="button"
                          className="flex min-w-0 flex-1 items-start gap-2 rounded-lg px-1 text-start focus-visible:ring-2 focus-visible:ring-cyan-400"
                          onClick={() => openNotification(notification)}
                        >
                          <span className={`relative mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${getTypeStyles(notification.type)}`}>
                            {getTypeIcon(notification.type)}
                            {!notification.read && (
                              <span className="absolute -end-0.5 -top-0.5 h-2 w-2 rounded-full bg-cyan-500 ring-2 ring-white dark:ring-gray-900">
                                <span className="sr-only">Unread</span>
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                            <span className={`block text-[13px] leading-5 ${notification.read ? "font-medium text-gray-700" : "font-bold text-gray-900"} ${expanded ? "" : "truncate"}`}>
                              {notification.title}
                            </span>
                            {notification.message && (
                              <span className={`block text-xs leading-[18px] text-gray-600 ${expanded ? "whitespace-pre-line" : "truncate"}`}>
                                {notification.message}
                              </span>
                            )}
                            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-gray-500">
                              <span className="capitalize">{TYPE_LABELS[notification.type] ?? notification.type}</span>
                              {notification.resolved ? (
                                <span className="rounded-full bg-gray-100 px-1.5 font-semibold">Done</span>
                              ) : notification.priority && notification.priority !== "MEDIUM" && (
                                <span className={`rounded-full px-1.5 text-[10px] font-bold capitalize ${getPriorityColor(notification.priority)}`}>
                                  {notification.priority.toLowerCase()}
                                </span>
                              )}
                              {expanded && <span>{timestamp}</span>}
                            </span>
                          </span>
                        </button>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span title={timestamp} className="pe-1 text-[11px] leading-5 tabular-nums text-gray-500">
                            {timeAgo(notification.sortTime, now)}
                          </span>
                          <div className="flex items-center">
                            <div className="flex transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
                              <button
                                type="button"
                                onClick={() => setRead(notification, !notification.read)}
                                className="rounded-lg p-1.5 text-gray-500 hover:bg-cyan-50 hover:text-cyan-700"
                                title={readLabel}
                                aria-label={readLabel}
                              >
                                {notification.read ? <Mail className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                              </button>
                              <button
                                type="button"
                                onClick={(event) => deleteNotification(notification, event)}
                                className="rounded-lg p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                                title="Dismiss"
                                aria-label="Dismiss"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-label={expanded ? "Collapse notification" : "Expand notification"}
                              title={expanded ? "Show less" : "Show details"}
                              onClick={() => setExpandedKey(expanded ? null : notification.key)}
                              className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
                            >
                              <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          {/* Footer */}
          <div className="shrink-0 px-3 py-3 border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/50">
            <Link
              to="/notifications"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-2 w-full text-sm font-medium text-cyan-700 hover:text-cyan-800 dark:text-cyan-300"
            >
              <Eye className="w-4 h-4" />
              View all attendance notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
