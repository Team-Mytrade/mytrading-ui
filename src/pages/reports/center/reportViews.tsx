// REP-1 (backlog 9.1.7): saved report views. A view is a report's page and its filters as its address keeps them; a
// period saved by name (This month) moves on with the calendar, other dates stay.
import React, { useCallback, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";
import { BookmarkIcon, EnvelopeIcon, TrashIcon } from "@heroicons/react/24/outline";
import { ToasterService } from "../../../Services/ToasterService";
import { errorText } from "../../../access/accessApi";
import { canAccessPath } from "../../../access/access";
import { AuthContext } from "../../../context/AuthContext";
import { formatDateTime, weekDays, weekdayName } from "../../../company/format";
import { PERIOD_GROUPS, PeriodPreset, periodFor, periodOf } from "../../../company/periods";
import { REPORTS } from "./reportCatalogue";
import { language, t } from "../../../i18n/i18n";
import { askConfirm } from "../../../Services/dialogs";

const API = "/v1/api/user/report-views";

/** Step 3: the view emailed to the person looking (theirs alone). day: 1 Monday–7 Sunday, or 1–28 of the month. */
interface Schedule {
  frequency: "DAILY" | "WEEKLY" | "MONTHLY";
  day: number | null;
  hour: number;
  stopped: boolean;
  nextRunAt: string | null;
  lastSentAt: string | null;
  problem: string | null;
}

export interface SavedView {
  id: number;
  name: string;
  path: string;
  query: string;
  period: PeriodPreset | null;
  shared: boolean;
  ownerName: string | null;
  mine: boolean;
  removable: boolean;
  canEmail?: boolean;
  schedule?: Schedule | null;
}

// This feature's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Views": "العروض المحفوظة",
  "Saved views": "العروض المحفوظة",
  "No saved views of this report yet.": "لا عروض محفوظة لهذا التقرير بعد.",
  "Loading…": "جارٍ التحميل…",
  "Shared": "مشترك",
  "by {name}": "من {name}",
  "Save these filters": "احفظ عوامل التصفية هذه",
  "Name": "الاسم",
  "e.g. Gulf customers, this month": "مثل: عملاء الخليج، هذا الشهر",
  "Dates": "التواريخ",
  "Always {period}": "دائمًا {period}",
  "Always these dates": "هذه التواريخ دائمًا",
  "Share with everyone in the company": "مشاركة مع كل من في الشركة",
  "They still need the rights to open the report.": "وتبقى صلاحية فتح التقرير لازمة لهم.",
  "Save view": "حفظ العرض",
  "Update {name}": "تحديث {name}",
  "Remove": "إزالة",
  "Remove the view {name}?": "إزالة العرض {name}؟",
  "Remove the view {name}? Everyone in the company loses it.": "إزالة العرض {name}؟ سيفقده كل من في الشركة.",
  "View saved.": "حُفظ العرض.",
  "View removed.": "أُزيل العرض.",
  "The view could not be saved": "تعذّر حفظ العرض",
  "The view could not be removed": "تعذّرت إزالة العرض",
  "Saved views could not be loaded": "تعذّر تحميل العروض المحفوظة",
  "Email me": "أرسله إليّ",
  "Email me {name}": "أرسل إليّ {name}",
  "Emailed to you as an Excel file, with what your own rights show.": "يصلك بالبريد ملف Excel بما تسمح به صلاحياتك.",
  "How often": "التكرار",
  "Every day": "كل يوم",
  "Every week": "كل أسبوع",
  "Every month": "كل شهر",
  "Day": "اليوم",
  "Day {day}": "يوم {day}",
  "Hour (company time)": "الساعة (بتوقيت الشركة)",
  "Next: {time}": "التالي: {time}",
  "Last sent: {time}": "آخر إرسال: {time}",
  "Stopped: {why}": "متوقف: {why}",
  "Last time it didn't go: {why}": "لم يُرسل آخر مرة: {why}",
  "Start emails": "ابدأ الإرسال",
  "Change": "تغيير",
  "Stop emails": "أوقف الإرسال",
  "Send one now": "أرسل واحدًا الآن",
  "Back": "رجوع",
  "Emails of this view started.": "بدأ إرسال هذا العرض بالبريد.",
  "Emails of this view stopped.": "توقف إرسال هذا العرض بالبريد.",
  "The report is on its way to your email.": "التقرير في طريقه إلى بريدك.",
  "It was not sent": "لم يُرسل",
  "The emails could not be changed": "تعذّر تغيير الإرسال",
  "Emailed": "يُرسل بالبريد",
  "Email stopped": "الإرسال متوقف",
  "Your rights don't allow exporting this report": "صلاحياتك لا تسمح بتصدير هذا التقرير",
  "Your rights don't allow opening this report": "صلاحياتك لا تسمح بفتح هذا التقرير",
  "There is no email address on your account": "لا عنوان بريد في حسابك",
  "The view is no longer shared": "لم يعد العرض مشتركًا",
  "The report was not available": "التقرير غير متاح",
  "The email service was not available": "خدمة البريد غير متاحة",
  "The report could not be made with these filters": "تعذّر إعداد التقرير بعوامل التصفية هذه",
};
const tv = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const PRESETS = PERIOD_GROUPS.flatMap((g) => g.presets);
const presetLabel = (preset: string) => t(PRESETS.find((p) => p.value === preset)?.label ?? preset);

