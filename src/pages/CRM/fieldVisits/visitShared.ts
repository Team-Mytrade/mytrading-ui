// Field sales visits (8.6.3 step 3): the shapes of crm-service VisitReportService, shared by the visit map (CRM → Visit
// map) and the Visit Report (Report Center). English wording is the key; this feature's Arabic is here, so the shared
// dictionary stays almost untouched.
import { formatNumber } from "../../../company/format";
import { language, t } from "../../../i18n/i18n";

export const VISIT_REPORT_API = "/v1/api/crm/report-center/visits";

/** One group's figures: done + onSite were made; missed: their day passed; toCome: today or later. */
export interface VisitGroup {
  key: string;
  label?: string | null;
  visits: number;
  done: number;
  onSite: number;
  missed: number;
  cancelled: number;
  toCome: number;
  madePercent?: number | null;
  parties: number;
  avgMinutes?: number | null;
  medianMinutes?: number | null;
  far: number;
  photos: number;
}

export interface VisitPoint { lat: number; lng: number }

export interface VisitLine {
  id: number;
  partyType: "CUSTOMER" | "LEAD";
  partyId: number;
  partyName?: string | null;
  rep: string;
  repName?: string | null;
  plannedDate: string;
  plannedTime?: string | null;
  purpose?: string | null;
  status: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  minutesOnSite?: number | null;
  distanceMeters?: number | null;
  far: boolean;
  outcome?: string | null;
  cancelReason?: string | null;
  photo: boolean;
  mine: boolean;
  /** Where they checked in; only for the map, and only to whoever may see it. */
  at?: VisitPoint | null;
  accuracy?: number | null;
  /** Where the customer or lead is, learnt at the first visit. */
  usual?: VisitPoint | null;
  /** They checked in somewhere this person may not see. */
  hidden: boolean;
  partyKey: string;
  periodKey: string;
}

export interface VisitReportData {
  from: string;
  to: string;
  today: string;
  trend: "DAY" | "WEEK" | "MONTH";
  farMetres: number;
  totals: VisitGroup;
  people: VisitGroup[];
  parties: VisitGroup[];
  periods: VisitGroup[];
  visits: VisitLine[];
  leftOut: number;
  hiddenPlaces: number;
}

