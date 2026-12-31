import { useCallback, useContext, useEffect, useState } from "react";
import axios from "axios";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle, Archive, Ban, CheckCircle2, ExternalLink, FileSearch, Info, MailCheck, Pencil, Plus, RefreshCw, ScrollText, Sparkles, Trash2, X,
} from "lucide-react";
import { formatDate, formatDateTime, formatMoney } from "../../company/format";
import { ToasterService } from "../../Services/ToasterService";
import { INVOICE_API, apiError, todayInput } from "./invoiceShared";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON } from "../Payroll/hrmsUi";
import { language, t } from "../../i18n/i18n";
import { AuthContext } from "../../context/AuthContext";
import { canAccessPath } from "../../access/access";

/**
 * Notices from the tax authority (tax.notice-reading), on Government filings: read with AI from a PDF, a photo or pasted
 * text, checked against the company (its tax number, the days left, its filings for the period, the same notice twice),
 * kept open until replied to and closed, with reminders in the bell before the reply day.
 */

type Level = "OK" | "INFO" | "WARN" | "BLOCK";
type Status = "OPEN" | "REPLIED" | "CLOSED";

interface Check { code: string; level: Level; message: string; value: string | null; other: string | null }
interface AskedItem { what: string; type: string; source: string; sourceName: string | null; page: string | null }
interface FilingLine { kind: string; name: string; periodLabel: string; dueOn: string; status: string; filedOn: string | null; reference: string | null; link: string }
interface Checked {
  checks: Check[];
  asked: AskedItem[];
  filings: FilingLine[];
  duplicate: { id: number; noticeNumber: string; status: Status } | null;
  amountDemanded: number | null;
  canSave: boolean;
}
interface AskedRequest { what: string; type: string; source: string }
interface Draft {
  authority: string | null; country: string | null; noticeNumber: string | null; noticeDate: string | null; taxNumber: string | null;
  tax: string; kind: string; periodFrom: string | null; periodTo: string | null; replyBy: string | null; currency: string | null;
  taxDemanded: number | null; penalty: number | null; interest: number | null; totalDemanded: number | null; summary: string | null;
  asked: AskedRequest[]; howToReply: string | null; fileName: string | null;
}
interface Notice {
  id: number; authority: string; country: string | null; noticeNumber: string | null; noticeDate: string | null; taxNumber: string | null;
  tax: string; kind: string; periodFrom: string | null; periodTo: string | null; periodLabel: string | null; replyBy: string | null;
  daysLeft: number | null; status: Status; urgency: "LATE" | "TODAY" | "SOON" | "ON_TIME" | "NO_DATE" | null; currency: string | null;
  amountDemanded: number | null; summary: string; asked: AskedItem[]; howToReply: string | null; fileName: string | null;
  recordedBy: string | null; recordedAt: string | null; repliedOn: string | null; replyReference: string | null; replyNote: string | null;
  repliedBy: string | null; closedOn: string | null; outcome: string | null; amountPaid: number | null; closedBy: string | null;
}
interface Notices { notices: Notice[]; canRecord: boolean }
interface ReadingStatus { configured: boolean; enabled: boolean; usedThisMonth: number; monthlyLimit: number | null; message: string | null }
interface Reading {
  fileName: string; taxNotice: boolean; taxpayerName: string | null; replyWithinDays: number | null; draft: Draft; checked: Checked;
  unreadable: string[]; usedThisMonth: number; monthlyLimit: number | null;
}

interface Form {
  authority: string; country: string; noticeNumber: string; noticeDate: string; taxNumber: string; tax: string; kind: string;
  periodFrom: string; periodTo: string; replyBy: string; currency: string; taxDemanded: string; penalty: string; interest: string;
  totalDemanded: string; summary: string; howToReply: string; fileName: string; asked: AskedRequest[];
}

const API = `${INVOICE_API}/government-filings/notices`;
const INPUT =
  "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const LABEL = "block text-xs font-semibold text-slate-600 dark:text-gray-300";