/** The address of a view today: its filters, and the dates its period has now. */
const addressOf = (view: SavedView): string => {
  const params = new URLSearchParams(view.query);
  if (view.period) {
    const dates = periodFor(view.period);
    params.set("from", dates.from);
    params.set("to", dates.to);
  }
  const query = params.toString();
  return query ? `${view.path}?${query}` : view.path;
};

/** Opens a view; the state makes AppLayout draw the report again (a report reads its filters only when it opens). */
const useOpenView = () => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return (view: SavedView) => navigate(addressOf(view), { replace: view.path === pathname, state: { reportView: Date.now() } });
};

const load = () => axios.get<SavedView[]>(API).then((r) => (Array.isArray(r.data) ? r.data : []));

const removeView = async (view: SavedView): Promise<boolean> => {
  const question = view.shared ? "Remove the view {name}? Everyone in the company loses it." : "Remove the view {name}?";
  if (!await askConfirm(tv(question, { name: view.name }))) return false;
  try {
    await axios.delete(`${API}/${view.id}`);
    ToasterService.success(tv("View removed."));
    return true;
  } catch (err) {
    ToasterService.error(tv("The view could not be removed"), errorText(err, t("Please try again.")));
    return false;
  }
};

const Tags: React.FC<{ view: SavedView }> = ({ view }) => (
  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
    {view.period && <span>{presetLabel(view.period)}</span>}
    {view.shared && <span className="rounded-full bg-cyan-50 px-1.5 py-0.5 font-medium text-cyan-700">{tv("Shared")}</span>}
    {view.schedule && <span className={`rounded-full px-1.5 py-0.5 font-medium ${view.schedule.stopped ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-700"}`}>{tv(view.schedule.stopped ? "Email stopped" : "Emailed")}</span>}
    {!view.mine && view.ownerName && <span>{tv("by {name}", { name: view.ownerName })}</span>}
  </span>
);

const inputClass = "h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 focus:border-cyan-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/20";

const DAY_NAMES = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const hours = Array.from({ length: 24 }, (_, h) => h);