const AR: Record<string, string> = {
  // Statuses
  "Planned": "مخطط لها",
  "Checked in": "في الموقع",
  "Done": "تمت",
  "Missed": "فائتة",
  "Cancelled": "ملغاة",
  // The map
  "The day's visits on the map: who is where, and how far each person has come": "زيارات اليوم على الخريطة: من أين، وإلى أين وصل كل شخص",
  "The visits could not be loaded": "تعذّر تحميل الزيارات",
  "At a customer now": "عند عميل الآن",
  "To come": "قادمة",
  "Far from the usual place": "بعيدًا عن المكان المعتاد",
  "Updated {time}": "حُدّثت {time}",
  "{made} of {count} made": "تمت {made} من {count}",
  "At {name} since {time}": "عند {name} منذ {time}",
  "Not checked out": "دون تسجيل مغادرة",
  "Not checked out of {name}, in at {time}": "لم تُسجّل المغادرة من {name}، الوصول {time}",
  "Last at {name}, left at {time}": "كان آخرها عند {name}، غادر {time}",
  "Not checked in yet": "لم يسجّل الوصول بعد",
  "Show everyone": "عرض الجميع",
  "Not on the map": "ليست على الخريطة",
  "The usual place of {name}": "المكان المعتاد لـ {name}",
  "The line joins the check-ins in the order they were made; it is not the road taken.": "يصل الخط بين مواقع تسجيل الوصول بترتيبها؛ وليس الطريق الذي سُلك.",
  "Choose a person to see their round in order.": "اختر شخصًا لترى جولته بالترتيب.",
  "Not on the map: {count}. A customer's place is learnt at the first check-in there.": "ليست على الخريطة: {count}. يُعرف مكان العميل عند أول تسجيل وصول لديه.",
  "Where people checked in is shown only to them, whoever manages their team, and CRM administrators. Not shown to you: {count}.": "لا يُعرض مكان تسجيل الوصول إلا لصاحبه ولمن يدير فريقه ولمسؤولي إدارة العملاء. غير المعروض لك: {count}.",
  "Open on Visits": "افتحها في الزيارات",
  "Map of the visits": "خريطة الزيارات",
  "Day of the visits": "يوم الزيارات",
  "See this day on the map": "اعرض هذا اليوم على الخريطة",
  "Visit Report for a longer period": "تقرير الزيارات لفترة أطول",
  // The report
  "Visits planned, made and missed": "الزيارات المخططة والتي تمت والفائتة",
  "By person": "حسب الشخص",
  "By customer or lead": "حسب العميل أو العميل المحتمل",
  "Day by day, week by week or month by month": "يومًا بيوم أو أسبوعًا بأسبوع أو شهرًا بشهر",
  "Whose visits": "زيارات من",
  "Visits planned": "الزيارات المخططة",
  "Visits made": "الزيارات التي تمت",
  "Made": "تمت",
  "Made %": "نسبة التي تمت",
  "{made} of the {due} due": "{made} من {due} مستحقة",
  "None due yet": "لا شيء مستحق بعد",
  "{count} to come": "{count} قادمة",
  "{count} cancelled": "{count} ملغاة",
  "The day passed without a check-in": "مضى اليوم دون تسجيل وصول",
  "Time on site": "الوقت في الموقع",
  "Half stayed longer · average {time}": "نصفها أطول · المتوسط {time}",
  "No check-outs yet": "لا تسجيل مغادرة بعد",
  "Checked in far away": "تسجيل الوصول من بعيد",
  "Far away": "من بعيد",
  "More than {metres} m from the usual place": "أكثر من {metres} م عن المكان المعتاد",
  "Customers and leads visited": "العملاء والعملاء المحتملون الذين زيروا",
  "{made} of {count}": "{made} من {count}",
  "Failed to load the visit report": "تعذّر تحميل تقرير الزيارات",
  "No visits were planned in this period": "لم يُخطط لزيارات في هذه الفترة",
  "A visit counts on the day it was planned for. Made: checked in. Missed: its day passed without a check-in. The share made leaves out cancelled visits and those still to come. Time on site is the median (half stayed longer), with the average beside it. Only the visits you can see on the Visits page count.":
    "تُحتسب الزيارة في اليوم المخطط لها. تمت: سُجّل الوصول. فائتة: مضى يومها دون تسجيل وصول. ولا تدخل الملغاة والقادمة في النسبة. الوقت في الموقع هو الوسيط (نصفها أطول)، ومعه المتوسط. ولا تُحتسب إلا الزيارات التي تراها في صفحة الزيارات.",
  "The {listed} newest visits are listed and exported; {count} older ones count in the figures only. Choose a shorter period or one person to list them.":
    "تُعرض وتُصدّر أحدث {listed} زيارة؛ و{count} أقدم منها تدخل في الأرقام فقط. اختر فترة أقصر أو شخصًا واحدًا لعرضها.",
  "Customer or lead": "العميل أو العميل المحتمل",
  "In and out": "الوصول والمغادرة",
  "Distance": "المسافة",
  "At the usual place": "في المكان المعتاد",
  "{distance} away": "على بعد {distance}",
  "First visit there": "أول زيارة هناك",
  "Map": "الخريطة",
  "Planned time": "الوقت المخطط",
  "Kind": "النوع",
  "Check-in": "الوصول",
  "Check-out": "المغادرة",
  "Minutes on site": "الدقائق في الموقع",
  "Metres from the usual place": "الأمتار عن المكان المعتاد",
  "Why cancelled": "سبب الإلغاء",
  "Photo": "صورة",
  "Yes": "نعم",
  "{h} h {m} min": "{h} س {m} د",
  "{count} m": "{count} م",
  "{count} km": "{count} كم",
  "Only: {what}": "فقط: {what}",
};

/** The text in the screen language: this feature's Arabic first, then the shared dictionary. */
export const tv = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

export const STATUS_LABELS: Record<string, string> = { PLANNED: "Planned", CHECKED_IN: "Checked in", DONE: "Done", MISSED: "Missed", CANCELLED: "Cancelled" };
export const statusText = (status: string) => tv(STATUS_LABELS[status] ?? status);

export const repText = (row: { rep: string; repName?: string | null }) => row.repName || row.rep;

/** 35 min, 1 h 20 min. */
export const minutesText = (minutes?: number | null) => {
  if (minutes === null || minutes === undefined) return "—";
  return minutes < 60 ? t("{count} min", { count: String(minutes) }) : tv("{h} h {m} min", { h: Math.floor(minutes / 60), m: minutes % 60 });
};

/** 240 m, 1.2 km. */
export const distanceText = (metres: number) =>
  metres < 1000 ? tv("{count} m", { count: formatNumber(metres, 0) }) : tv("{count} km", { count: formatNumber(metres / 1000, 1) });

export const made = (g: VisitGroup) => g.done + g.onSite;
