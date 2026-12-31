import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios, { AxiosRequestConfig } from "axios";
import { AuthContext } from "../../../context/AuthContext";
import { getSelectedTenant, hasPermission, pageDenied } from "../../../access/access";
import { InboxItem, NOTIFICATIONS_CHANGED, notificationsApi } from "../../../notifications/notificationsApi";
import { ToasterService } from "../../../Services/ToasterService";
import { apiError } from "../../../utils/apiError";
import { t } from "../../../i18n/i18n";
import { notesOn } from "../noteText";

// The signed-in person's own day: visits, tasks due or late, new leads, deals about to close and what is new under the
// bell. Read here for My day (the phone page) and the CRM dashboard, so both show and do the same.

export interface Some<T> { rows: T[]; total: number }
export interface DayVisit {
  visit: { id: number; partyId: number; partyName?: string | null; partyType: string; plannedDate: string; plannedTime?: string | null; purpose?: string | null };
  status: string;
}
export interface DayTask {
  id: number; title: string; type?: string | null; priority?: string | null; due?: string | null; late: boolean;
  about?: string | null; phone?: string | null; link?: string | null; brief?: { kind: "customers" | "leads"; id: number } | null;
  contactId?: number | null;
}
export interface DayLead { id: number; name: string; company?: string | null; phone?: string | null; interest?: string | null; source?: string | null; added?: string | null }
export interface DayDeal { id: number; name: string; with?: string | null; amount?: number | null; currency?: string | null; closes: string; late: boolean }
export interface Day { today: string; visits: DayVisit[]; tasks: Some<DayTask>; newLeads: Some<DayLead>; deals: Some<DayDeal> }

const QUIET = { quiet: true } as AxiosRequestConfig;
const ALERTS = 5;

export const TASK_TYPES: Record<string, string> = { CALL: "Call", MEETING: "Meeting", EMAIL: "Email", TASK: "Task" };
export const VISIT_STATUS: Record<string, { label: string; tone: string }> = {
  PLANNED: { label: "Planned", tone: "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-gray-200" },
  CHECKED_IN: { label: "Checked in", tone: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200" },
  DONE: { label: "Done", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" },
  CANCELLED: { label: "Cancelled", tone: "bg-slate-100 text-slate-500 line-through dark:bg-white/5 dark:text-gray-400" },
  MISSED: { label: "Missed", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
};

/** page: where it is shown; a role may switch off its changes there. */
export function useMyDay(page: string) {
  const { access } = useContext(AuthContext);
  const navigate = useNavigate();
  const tenant = access.superAdmin ? getSelectedTenant() : access.tenantId;
  const mayFinish = hasPermission(access, "CRM:UPDATE") && !pageDenied(access, "/activities", "UPDATE") && !pageDenied(access, page, "UPDATE");
  // A note on a call or meeting just marked done (smart check crm.call-notes); asked when the first one is
  const mayNote = hasPermission(access, "CRM:CREATE") && !pageDenied(access, "/communication-history", "CREATE") && !pageDenied(access, page, "CREATE");

  const [day, setDay] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [alerts, setAlerts] = useState<{ items: InboxItem[]; unread: number }>({ items: [], unread: 0 });
  // Marked done here: they stay in place, with a way back, until the page loads again
  const [done, setDone] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState<number | null>(null);
  const [notes, setNotes] = useState(false);

  const loadAlerts = useCallback(() => {
    // The bell's service being away doesn't take the day away
    Promise.all([notificationsApi.inbox(true, ALERTS), notificationsApi.unreadCount()])
      .then(([items, unread]) => setAlerts({ items, unread }), () => undefined);
  }, []);
  const loadedAt = useRef(0);
  const load = useCallback(async () => {
    loadedAt.current = Date.now();
    setLoading(true);
    try {
      setDay((await axios.get<Day>("/v1/api/crm/my-day")).data);
      setDone(new Set());
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!tenant) return undefined;
    void load();
    loadAlerts();
    // An installed app stays open in the background for days
    const back = () => {
      if (document.visibilityState !== "visible" || Date.now() - loadedAt.current < 60_000) return;
      void load();
      loadAlerts();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener(NOTIFICATIONS_CHANGED, loadAlerts);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener(NOTIFICATIONS_CHANGED, loadAlerts);
    };
  }, [tenant, load, loadAlerts]);

  const finish = async (task: DayTask, isDone: boolean) => {
    setSaving(task.id);
    try {
      await axios.put(`/v1/api/crm/activities/${task.id}/done?done=${isDone}`, null, QUIET);
      setDone((ids) => {
        const next = new Set(ids);
        if (isDone) next.add(task.id);
        else next.delete(task.id);
        return next;
      });
      if (isDone && task.brief && mayNote && !notes) void notesOn().then(setNotes);
    } catch (err) {
      ToasterService.error(t(apiError(err, "The task couldn't be saved")));
    } finally {
      setSaving(null);
    }
  };
  const openAlert = (item: InboxItem) => {
    notificationsApi.markRead(item.id).catch(() => undefined);
    if (item.link?.startsWith("/")) navigate(item.link);
  };

  return { tenant, day, failed, loading, alerts, done, saving, mayFinish, canNote: notes && mayNote, load, loadAlerts, finish, openAlert };
}