const TAXES: Record<string, string> = {
  VAT: "VAT", GST: "GST", CORPORATE_TAX: "Corporate Tax", WITHHOLDING: "Withholding tax (TDS / TCS)", EXCISE: "Excise tax",
  CUSTOMS: "Customs duty", INCOME_TAX: "Income tax", ZAKAT: "Zakat", OTHER: "Other tax",
};
const KINDS: Record<string, string> = {
  INFORMATION_REQUEST: "Asks for information", AUDIT: "Audit or inspection", ASSESSMENT: "Assessment", PENALTY: "Penalty",
  REFUND: "About a refund", LATE_FILING: "Late filing or payment", REGISTRATION: "Registration", OTHER: "Other",
};
const ASK_TYPES: Record<string, string> = {
  DOCUMENT: "Document", EXPLANATION: "Explanation", PAYMENT: "Payment", FILING: "Filing", MEETING: "Meeting", OTHER: "Other",
};
const SOURCES: Record<string, string> = {
  SALES_REGISTER: "Sales Register", PURCHASE_REGISTER: "Purchase Register", CREDIT_NOTES: "Credit and debit notes", VAT_RETURN: "VAT Return",
  GST_RETURNS: "GST Returns (India)", LEDGER: "General Ledger", FINANCIAL_STATEMENTS: "Financial Statements", BANK: "Cash & Bank Book",
  CUSTOMS: "Customs declarations", TDS: "TDS Register", PAYROLL: "Payroll Register", CORPORATE_TAX: "Corporate Tax (UAE)", NONE: "Not in MyTrade",
};
const STATUS: Record<Status, { label: string; tone: string }> = {
  OPEN: { label: "Open", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-900/20 dark:text-cyan-300" },
  REPLIED: { label: "Replied", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300" },
  CLOSED: { label: "Closed", tone: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300" },
};
const URGENCY: Record<string, { label: string; tone: string }> = {
  LATE: { label: "Reply late", tone: "text-rose-600" },
  TODAY: { label: "Reply due today", tone: "text-rose-600" },
  SOON: { label: "Reply due soon", tone: "text-amber-600" },
  ON_TIME: { label: "On time", tone: "text-slate-500" },
  NO_DATE: { label: "No reply day", tone: "text-slate-500" },
};
const LEVEL: Record<Level, { icon: typeof Info; tone: string }> = {
  OK: { icon: CheckCircle2, tone: "text-emerald-700 dark:text-emerald-300" },
  INFO: { icon: Info, tone: "text-slate-600 dark:text-gray-300" },
  WARN: { icon: AlertTriangle, tone: "text-amber-700 dark:text-amber-300" },
  BLOCK: { icon: Ban, tone: "text-rose-700 dark:text-rose-300" },
};
const FILING_STATUS: Record<string, string> = { FILED: "Filed", LATE: "Late", DUE_SOON: "Due soon", TO_FILE: "To file", OPEN: "Period running" };

/** This page's own words in Arabic (kept here, not in ar.ts). */
const AR: Record<string, string> = {
  "Notices from the tax authority": "إشعارات الجهة الضريبية",
  "Letters and emails from the tax authority: what each one asks for, by when, and whether it was replied to.": "رسائل الجهة الضريبية وبريدها: ما يطلبه كل إشعار، وقبل متى، وهل رُدّ عليه.",
  "Read a notice": "اقرأ إشعارًا",
  "Period": "الفترة",
  "Show closed": "إظهار المغلقة",
  "No notices kept yet.": "لا توجد إشعارات محفوظة بعد.",
  "Open": "مفتوح",
  "Replied": "رُدّ عليه",
  "Closed": "مغلق",
  "Reply late": "الرد متأخر",
  "Reply due today": "الرد مستحق اليوم",
  "Reply due soon": "الرد مستحق قريبًا",
  "On time": "في الموعد",
  "No reply day": "بلا يوم للرد",
  "Open notices": "الإشعارات المفتوحة",
  "Reply late or due today": "الرد متأخر أو مستحق اليوم",
  "Notice": "الإشعار",
  "Tax": "الضريبة",
  "Reply by": "الرد قبل",
  "Status": "الحالة",
  "Demanded": "المطلوب",
  "New notice": "إشعار جديد",
  "Upload the notice (PDF or photo) or paste its text. AI reads it into the form; nothing is kept until you save.": "ارفع الإشعار (PDF أو صورة) أو الصق نصه. يقرؤه الذكاء الاصطناعي في النموذج؛ ولا يُحفظ شيء حتى تحفظه.",
  "Paste the notice's text": "الصق نص الإشعار",
  "Read with AI": "اقرأ بالذكاء الاصطناعي",
  "Reading…": "جارٍ القراءة…",
  "Or fill it in by hand": "أو املأه يدويًا",
  "The file goes to Anthropic to be read and isn't kept. {used} of {limit} AI readings used this month.": "يُرسل الملف إلى Anthropic لقراءته ولا يُحفظ. استُخدمت {used} من {limit} قراءة بالذكاء الاصطناعي هذا الشهر.",
  "The file goes to Anthropic to be read and isn't kept.": "يُرسل الملف إلى Anthropic لقراءته ولا يُحفظ.",
  "Read from {file}. Check every field against the notice before saving.": "قُرئ من {file}. طابق كل حقل مع الإشعار قبل الحفظ.",
  "Addressed to {name}.": "موجّه إلى {name}.",
  "The reply day is counted as {days} days from the notice's date.": "حُسب يوم الرد {days} يومًا من تاريخ الإشعار.",
  "Couldn't be read: {fields}.": "تعذّرت قراءة: {fields}.",
  "Who sent it": "الجهة المرسلة",
  "Country": "الدولة",
  "Notice number": "رقم الإشعار",
  "Notice date": "تاريخ الإشعار",
  "Tax number on it": "الرقم الضريبي فيه",
  "Kind": "النوع",
  "Period from": "الفترة من",
  "Period to": "الفترة إلى",
  "Currency": "العملة",
  "Tax demanded": "الضريبة المطلوبة",
  "Penalty": "الغرامة",
  "Interest": "الفوائد",
  "Total demanded": "الإجمالي المطلوب",
  "What it is about": "موضوعه",
  "How to reply": "طريقة الرد",
  "What it asks for": "ما يطلبه",
  "What": "ماذا",
  "Type": "النوع",
  "Where it is in MyTrade": "مكانه في MyTrade",
  "Add a thing it asks for": "أضف شيئًا يطلبه",
  "Remove": "إزالة",
  "Checks": "التحققات",
  "Changed since the last check.": "تغيّر منذ آخر تحقق.",
  "Check again": "تحقّق مجددًا",
  "The company's filings for this period": "إقرارات الشركة لهذه الفترة",
  "Open the filing": "افتح الإقرار",
  "Save the notice": "احفظ الإشعار",
  "Save changes": "احفظ التغييرات",
  "Cancel": "إلغاء",
  "Change": "تغيير",
  "Kept by {name} · {when}": "حفظه {name} · {when}",
  "From {file}": "من {file}",
  "Mark it replied": "حدّده كمردود عليه",
  "Replied on": "تاريخ الرد",
  "Reply reference": "مرجع الرد",
  "Note": "ملاحظة",
  "Mark replied": "حدّد كمردود عليه",
  "Replied on {date}": "رُدّ عليه في {date}",
  "Close it": "أغلقه",
  "Settled on": "تاريخ التسوية",
  "What came of it": "ما انتهى إليه",
  "Amount paid": "المبلغ المدفوع",
  "Close the notice": "أغلق الإشعار",
  "Closed on {date}": "أُغلق في {date}",
  "Paid": "دُفع",
  "By": "بواسطة",
  "Only finance approvers keep and change notices.": "يحفظ معتمدو المالية الإشعارات ويغيّرونها فقط.",
  "Saved": "حُفظ",
  "Asks for information": "يطلب معلومات",
  "Audit or inspection": "تدقيق أو تفتيش",
  "Assessment": "ربط ضريبي",
  "About a refund": "بشأن استرداد",
  "Late filing or payment": "تأخر في التقديم أو الدفع",
  "Registration": "تسجيل",
  "Other": "أخرى",
  "Document": "مستند",
  "Explanation": "توضيح",
  "Payment": "دفع",
  "Filing": "إقرار",
  "Meeting": "اجتماع",
  "Corporate Tax": "ضريبة الشركات",
  "Withholding tax (TDS / TCS)": "ضريبة الاستقطاع (TDS / TCS)",
  "Excise tax": "الضريبة الانتقائية",
  "Customs duty": "الرسوم الجمركية",
  "Income tax": "ضريبة الدخل",
  "Zakat": "الزكاة",
  "Other tax": "ضريبة أخرى",
  "VAT": "ضريبة القيمة المضافة",
  "Sales Register": "سجل المبيعات",
  "Purchase Register": "سجل المشتريات",
  "Credit and debit notes": "الإشعارات الدائنة والمدينة",
  "VAT Return": "إقرار ضريبة القيمة المضافة",
  "GST Returns (India)": "إقرارات GST (الهند)",
  "General Ledger": "دفتر الأستاذ العام",
  "Financial Statements": "القوائم المالية",
  "Cash & Bank Book": "دفتر النقد والبنك",
  "Customs declarations": "البيانات الجمركية",
  "TDS Register": "سجل TDS",
  "Payroll Register": "سجل الرواتب",
  "Corporate Tax (UAE)": "ضريبة الشركات (الإمارات)",
  "Not in MyTrade": "ليس في MyTrade",
  "Filed": "مُقدَّم",
  "Late": "متأخر",
  "Due soon": "يستحق قريبًا",
  "To file": "للتقديم",
  "Period running": "الفترة جارية",
  "Due {date}": "يستحق {date}",
};

/** The checks' words in Arabic by code; {value} and {other} are the check's date, number or name. */
const CHECK_AR: Record<string, string> = {
  AUTHORITY_MISSING: "أدخل الجهة التي أرسلت الإشعار.",
  SUMMARY_MISSING: "اكتب في سطر أو سطرين موضوع الإشعار.",
  NOTICE_DATE_FUTURE: "تاريخ الإشعار {value} في المستقبل. تحقّق منه.",
  TAX_NUMBER_UNREAD: "تعذّرت قراءة ملف الشركة لمقارنة الرقم الضريبي؛ تحقّق منه بنفسك.",
  TAX_NUMBER_NONE: "لم يُعثر على رقم ضريبي في الإشعار.",
  TAX_NUMBER_UNKNOWN: "لا يوجد في ملف الشركة رقم ضريبي لمقارنة {value} به.",
  TAX_NUMBER_OURS: "الإشعار موجّه إلى الرقم الضريبي للشركة {value}.",
  TAX_NUMBER_OTHER: "الإشعار موجّه إلى الرقم الضريبي {value}، وهو ليس رقم الشركة ({other}). تأكّد أن الإشعار لكم.",
  REPLY_BY_MISSING: "لم يُعثر على يوم للرد. أدخله من الإشعار، أو اتركه فارغًا إن لم يُطلب إرسال شيء.",
  REPLY_BY_BEFORE_NOTICE: "يوم الرد قبل تاريخ الإشعار. تحقّق من التاريخين.",
  REPLY_BY_LATE: "مضى يوم الرد {value}. ردّ في أقرب وقت، أو اطلب من الجهة مهلة إضافية.",
  REPLY_BY_TODAY: "الرد مستحق اليوم.",
  REPLY_BY_SOON: "الأيام المتبقية للرد قليلة: {value}، حتى {other}.",
  REPLY_BY_OK: "الأيام المتبقية للرد: {value}، حتى {other}.",
  PERIOD_NONE: "لم يُعثر على فترة ضريبية في الإشعار.",
  PERIOD_BACKWARDS: "تنتهي الفترة قبل أن تبدأ. تحقّق من التاريخين.",
  PERIOD_FUTURE: "لم تنتهِ الفترة بعد. تحقّق من تواريخها.",
  AMOUNT_NEGATIVE: "لا يكون المبلغ أقل من صفر؛ أدخل ما يطلبه الإشعار.",
  AMOUNTS_DONT_ADD_UP: "مجموع الضريبة والغرامة والفوائد {value} وليس الإجمالي {other}. راجع المبالغ في الإشعار.",
  CURRENCY_UNKNOWN: "«{value}» ليس رمز عملة؛ اختر العملة.",
  DUPLICATE: "الإشعار {value} محفوظ هنا من قبل. افتحه بدل حفظه مرتين.",
  FILINGS_NOT_KEPT: "لا يحفظ مكتب الإقرارات الحكومية إقرارات هذه الضريبة، فلا شيء يُقارن بهذه الفترة.",
  FILINGS_NONE: "لا توجد في مكتب الإقرارات الحكومية إقرارات لهذه الضريبة في هذه الفترة.",
  FILINGS_FILED: "إقرارات الشركة لهذه الضريبة في هذه الفترة محدّدة كمقدَّمة ({value}).",
  FILINGS_NOT_FILED: "{value} من {other} من إقرارات الشركة لهذه الضريبة في هذه الفترة غير محدّدة كمقدَّمة. قد يكون الإشعار عنها.",
  NOT_A_NOTICE: "لا يبدو هذا إشعارًا من جهة ضريبية. راجعه قبل حفظه.",
};

const tr = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : own;
};

const checkText = (c: Check): string => {
  const own = language() === "ar" ? CHECK_AR[c.code] : undefined;
  return own ? own.replace("{value}", c.value ?? "").replace("{other}", c.other ?? "") : c.message;
};

const emptyForm = (): Form => ({
  authority: "", country: "", noticeNumber: "", noticeDate: "", taxNumber: "", tax: "VAT", kind: "INFORMATION_REQUEST", periodFrom: "",
  periodTo: "", replyBy: "", currency: "", taxDemanded: "", penalty: "", interest: "", totalDemanded: "", summary: "", howToReply: "",
  fileName: "", asked: [],
});

const text = (v: string | number | null | undefined) => (v == null ? "" : String(v));

const fromDraft = (d: Draft): Form => ({
  authority: text(d.authority), country: text(d.country), noticeNumber: text(d.noticeNumber), noticeDate: text(d.noticeDate),
  taxNumber: text(d.taxNumber), tax: d.tax || "OTHER", kind: d.kind || "OTHER", periodFrom: text(d.periodFrom), periodTo: text(d.periodTo),
  replyBy: text(d.replyBy), currency: text(d.currency), taxDemanded: text(d.taxDemanded), penalty: text(d.penalty), interest: text(d.interest),
  totalDemanded: text(d.totalDemanded), summary: text(d.summary), howToReply: text(d.howToReply), fileName: text(d.fileName),
  asked: (d.asked ?? []).map((a) => ({ what: a.what ?? "", type: a.type || "OTHER", source: a.source || "NONE" })),
});

const fromNotice = (n: Notice): Form => ({
  authority: n.authority, country: text(n.country), noticeNumber: text(n.noticeNumber), noticeDate: text(n.noticeDate), taxNumber: text(n.taxNumber),
  tax: n.tax, kind: n.kind, periodFrom: text(n.periodFrom), periodTo: text(n.periodTo), replyBy: text(n.replyBy), currency: text(n.currency),
  taxDemanded: "", penalty: "", interest: "", totalDemanded: text(n.amountDemanded), summary: n.summary, howToReply: text(n.howToReply),
  fileName: text(n.fileName), asked: n.asked.map((a) => ({ what: a.what, type: a.type, source: a.source })),
});

const orNull = (v: string) => (v.trim() ? v.trim() : null);
const number = (v: string) => (v.trim() && !Number.isNaN(Number(v)) ? Number(v) : null);

const toDraft = (f: Form): Draft => ({
  authority: orNull(f.authority), country: orNull(f.country), noticeNumber: orNull(f.noticeNumber), noticeDate: orNull(f.noticeDate),
  taxNumber: orNull(f.taxNumber), tax: f.tax, kind: f.kind, periodFrom: orNull(f.periodFrom), periodTo: orNull(f.periodTo), replyBy: orNull(f.replyBy),
  currency: orNull(f.currency), taxDemanded: number(f.taxDemanded), penalty: number(f.penalty), interest: number(f.interest),
  totalDemanded: number(f.totalDemanded), summary: orNull(f.summary), howToReply: orNull(f.howToReply), fileName: orNull(f.fileName),
  asked: f.asked.filter((a) => a.what.trim()).map((a) => ({ ...a, what: a.what.trim() })),
});

const money = (amount: number | null, currency: string | null) => (amount == null ? "—" : formatMoney(amount, currency ?? ""));

export default function TaxNotices() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<Notices | null>(null);
  const [hidden, setHidden] = useState(false);
  const [openId, setOpenId] = useState<number | "new" | null>(null);
  const [showClosed, setShowClosed] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data: notices } = await axios.get<Notices>(API);
      setData(notices);
    } catch (err) {
      // HR approvers see the desk without finance's view right: no card for them
      if (axios.isAxiosError(err) && err.response?.status === 403) setHidden(true);
      else ToasterService.error(apiError(err, "Could not load the tax notices"));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // The bell reminder opens the notice it is about
  const asked = params.get("notice");
  useEffect(() => {
    if (asked && data && data.notices.some((n) => String(n.id) === asked)) setOpenId(Number(asked));
  }, [asked, data]);

  if (hidden || !data) return null;

  const close = () => {
    setOpenId(null);
    if (asked) {
      params.delete("notice");
      setParams(params, { replace: true });
    }
  };

  const saved = (n: Notice) => {
    setData((d) => (d ? { ...d, notices: d.notices.some((x) => x.id === n.id) ? d.notices.map((x) => (x.id === n.id ? n : x)) : [n, ...d.notices] } : d));
    setOpenId(n.id);
  };

  const open = data.notices.filter((n) => n.status === "OPEN");
  const pressing = open.filter((n) => n.urgency === "LATE" || n.urgency === "TODAY").length;
  const shown = showClosed ? data.notices : data.notices.filter((n) => n.status !== "CLOSED");
  const current = typeof openId === "number" ? data.notices.find((n) => n.id === openId) ?? null : null;

  return (
    <div className={CARD} data-tax-notices>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4 dark:border-gray-800">
        <div className="max-w-2xl">
          <h3 className={`${CARD_TITLE} flex items-center gap-2`}><ScrollText className="h-4 w-4" /> {tr("Notices from the tax authority")}</h3>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {tr("Letters and emails from the tax authority: what each one asks for, by when, and whether it was replied to.")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {tr("Open notices")}: <span className="font-semibold text-slate-700 dark:text-gray-200">{open.length}</span>
            {" · "}
            {tr("Reply late or due today")}: <span className={`font-semibold ${pressing > 0 ? "text-rose-600" : "text-slate-700 dark:text-gray-200"}`}>{pressing}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-gray-300">
            <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> {tr("Show closed")}
          </label>
          {data.canRecord && (
            <button type="button" className={PRIMARY_BUTTON} onClick={() => setOpenId("new")} data-read-notice>
              <FileSearch className="h-4 w-4" /> {tr("Read a notice")}
            </button>
          )}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="p-4 text-sm text-slate-500">{tr("No notices kept yet.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="text-xs text-slate-500">
              <tr>
                <th className="px-4 py-2 text-start font-semibold">{tr("Notice")}</th>
                <th className="px-4 py-2 text-start font-semibold">{tr("Tax")}</th>
                <th className="px-4 py-2 text-start font-semibold">{tr("Reply by")}</th>
                <th className="px-4 py-2 text-start font-semibold">{tr("Status")}</th>
                <th className="px-4 py-2 text-end font-semibold">{tr("Demanded")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-gray-800">
              {shown.map((n) => (
                <tr key={n.id} data-notice={n.id} onClick={() => setOpenId(n.id)} className="cursor-pointer hover:bg-slate-50 dark:hover:bg-gray-800/50">
                  <td className="px-4 py-2">
                    <div className="font-medium text-slate-800 dark:text-white">{n.authority}</div>
                    <div className="text-xs text-slate-500">{[n.noticeNumber, n.noticeDate ? formatDate(n.noticeDate) : null].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="text-slate-700 dark:text-gray-200">{tr(TAXES[n.tax] ?? n.tax)}</div>
                    <div className="text-xs text-slate-500">{tr(KINDS[n.kind] ?? n.kind)}{n.periodLabel ? ` · ${n.periodLabel}` : ""}</div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="text-slate-700 dark:text-gray-200">{n.replyBy ? formatDate(n.replyBy) : "—"}</div>
                    {n.urgency && <div className={`text-xs ${URGENCY[n.urgency].tone}`} data-urgency={n.urgency}>{tr(URGENCY[n.urgency].label)}</div>}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS[n.status].tone}`}>{tr(STATUS[n.status].label)}</span>
                  </td>
                  <td className="px-4 py-2 text-end text-slate-700 dark:text-gray-200">{money(n.amountDemanded, n.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {openId !== null && (
        <NoticeDrawer key={String(openId)} notice={current} canRecord={data.canRecord} onClose={close} onSaved={saved} />
      )}
    </div>
  );
}

/** A notice: read and checked before it is kept, or a kept one shown, changed, replied to and closed. */
function NoticeDrawer({ notice, canRecord, onClose, onSaved }: {
  notice: Notice | null; canRecord: boolean; onClose: () => void; onSaved: (n: Notice) => void;
}) {
  const { access } = useContext(AuthContext);
  const [mode, setMode] = useState<"read" | "form" | "view">(notice ? "view" : "read");
  const [form, setForm] = useState<Form>(() => (notice ? fromNotice(notice) : emptyForm()));
  const [checked, setChecked] = useState<Checked | null>(null);
  const [stale, setStale] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [status, setStatus] = useState<ReadingStatus | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [repliedOn, setRepliedOn] = useState(todayInput());
  const [replyReference, setReplyReference] = useState("");
  const [replyNote, setReplyNote] = useState("");
  const [closedOn, setClosedOn] = useState(todayInput());
  const [outcome, setOutcome] = useState("");
  const [amountPaid, setAmountPaid] = useState("");

  useEffect(() => {
    if (notice) return;
    axios.get<ReadingStatus>(`${API}/reading`).then(({ data }) => setStatus(data)).catch(() => setStatus(null));
  }, [notice]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (checked) setStale(true);
  };
  const setAsked = (i: number, part: Partial<AskedRequest>) => set("asked", form.asked.map((a, j) => (j === i ? { ...a, ...part } : a)));

  const read = async () => {
    setBusy(true);
    try {
      const body = new FormData();
      if (file) body.append("file", file);
      if (pasted.trim()) body.append("text", pasted.trim());
      body.append("lang", language() === "ar" ? "ar" : "en");
      const { data } = await axios.post<Reading>(`${API}/read`, body);
      setReading(data);
      setForm(fromDraft(data.draft));
      setChecked(data.checked);
      setStale(false);
      setMode("form");
    } catch (err) {
      ToasterService.error(apiError(err, "The notice couldn't be read"));
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<Checked>(`${API}/check`, toDraft(form), { params: notice ? { id: notice.id } : {} });
      setChecked(data);
      setStale(false);
    } catch (err) {
      ToasterService.error(apiError(err, "The notice couldn't be checked"));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const { data } = notice ? await axios.put<Notice>(`${API}/${notice.id}`, toDraft(form)) : await axios.post<Notice>(API, toDraft(form));
      ToasterService.success(tr("Saved"));
      setMode("view");
      setChecked(null);
      onSaved(data);
    } catch (err) {
      ToasterService.error(apiError(err, "The notice couldn't be saved"));
    } finally {
      setBusy(false);
    }
  };

  const act = async (path: "replied" | "closed", body: object) => {
    if (!notice) return;
    setBusy(true);
    try {
      const { data } = await axios.post<Notice>(`${API}/${notice.id}/${path}`, body);
      ToasterService.success(tr("Saved"));
      onSaved(data);
    } catch (err) {
      ToasterService.error(apiError(err, "The notice couldn't be saved"));
    } finally {
      setBusy(false);
    }
  };

  const mayOpen = (page: string | null) => !!page && !!access && canAccessPath(access, page);
  const blocked = checked?.checks.some((c) => c.level === "BLOCK") ?? false;

  const askedList = (items: AskedItem[]) => (
    <ul className="mt-1 space-y-1 text-sm text-slate-700 dark:text-gray-200">
      {items.map((a, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-2" data-asked={a.source}>
          <span className="rounded bg-slate-100 px-1.5 text-[11px] text-slate-600 dark:bg-gray-800 dark:text-gray-300">{tr(ASK_TYPES[a.type] ?? a.type)}</span>
          <span>{a.what}</span>
          {a.page && mayOpen(a.page) ? (
            <a href={a.page} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-cyan-700 hover:underline">
              {tr(SOURCES[a.source] ?? a.sourceName ?? a.source)} <ExternalLink className="h-3 w-3" />
            </a>
          ) : a.source !== "NONE" ? <span className="text-xs text-slate-500">{tr(SOURCES[a.source] ?? a.source)}</span> : null}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="fixed inset-0 z-[99999] flex justify-end bg-black/30" onClick={onClose}>
      <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white p-5 shadow-xl dark:bg-[#191919]" onClick={(e) => e.stopPropagation()} data-notice-drawer>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{notice ? notice.authority : tr("New notice")}</h3>
            {notice && (
              <div className="text-xs text-slate-500">
                {[notice.noticeNumber, tr(TAXES[notice.tax] ?? notice.tax), tr(STATUS[notice.status].label)].filter(Boolean).join(" · ")}
              </div>
            )}
          </div>
          <button type="button" className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" onClick={onClose} aria-label={t("Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>

        {mode === "read" && (
          <div className="mt-4 space-y-3" data-reader>
            <p className="text-sm text-slate-600 dark:text-gray-300">
              {tr("Upload the notice (PDF or photo) or paste its text. AI reads it into the form; nothing is kept until you save.")}
            </p>
            {status?.message && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-200" data-ai-off>{status.message}</p>}
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" className="block w-full text-sm"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-notice-file />
            <textarea className={`${INPUT} h-32 w-full`} maxLength={20000} value={pasted} placeholder={tr("Paste the notice's text")}
              onChange={(e) => setPasted(e.target.value)} data-notice-text />
            <p className="text-[11px] text-slate-500">
              {status && status.monthlyLimit != null
                ? tr("The file goes to Anthropic to be read and isn't kept. {used} of {limit} AI readings used this month.", { used: status.usedThisMonth, limit: status.monthlyLimit })
                : tr("The file goes to Anthropic to be read and isn't kept.")}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button type="button" className="text-xs font-medium text-cyan-700 hover:underline" onClick={() => setMode("form")} data-by-hand>
                <Pencil className="me-1 inline h-3.5 w-3.5" />{tr("Or fill it in by hand")}
              </button>
              <button type="button" className={PRIMARY_BUTTON} data-read
                disabled={busy || (!file && !pasted.trim()) || !status || !status.configured || !status.enabled || !!status.message}
                onClick={() => void read()}>
                <Sparkles className="h-4 w-4" /> {busy ? tr("Reading…") : tr("Read with AI")}
              </button>
            </div>
          </div>
        )}

        {mode === "form" && (
          <div className="mt-4 space-y-4" data-notice-form>
            {reading && (
              <div className="rounded-lg bg-cyan-50 p-3 text-xs text-cyan-900 dark:bg-cyan-900/20 dark:text-cyan-100" data-reading>
                <p>{tr("Read from {file}. Check every field against the notice before saving.", { file: reading.fileName })}</p>
                {reading.taxpayerName && <p>{tr("Addressed to {name}.", { name: reading.taxpayerName })}</p>}
                {reading.replyWithinDays != null && <p>{tr("The reply day is counted as {days} days from the notice's date.", { days: reading.replyWithinDays })}</p>}
                {reading.unreadable.length > 0 && <p>{tr("Couldn't be read: {fields}.", { fields: reading.unreadable.join(", ") })}</p>}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={LABEL}>{tr("Who sent it")} *
                <input className={`${INPUT} mt-1 w-full`} maxLength={150} value={form.authority} onChange={(e) => set("authority", e.target.value)} data-field="authority" />
              </label>
              <label className={LABEL}>{tr("Country")}
                <input className={`${INPUT} mt-1 w-full`} maxLength={2} value={form.country} placeholder="AE" onChange={(e) => set("country", e.target.value.toUpperCase())} />
              </label>
              <label className={LABEL}>{tr("Notice number")}
                <input className={`${INPUT} mt-1 w-full`} maxLength={100} value={form.noticeNumber} onChange={(e) => set("noticeNumber", e.target.value)} data-field="noticeNumber" />
              </label>
              <label className={LABEL}>{tr("Notice date")}
                <input type="date" className={`${INPUT} mt-1 w-full`} value={form.noticeDate} onChange={(e) => set("noticeDate", e.target.value)} />
              </label>
              <label className={LABEL}>{tr("Tax number on it")}
                <input className={`${INPUT} mt-1 w-full`} maxLength={30} value={form.taxNumber} onChange={(e) => set("taxNumber", e.target.value)} />
              </label>
              <label className={LABEL}>{tr("Reply by")}
                <input type="date" className={`${INPUT} mt-1 w-full`} value={form.replyBy} onChange={(e) => set("replyBy", e.target.value)} data-field="replyBy" />
              </label>
              <label className={LABEL}>{tr("Tax")}
                <select className={`${INPUT} mt-1 w-full`} value={form.tax} onChange={(e) => set("tax", e.target.value)} data-field="tax">
                  {Object.entries(TAXES).map(([code, label]) => <option key={code} value={code}>{tr(label)}</option>)}
                </select>
              </label>
              <label className={LABEL}>{tr("Kind")}
                <select className={`${INPUT} mt-1 w-full`} value={form.kind} onChange={(e) => set("kind", e.target.value)}>
                  {Object.entries(KINDS).map(([code, label]) => <option key={code} value={code}>{tr(label)}</option>)}
                </select>
              </label>
              <label className={LABEL}>{tr("Period from")}
                <input type="date" className={`${INPUT} mt-1 w-full`} value={form.periodFrom} onChange={(e) => set("periodFrom", e.target.value)} />
              </label>
              <label className={LABEL}>{tr("Period to")}
                <input type="date" className={`${INPUT} mt-1 w-full`} value={form.periodTo} onChange={(e) => set("periodTo", e.target.value)} />
              </label>
            </div>
            <div className="grid gap-3 sm:grid-cols-5">
              <label className={LABEL}>{tr("Currency")}
                <input className={`${INPUT} mt-1 w-full`} maxLength={3} value={form.currency} onChange={(e) => set("currency", e.target.value.toUpperCase())} />
              </label>
              {(["taxDemanded", "penalty", "interest", "totalDemanded"] as const).map((key) => (
                <label key={key} className={LABEL}>
                  {tr({ taxDemanded: "Tax demanded", penalty: "Penalty", interest: "Interest", totalDemanded: "Total demanded" }[key])}
                  <input type="number" min={0} step="0.01" className={`${INPUT} mt-1 w-full`} value={form[key]} onChange={(e) => set(key, e.target.value)} />
                </label>
              ))}
            </div>
            <label className={LABEL}>{tr("What it is about")} *
              <textarea className={`${INPUT} mt-1 h-20 w-full`} maxLength={2000} value={form.summary} onChange={(e) => set("summary", e.target.value)} data-field="summary" />
            </label>
            <label className={LABEL}>{tr("How to reply")}
              <input className={`${INPUT} mt-1 w-full`} maxLength={300} value={form.howToReply} onChange={(e) => set("howToReply", e.target.value)} />
            </label>

            <div>
              <h4 className={CARD_TITLE}>{tr("What it asks for")}</h4>
              <div className="mt-2 space-y-2">
                {form.asked.map((a, i) => (
                  <div key={i} className="grid gap-2 sm:grid-cols-[1fr,9rem,11rem,auto]" data-asked-row={i}>
                    <input className={INPUT} maxLength={300} value={a.what} placeholder={tr("What")} aria-label={tr("What")} onChange={(e) => setAsked(i, { what: e.target.value })} />
                    <select className={INPUT} value={a.type} aria-label={tr("Type")} onChange={(e) => setAsked(i, { type: e.target.value })}>
                      {Object.entries(ASK_TYPES).map(([code, label]) => <option key={code} value={code}>{tr(label)}</option>)}
                    </select>
                    <select className={INPUT} value={a.source} aria-label={tr("Where it is in MyTrade")} onChange={(e) => setAsked(i, { source: e.target.value })}>
                      {Object.entries(SOURCES).map(([code, label]) => <option key={code} value={code}>{tr(label)}</option>)}
                    </select>
                    <button type="button" className="rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800" aria-label={tr("Remove")}
                      onClick={() => set("asked", form.asked.filter((_, j) => j !== i))}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button type="button" className="inline-flex items-center gap-1 text-xs font-medium text-cyan-700 hover:underline"
                  onClick={() => set("asked", [...form.asked, { what: "", type: "DOCUMENT", source: "NONE" }])}>
                  <Plus className="h-3.5 w-3.5" /> {tr("Add a thing it asks for")}
                </button>
              </div>
            </div>

            {checked && (
              <div className="rounded-lg border border-slate-200 p-3 dark:border-gray-700" data-checks>
                <div className="flex items-center justify-between gap-2">
                  <h4 className={CARD_TITLE}>{tr("Checks")}</h4>
                  {stale && <span className="text-xs text-amber-700" data-stale>{tr("Changed since the last check.")}</span>}
                </div>
                <ul className="mt-2 space-y-1 text-xs">
                  {checked.checks.map((c, i) => {
                    const Icon = LEVEL[c.level].icon;
                    return (
                      <li key={`${c.code}-${i}`} className={`flex gap-1.5 ${LEVEL[c.level].tone}`} data-check={c.code} data-level={c.level}>
                        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" /> <span>{checkText(c)}</span>
                      </li>
                    );
                  })}
                </ul>
                {checked.asked.length > 0 && askedList(checked.asked)}
                {checked.filings.length > 0 && (
                  <div className="mt-3">
                    <div className="text-xs font-semibold text-slate-600 dark:text-gray-300">{tr("The company's filings for this period")}</div>
                    <ul className="mt-1 space-y-1 text-xs text-slate-700 dark:text-gray-200">
                      {checked.filings.map((f) => (
                        <li key={f.link} className="flex flex-wrap items-baseline gap-x-2" data-filing-line={f.status}>
                          <span>{t(f.name)} · {f.periodLabel}</span>
                          <span className={f.status === "LATE" ? "text-rose-600" : f.status === "FILED" ? "text-emerald-700" : "text-amber-700"}>
                            {tr(FILING_STATUS[f.status] ?? f.status)}
                          </span>
                          <span className="text-slate-500">{f.status === "FILED" ? `${formatDate(f.filedOn)}${f.reference ? ` · ${f.reference}` : ""}` : tr("Due {date}", { date: formatDate(f.dueOn) })}</span>
                          <a href={f.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-cyan-700 hover:underline">
                            {tr("Open the filing")} <ExternalLink className="h-3 w-3" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              {notice && <button type="button" className={SECONDARY_BUTTON} onClick={() => { setMode("view"); setForm(fromNotice(notice)); setChecked(null); }}>{tr("Cancel")}</button>}
              <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => void check()} data-check-again>
                <RefreshCw className="h-4 w-4" /> {tr("Check again")}
              </button>
              <button type="button" className={PRIMARY_BUTTON} data-save
                disabled={busy || !form.authority.trim() || !form.summary.trim() || (!stale && blocked)} onClick={() => void save()}>
                <CheckCircle2 className="h-4 w-4" /> {notice ? tr("Save changes") : tr("Save the notice")}
              </button>
            </div>
          </div>
        )}

        {mode === "view" && notice && (
          <div className="mt-4 space-y-4" data-notice-view>
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700 dark:bg-gray-800/60 dark:text-gray-200">
              <p>{notice.summary}</p>
              <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-slate-500">{tr("Kind")}</dt><dd>{tr(KINDS[notice.kind] ?? notice.kind)}</dd>
                {notice.noticeDate && (<><dt className="text-slate-500">{tr("Notice date")}</dt><dd>{formatDate(notice.noticeDate)}</dd></>)}
                {notice.periodLabel && (<><dt className="text-slate-500">{tr("Period")}</dt><dd>{notice.periodLabel}</dd></>)}
                <dt className="text-slate-500">{tr("Reply by")}</dt>
                <dd>
                  {notice.replyBy ? formatDate(notice.replyBy) : "—"}
                  {notice.urgency && <span className={`ms-2 ${URGENCY[notice.urgency].tone}`}>{tr(URGENCY[notice.urgency].label)}</span>}
                </dd>
                {notice.taxNumber && (<><dt className="text-slate-500">{tr("Tax number on it")}</dt><dd>{notice.taxNumber}</dd></>)}
                {notice.amountDemanded != null && (<><dt className="text-slate-500">{tr("Demanded")}</dt><dd>{money(notice.amountDemanded, notice.currency)}</dd></>)}
                {notice.howToReply && (<><dt className="text-slate-500">{tr("How to reply")}</dt><dd>{notice.howToReply}</dd></>)}
              </dl>
              <p className="mt-2 text-[11px] text-slate-500">
                {tr("Kept by {name} · {when}", { name: notice.recordedBy ?? "", when: formatDateTime(notice.recordedAt) })}
                {notice.fileName ? ` · ${tr("From {file}", { file: notice.fileName })}` : ""}
              </p>
            </div>

            {notice.asked.length > 0 && (
              <div>
                <h4 className={CARD_TITLE}>{tr("What it asks for")}</h4>
                {askedList(notice.asked)}
              </div>
            )}

            {notice.repliedOn && (
              <div className="rounded-lg border border-emerald-200 p-3 text-xs dark:border-emerald-900/40" data-replied>
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  <MailCheck className="h-4 w-4" /> {tr("Replied on {date}", { date: formatDate(notice.repliedOn) })}
                </div>
                <dl className="mt-1 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-slate-700 dark:text-gray-200">
                  {notice.replyReference && (<><dt className="text-slate-500">{tr("Reply reference")}</dt><dd>{notice.replyReference}</dd></>)}
                  {notice.replyNote && (<><dt className="text-slate-500">{tr("Note")}</dt><dd>{notice.replyNote}</dd></>)}
                  {notice.repliedBy && (<><dt className="text-slate-500">{tr("By")}</dt><dd>{notice.repliedBy}</dd></>)}
                </dl>
              </div>
            )}

            {notice.status === "CLOSED" && (
              <div className="rounded-lg border border-slate-200 p-3 text-xs dark:border-gray-700" data-closed>
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-gray-200">
                  <Archive className="h-4 w-4" /> {tr("Closed on {date}", { date: formatDate(notice.closedOn) })}
                </div>
                <p className="mt-1 text-slate-700 dark:text-gray-200">{notice.outcome}</p>
                {notice.amountPaid != null && <p className="text-slate-500">{tr("Paid")}: {money(notice.amountPaid, notice.currency)}</p>}
                {notice.closedBy && <p className="text-slate-500">{tr("By")}: {notice.closedBy}</p>}
              </div>
            )}

            {!canRecord ? (
              <p className="text-xs text-slate-500">{tr("Only finance approvers keep and change notices.")}</p>
            ) : notice.status !== "CLOSED" && (
              <>
                <div className="flex justify-end">
                  <button type="button" className={SECONDARY_BUTTON} onClick={() => setMode("form")} data-change>
                    <Pencil className="h-4 w-4" /> {tr("Change")}
                  </button>
                </div>
                {notice.status === "OPEN" && (
                  <div className="space-y-2" data-mark-replied>
                    <h4 className={CARD_TITLE}>{tr("Mark it replied")}</h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={LABEL}>{tr("Replied on")} *
                        <input type="date" className={`${INPUT} mt-1 w-full`} value={repliedOn} max={todayInput()} onChange={(e) => setRepliedOn(e.target.value)} />
                      </label>
                      <label className={LABEL}>{tr("Reply reference")}
                        <input className={`${INPUT} mt-1 w-full`} maxLength={100} value={replyReference} onChange={(e) => setReplyReference(e.target.value)} />
                      </label>
                    </div>
                    <label className={LABEL}>{tr("Note")}
                      <input className={`${INPUT} mt-1 w-full`} maxLength={500} value={replyNote} onChange={(e) => setReplyNote(e.target.value)} />
                    </label>
                    <div className="flex justify-end">
                      <button type="button" className={PRIMARY_BUTTON} disabled={busy || !repliedOn} data-replied-button
                        onClick={() => void act("replied", { repliedOn, reference: orNull(replyReference), note: orNull(replyNote) })}>
                        <MailCheck className="h-4 w-4" /> {tr("Mark replied")}
                      </button>
                    </div>
                  </div>
                )}
                <div className="space-y-2" data-close>
                  <h4 className={CARD_TITLE}>{tr("Close it")}</h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className={LABEL}>{tr("Settled on")} *
                      <input type="date" className={`${INPUT} mt-1 w-full`} value={closedOn} max={todayInput()} onChange={(e) => setClosedOn(e.target.value)} />
                    </label>
                    <label className={LABEL}>{tr("Amount paid")}
                      <input type="number" min={0} step="0.01" className={`${INPUT} mt-1 w-full`} value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} />
                    </label>
                  </div>
                  <label className={LABEL}>{tr("What came of it")} *
                    <input className={`${INPUT} mt-1 w-full`} maxLength={500} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
                  </label>
                  <div className="flex justify-end">
                    <button type="button" className={SECONDARY_BUTTON} disabled={busy || !closedOn || !outcome.trim()} data-close-button
                      onClick={() => void act("closed", { closedOn, outcome: outcome.trim(), amountPaid: number(amountPaid) })}>
                      <Archive className="h-4 w-4" /> {tr("Close the notice")}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