/** Emails of one view to the person looking: how often, send one now, stop. */
const EmailPanel: React.FC<{ view: SavedView; onBack: () => void; onChanged: () => Promise<unknown> }> = ({ view, onBack, onChanged }) => {
  const now = view.schedule;
  const [frequency, setFrequency] = useState<Schedule["frequency"]>(now?.frequency ?? "WEEKLY");
  const [weekday, setWeekday] = useState(now?.frequency === "WEEKLY" ? now.day ?? 1 : DAY_NAMES.indexOf(weekDays()[0]) + 1);
  const [monthDay, setMonthDay] = useState(now?.frequency === "MONTHLY" ? now.day ?? 1 : 1);
  const [hour, setHour] = useState(now?.hour ?? 8);
  const [busy, setBusy] = useState(false);

  const run = async (call: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await call();
      ToasterService.success(tv(done));
      await onChanged();
    } catch (err) {
      ToasterService.error(tv("The emails could not be changed"), errorText(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };
  const start = () => run(() => axios.put(`${API}/${view.id}/schedule`, {
    frequency, hour, day: frequency === "WEEKLY" ? weekday : frequency === "MONTHLY" ? monthDay : null,
  }), "Emails of this view started.");
  const stop = () => run(() => axios.delete(`${API}/${view.id}/schedule`), "Emails of this view stopped.");
  const sendNow = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<{ sent: boolean; problem: string | null }>(`${API}/${view.id}/send`);
      if (data.sent) ToasterService.success(tv("The report is on its way to your email."));
      else ToasterService.error(tv("It was not sent"), tv(data.problem ?? ""));
    } catch (err) {
      ToasterService.error(tv("It was not sent"), errorText(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };
  const plain = "h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50";

  return (
    <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); void start(); }}>
      <p className="truncate text-sm font-semibold text-slate-800">{tv("Email me {name}", { name: view.name })}</p>
      <p className="text-xs text-slate-500">{tv("Emailed to you as an Excel file, with what your own rights show.")}</p>
      <select className={inputClass} aria-label={tv("How often")} value={frequency} onChange={(e) => setFrequency(e.target.value as Schedule["frequency"])}>
        <option value="DAILY">{tv("Every day")}</option>
        <option value="WEEKLY">{tv("Every week")}</option>
        <option value="MONTHLY">{tv("Every month")}</option>
      </select>
      <div className="flex gap-2">
        {frequency === "WEEKLY" && (
          <select className={inputClass} aria-label={tv("Day")} value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
            {weekDays().map((d) => <option key={d} value={DAY_NAMES.indexOf(d) + 1}>{weekdayName(d, "long")}</option>)}
          </select>
        )}
        {frequency === "MONTHLY" && (
          <select className={inputClass} aria-label={tv("Day")} value={monthDay} onChange={(e) => setMonthDay(Number(e.target.value))}>
            {hours.concat(24, 25, 26, 27).map((d) => <option key={d} value={d + 1}>{tv("Day {day}", { day: d + 1 })}</option>)}
          </select>
        )}
        <select className={inputClass} aria-label={tv("Hour (company time)")} title={tv("Hour (company time)")} value={hour} onChange={(e) => setHour(Number(e.target.value))}>
          {hours.map((h) => <option key={h} value={h}>{`${String(h).padStart(2, "0")}:00`}</option>)}
        </select>
      </div>
      {now && (
        <div className="space-y-0.5 text-xs text-slate-600">
          {now.nextRunAt && <p>{tv("Next: {time}", { time: formatDateTime(now.nextRunAt) })}</p>}
          {now.lastSentAt && <p>{tv("Last sent: {time}", { time: formatDateTime(now.lastSentAt) })}</p>}
          {now.problem && <p className="text-red-700">{tv(now.stopped ? "Stopped: {why}" : "Last time it didn't go: {why}", { why: tv(now.problem) })}</p>}
        </div>
      )}
      <button type="submit" disabled={busy} className="h-9 w-full rounded-lg bg-cyan-600 px-3 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
        {tv(now && !now.stopped ? "Change" : "Start emails")}
      </button>
      <div className="flex gap-2">
        <button type="button" disabled={busy} className={plain} onClick={() => void sendNow()}>{tv("Send one now")}</button>
        {now && <button type="button" disabled={busy} className={plain} onClick={() => void stop()}>{tv("Stop emails")}</button>}
      </div>
      <button type="button" className="text-xs font-medium text-cyan-700 hover:underline" onClick={onBack}>{tv("Back")}</button>
    </form>
  );
};

/** "Views" in a report's filter bar: open, save, change and remove its saved views. */
export const ReportViewsMenu: React.FC = () => {
  const { pathname, search } = useLocation();
  const openView = useOpenView();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The panel opens towards the side with room: a wrapped filter bar puts the button on the other one
  const [side, setSide] = useState<"left" | "right">("right");
  const [views, setViews] = useState<SavedView[] | null>(null);
  // The view whose emails are being set
  const [emailing, setEmailing] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [dates, setDates] = useState("");
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);

  const params = new URLSearchParams(search);
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  // The periods these dates are today: each can be kept by name
  const periods = from && to ? PRESETS.filter((p) => { const d = periodFor(p.value); return d.from === from && d.to === to; }) : [];
  const chosen = dates === "fixed" || periods.some((p) => p.value === dates) ? dates : periods.length ? periodOf(from, to).preset : "fixed";

  const reload = useCallback(() => load()
    .then((list) => setViews(list.filter((v) => v.path === pathname)))
    .catch((err) => {
      setViews([]);
      ToasterService.error(tv("Saved views could not be loaded"), errorText(err, t("Please try again.")));
    }), [pathname]);

  useEffect(() => {
    if (!open) return;
    setEmailing(null);
    void reload();
    const outside = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, reload]);

  if (!REPORTS.some((r) => r.path === pathname && pathname.startsWith("/reports/"))) return null;

  const emailView = views?.find((v) => v.id === emailing);
  const same = views?.find((v) => v.mine && v.name.toLowerCase() === name.trim().toLowerCase());
  const save = async () => {
    if (!name.trim()) return;
    const filters = new URLSearchParams(search);
    const period = chosen === "fixed" ? null : chosen;
    if (period) {
      filters.delete("from");
      filters.delete("to");
    }
    const body = { name: name.trim(), path: pathname, query: filters.toString(), period, shared };
    setBusy(true);
    try {
      if (same) await axios.put(`${API}/${same.id}`, body);
      else await axios.post(API, body);
      ToasterService.success(tv("View saved."));
      setName("");
      setShared(false);
      setDates("");
      await reload();
    } catch (err) {
      ToasterService.error(tv("The view could not be saved"), errorText(err, t("Please try again.")));
    } finally {
      setBusy(false);
    }
  };

  // Typing the name of an own view takes over whether it is shared
  const typeName = (value: string) => {
    setName(value);
    const own = views?.find((v) => v.mine && v.name.toLowerCase() === value.trim().toLowerCase());
    if (own) setShared(own.shared);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        onClick={(e) => {
          const at = e.currentTarget.getBoundingClientRect();
          setSide(at.left + at.width / 2 < window.innerWidth / 2 ? "left" : "right");
          setOpen((o) => !o);
        }}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <BookmarkIcon className="h-4 w-4" /> {tv("Views")}
      </button>
      {open && (
        <div style={{ [side]: 0 }} className="absolute z-30 mt-1 w-80 max-w-[85vw] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          {emailView ? (
            <EmailPanel key={`${emailView.id}-${emailView.schedule ? 1 : 0}`} view={emailView} onBack={() => setEmailing(null)} onChanged={reload} />
          ) : (
          <>
          {views === null ? (
            <p className="py-2 text-sm text-slate-500">{tv("Loading…")}</p>
          ) : views.length === 0 ? (
            <p className="py-2 text-sm text-slate-500">{tv("No saved views of this report yet.")}</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {views.map((v) => (
                <li key={v.id} className="flex items-center gap-1 rounded-lg hover:bg-cyan-50">
                  <button type="button" className="min-w-0 flex-1 px-2 py-1.5 text-start" onClick={() => { setOpen(false); openView(v); }}>
                    <span className="block truncate text-sm font-medium text-slate-800">{v.name}</span>
                    <Tags view={v} />
                  </button>
                  {(v.canEmail || v.schedule) && (
                    <button type="button" aria-label={tv("Email me {name}", { name: v.name })} title={tv("Email me")}
                      className={`p-2 hover:text-cyan-700 ${v.schedule && !v.schedule.stopped ? "text-cyan-600" : "text-slate-400"}`} onClick={() => setEmailing(v.id)}>
                      <EnvelopeIcon className="h-4 w-4" />
                    </button>
                  )}
                  {v.removable && (
                    <button type="button" aria-label={`${tv("Remove")} ${v.name}`} title={tv("Remove")} className="p-2 text-slate-400 hover:text-red-600"
                      onClick={() => void removeView(v).then((done) => { if (done) void reload(); })}>
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form className="mt-2 space-y-2 border-t border-slate-100 pt-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <p className="text-xs font-semibold text-slate-600">{tv("Save these filters")}</p>
            <input className={inputClass} aria-label={tv("Name")} maxLength={80} value={name} placeholder={tv("e.g. Gulf customers, this month")}
              onChange={(e) => typeName(e.target.value)} />
            {periods.length > 0 && (
              <select className={inputClass} aria-label={tv("Dates")} value={chosen} onChange={(e) => setDates(e.target.value)}>
                {periods.map((p) => <option key={p.value} value={p.value}>{tv("Always {period}", { period: t(p.label) })}</option>)}
                <option value="fixed">{tv("Always these dates")}</option>
              </select>
            )}
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              <span>
                {tv("Share with everyone in the company")}
                <span className="block text-slate-500">{tv("They still need the rights to open the report.")}</span>
              </span>
            </label>
            <button type="submit" disabled={busy || views === null || !name.trim()}
              className="h-9 w-full rounded-lg bg-cyan-600 px-3 text-sm font-medium text-white hover:bg-cyan-700 disabled:opacity-50">
              {same ? tv("Update {name}", { name: same.name }) : tv("Save view")}
            </button>
          </form>
          </>
          )}
        </div>
      )}
    </div>
  );
};

/** The saved views on the Report Center: of the reports the person can open (a module's page: that module's). */
export const SavedViewsSection: React.FC<{ module?: string; search: string }> = ({ module, search }) => {
  const { access } = useContext(AuthContext);
  const openView = useOpenView();
  const [views, setViews] = useState<SavedView[]>([]);

  useEffect(() => {
    // Not worth an error on this page: the reports below still open
    load().then(setViews).catch(() => setViews([]));
  }, []);

  const query = search.trim().toLowerCase();
  const shown = views
    .map((view) => ({ view, report: REPORTS.find((r) => r.path === view.path) }))
    .filter(({ view, report }) => report && canAccessPath(access, view.path) && (!module || report.module === module)
      && (!query || [view.name, report.title, t(report.title)].some((text) => text.toLowerCase().includes(query))));
  if (shown.length === 0) return null;
  return (
    <section>
      <h2 className="mb-2 text-base font-semibold text-slate-900">{tv("Saved views")}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map(({ view, report }) => (
          <div key={view.id} className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white p-3 hover:border-cyan-300">
            <button type="button" className="min-w-0 flex-1 text-start" onClick={() => openView(view)}>
              <span className="block truncate text-sm font-semibold text-slate-900">{view.name}</span>
              <span className="block text-xs text-slate-500">{t(report!.title)}</span>
              <Tags view={view} />
            </button>
            {view.removable && (
              <button type="button" aria-label={`${tv("Remove")} ${view.name}`} title={tv("Remove")} className="p-1 text-slate-400 hover:text-red-600"
                onClick={() => void removeView(view).then((done) => { if (done) setViews((list) => list.filter((v) => v.id !== view.id)); })}>
                <TrashIcon className="h-4 w-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};
