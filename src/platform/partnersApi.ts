// Partners (backlog 7.3.1): the platform's list and requests (Super Admin), and a company's own partner, customers and requests.
import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { APP_MODULES, getSelectedTenant, hasPermission } from "../access/access";
import { supportAccessId } from "../support/supportTab";
import { language, t } from "../i18n/i18n";
import type { Subscription } from "./plansApi";

const PLATFORM = "/v1/api/user/platform";
const MINE = "/v1/api/user/company/partner";

export interface PartnerLink {
  id: number;
  tenantId: string;
  name: string;
  since: string;
  endedOn: string | null;
}
export interface Partner {
  id: number;
  tenantId: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  terms: string | null;
  status: "ACTIVE" | "PAUSED";
  since: string;
  customers: PartnerLink[];
  waiting: number;
  // Percent of the agreed plan price; both null: no commission
  commissionFirstYear: number | null;
  commissionRenewal: number | null;
}
export interface PartnerForm {
  tenantId: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  terms: string;
  status: string;
  since: string | null;
  commissionFirstYear: number | null;
  commissionRenewal: number | null;
}
export type RequestStatus = "PENDING" | "APPROVED" | "REFUSED" | "WITHDRAWN";
/** The administrator's details are there only while it waits. Times are UTC. */
export interface PartnerRequest {
  id: number;
  partnerName: string;
  companyName: string;
  adminFirstName: string | null;
  adminLastName: string | null;
  adminEmail: string | null;
  phone: string | null;
  planId: number | null;
  planName: string | null;
  trialDays: number | null;
  note: string | null;
  status: RequestStatus;
  askedBy: string | null;
  askedAt: string;
  decidedAt: string | null;
  answer: string | null;
}
export interface RequestForm {
  companyName: string;
  adminFirstName: string;
  adminLastName: string;
  adminEmail: string;
  phone: string;
  planId: number;
  trialDays: number | null;
  note: string;
}
export interface Mine {
  partner: { name: string; contactName: string | null; contactEmail: string | null; contactPhone: string | null; since: string } | null;
  own: { status: "ACTIVE" | "PAUSED"; since: string; terms: string | null; commissionFirstYear: number | null; commissionRenewal: number | null } | null;
}
export type AccessStatus = "PENDING" | "ACTIVE" | "REFUSED" | "WITHDRAWN" | "ENDED" | "EXPIRED";
/** One of the partner's people let into a customer (step 2). Times are UTC. mine: the signed-in person may open it now. */
export interface SupportAccess {
  id: number;
  partnerName: string;
  customerName: string;
  personName: string;
  modules: string[];
  mayChange: boolean;
  hours: number;
  reason: string;
  status: AccessStatus;
  askedAt: string;
  decidedAt: string | null;
  answer: string | null;
  endsAt: string | null;
  endedAt: string | null;
  lastSeenAt: string | null;
  mine: boolean;
}
export interface CommissionLine {
  periodId: number;
  customerName: string;
  planName: string | null;
  billingCycle: string;
  periodStart: string;
  periodEnd: string;
  kind: "FIRST_YEAR" | "RENEWAL";
  price: number | null;
  currency: string | null;
  rate: number | null;
  amount: number | null;
  flag: "REPLACED" | "OVERLAPS" | "NO_PRICE" | null;
  include: boolean;
}
/** id null: a draft, worked out each time. ready: its month is over and a commission is agreed. */
export interface CommissionStatement {
  id: number | null;
  partnerName: string;
  month: string;
  status: "DRAFT" | "APPROVED" | "PAID";
  lines: CommissionLine[];
  totals: { currency: string; amount: number }[];
  ready: boolean;
  paidOn: string | null;
  paidReference: string | null;
}
/** What a partner can be let into: everything but people's accounts and rights. */
export const ACCESS_MODULES: string[] = APP_MODULES.filter((m) => m !== "USERS");
export interface MyCustomer {
  id: number;
  name: string;
  since: string;
  status: string;
  planName: string | null;
  billingCycle: string | null;
  subscriptionState: Subscription["state"] | null;
  periodEnd: string | null;
  renewalDate: string | null;
  users: number;
  maxUsers: number | null;
}
export interface PlanChoice {
  id: number;
  name: string;
  description: string | null;
  maxUsers: number | null;
}

const list = <T,>(url: string) => axios.get<T[]>(url).then((r) => (Array.isArray(r.data) ? r.data : []));

export const partnersApi = {
  all: () => list<Partner>(`${PLATFORM}/partners`),
  save: (id: number | null, form: PartnerForm) => (id ? axios.put(`${PLATFORM}/partners/${id}`, form) : axios.post(`${PLATFORM}/partners`, form)),
  addCustomer: (id: number, tenantId: string, since: string | null) => axios.post(`${PLATFORM}/partners/${id}/customers`, { tenantId, since }),
  endCustomer: (id: number, linkId: number, endedOn: string | null) => axios.put(`${PLATFORM}/partners/${id}/customers/${linkId}/end`, { endedOn }),
  requests: () => list<PartnerRequest>(`${PLATFORM}/partner-requests`),
  approve: (id: number, body: { companyName: string; planId: number; trialDays: number | null; billingCycle: string | null; answer: string }) =>
    axios.post<{ inviteSent: boolean }>(`${PLATFORM}/partner-requests/${id}/approve`, body).then((r) => r.data),
  refuse: (id: number, answer: string) => axios.post(`${PLATFORM}/partner-requests/${id}/refuse`, { answer }),
  mine: () => axios.get<Mine>(MINE).then((r) => r.data),
  customers: () => list<MyCustomer>(`${MINE}/customers`),
  plans: () => list<PlanChoice>(`${MINE}/plans`),
  myRequests: () => list<PartnerRequest>(`${MINE}/requests`),
  ask: (form: RequestForm) => axios.post(`${MINE}/requests`, form),
  withdraw: (id: number) => axios.post(`${MINE}/requests/${id}/withdraw`),
  // Support access: the partner's side, the customer's, the person's
  people: () => list<{ userId: string; name: string }>(`${MINE}/people`),
  supportAsked: () => list<SupportAccess>(`${MINE}/access`),
  askSupport: (body: { linkId: number; userId: string; modules: string[]; mayChange: boolean; hours: number; reason: string }) => axios.post(`${MINE}/access`, body),
  finishSupport: (id: number) => axios.post(`${MINE}/access/${id}/finish`),
  supportHere: () => list<SupportAccess>(`${MINE}-access`),
  allowSupport: (id: number, body: { modules: string[]; mayChange: boolean; hours: number }) => axios.post(`${MINE}-access/${id}/allow`, body),
  refuseSupport: (id: number, answer: string) => axios.post(`${MINE}-access/${id}/refuse`, { answer }),
  endSupport: (id: number) => axios.post(`${MINE}-access/${id}/end`),
  supportForMe: () => list<SupportAccess>("/v1/api/user/support-access/mine"),
  // Commission: the platform's side, then the partner's own statements
  statement: (id: number, month: string) => axios.get<CommissionStatement>(`${PLATFORM}/partners/${id}/statements/${month}`).then((r) => r.data),
  approveStatement: (id: number, month: string, lines: { periodId: number; include: boolean }[]) => axios.post(`${PLATFORM}/partners/${id}/statements/${month}/approve`, { lines }),
  statementPaid: (id: number, paidOn: string, reference: string) => axios.post(`${PLATFORM}/partner-statements/${id}/paid`, { paidOn, reference }),
  reopenStatement: (id: number) => axios.delete(`${PLATFORM}/partner-statements/${id}`),
  myStatements: () => list<CommissionStatement>(`${MINE}/statements`),
};

/**
 * Whether the signed-in company is a MyTrade partner (My customers and Support access are then in the menu). Only its
 * administrators may ask that; for anyone else, whether a customer let them in. Asked once a company and person.
 */
const asked = new Map<string, Promise<boolean>>();
export const useIsPartner = (): boolean => {
  const { access, user } = useContext(AuthContext);
  const tenant = access.superAdmin ? getSelectedTenant() : access.tenantId;
  const company = `${tenant}|${user?.username ?? ""}`;
  const admin = hasPermission(access, "USERS:ADMIN");
  const may = !!tenant && !!user && supportAccessId() === null;
  const [partner, setPartner] = useState(false);
  useEffect(() => {
    let gone = false;
    if (!may) {
      setPartner(false);
      return;
    }
    let answer = asked.get(company);
    if (!answer) {
      answer = admin ? partnersApi.mine().then((m) => !!m?.own) : partnersApi.supportForMe().then((rows) => rows.length > 0);
      asked.set(company, answer);
      answer.catch(() => asked.delete(company));
    }
    answer.then((yes) => !gone && setPartner(yes)).catch(() => !gone && setPartner(false));
    return () => { gone = true; };
  }, [company, may, admin]);
  return partner;
};

export const REQUEST_STATUS: Record<RequestStatus, { label: string; tone: string }> = {
  PENDING: { label: "Waiting for an answer", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  APPROVED: { label: "Approved", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
  REFUSED: { label: "Refused", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  WITHDRAWN: { label: "Withdrawn", tone: "bg-slate-100 text-slate-600 dark:bg-gray-800 dark:text-gray-300" },
};
export const ACCESS_STATUS: Record<AccessStatus, { label: string; tone: string }> = {
  ...REQUEST_STATUS,
  ACTIVE: { label: "Let in", tone: REQUEST_STATUS.APPROVED.tone },
  ENDED: { label: "Ended", tone: REQUEST_STATUS.WITHDRAWN.tone },
  EXPIRED: { label: "Time over", tone: REQUEST_STATUS.WITHDRAWN.tone },
};
export const STATEMENT_STATUS: Record<CommissionStatement["status"], { label: string; tone: string }> = {
  DRAFT: { label: "Not approved yet", tone: REQUEST_STATUS.PENDING.tone },
  APPROVED: { label: "Approved, not paid", tone: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300" },
  PAID: { label: "Paid", tone: REQUEST_STATUS.APPROVED.tone },
};
export const BADGE = "inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold";

// These pages' Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Partners": "الشركاء",
  "A partner sells and supports MyTrade. It sees its customers' plan, status, renewal and number of users, and their data only while a customer lets one of its people in; it can ask for new customers, which are created only when you approve.":
    "يبيع الشريك MyTrade ويدعمه. يرى خطة عملائه وحالتهم وتجديدهم وعدد مستخدميهم، ولا يرى بياناتهم إلا ما دام العميل يسمح لأحد موظفيه بالدخول. ويمكنه طلب عملاء جدد لا يُنشؤون إلا بموافقتك.",
  "Requests for new customers": "طلبات العملاء الجدد",
  "No requests are waiting": "لا توجد طلبات بانتظار الرد",
  "Show answered requests": "إظهار الطلبات المجاب عنها",
  "Partner": "الشريك",
  "New company": "الشركة الجديدة",
  "Administrator": "المسؤول",
  "Plan": "الخطة",
  "Trial": "فترة تجريبية",
  "Asked": "تاريخ الطلب",
  "{days} days": "{days} يومًا",
  "No trial": "بلا فترة تجريبية",
  "Review": "مراجعة",
  "Approve and create": "الموافقة والإنشاء",
  "Refuse": "رفض",
  "Company name": "اسم الشركة",
  "Trial days": "أيام الفترة التجريبية",
  "Empty: no trial": "فارغ: بلا فترة تجريبية",
  "Billing after that": "الفوترة بعد ذلك",
  "Not set yet": "لم تُحدَّد بعد",
  "Monthly": "شهرية",
  "Yearly": "سنوية",
  "Answer to the partner": "الرد على الشريك",
  "Needed when you refuse": "مطلوب عند الرفض",
  "Tell the partner why.": "أخبر الشريك بالسبب.",
  "Enter the company's name.": "أدخل اسم الشركة.",
  "Choose a plan.": "اختر خطة.",
  "A trial lasts 1 to 365 days.": "تستمر الفترة التجريبية من يوم إلى 365 يومًا.",
  "Company created and its administrator invited": "أُنشئت الشركة ودُعي مسؤولها",
  "Company created, but the invitation could not be sent": "أُنشئت الشركة، لكن تعذّر إرسال الدعوة",
  "Send it again from Tenants & Modules.": "أعد إرسالها من «المستأجرون والوحدات».",
  "Request refused": "رُفض الطلب",
  "The request could not be answered": "تعذّر الرد على الطلب",
  "The partners could not be loaded": "تعذّر تحميل الشركاء",
  "New partner": "شريك جديد",
  "Edit partner": "تعديل الشريك",
  "No partners yet": "لا يوجد شركاء بعد",
  "Choose a company": "اختر شركة",
  "Choose the company.": "اختر الشركة.",
  "Company": "الشركة",
  "Contact person": "جهة الاتصال",
  "Email": "البريد الإلكتروني",
  "Phone": "الهاتف",
  "Partner since": "شريك منذ",
  "Status": "الحالة",
  "Active": "نشط",
  "Paused": "موقوف مؤقتًا",
  "Inactive": "غير نشط",
  "Suspended": "معلّق",
  "Terms agreed": "الشروط المتفق عليها",
  "The partner can read these": "يستطيع الشريك قراءتها",
  "Partner saved": "حُفظ الشريك",
  "The partner could not be saved": "تعذّر حفظ الشريك",
  "Customers": "العملاء",
  "No customers yet": "لا يوجد عملاء بعد",
  "Add customer": "إضافة عميل",
  "Customer since": "عميل منذ",
  "Customer added": "أُضيف العميل",
  "The customer could not be added": "تعذّرت إضافة العميل",
  "End": "إنهاء",
  "End for {name}": "إنهاء {name}",
  "Last day": "آخر يوم",
  "The company stays with MyTrade; {partner} no longer sees it.": "تبقى الشركة مع MyTrade، ولن يراها {partner} بعد ذلك.",
  "Customer ended": "أُنهي ارتباط العميل",
  "The customer could not be ended": "تعذّر إنهاء ارتباط العميل",
  "until {date}": "حتى {date}",
  "Edit": "تعديل",
  "Save": "حفظ",
  "Close": "إغلاق",
  "Loading...": "جارٍ التحميل...",
  "My customers": "عملائي",
  "This company isn't a MyTrade partner. To sell and support MyTrade, ask us to become one.": "هذه الشركة ليست شريكًا لـ MyTrade. لبيع MyTrade ودعمه، اطلب منا أن تصبح شريكًا.",
  "Your partnership is paused, so your customers are not shown. Ask MyTrade.": "شراكتكم موقوفة مؤقتًا، لذلك لا يظهر عملاؤكم. تواصلوا مع MyTrade.",
  "Your customers could not be loaded": "تعذّر تحميل عملائك",
  "The companies you brought to MyTrade: their plan, renewal and users. You see their data only while they let you in.": "الشركات التي جلبتها إلى MyTrade: خطتها وتجديدها ومستخدموها. لا ترى بياناتها إلا ما دامت تسمح لك بالدخول.",
  "Ask for a new customer": "اطلب عميلًا جديدًا",
  "MyTrade checks the request. The company is created only when it is approved, and its administrator then gets an email to choose a password.":
    "تراجع MyTrade الطلب. لا تُنشأ الشركة إلا عند الموافقة، ثم يصل مسؤولها بريد لاختيار كلمة المرور.",
  "Administrator's first name": "الاسم الأول للمسؤول",
  "Administrator's last name": "اسم عائلة المسؤول",
  "Administrator's email": "بريد المسؤول",
  "Choose a plan": "اختر خطة",
  "Note to MyTrade": "ملاحظة إلى MyTrade",
  "Send request": "إرسال الطلب",
  "Request sent": "أُرسل الطلب",
  "The request could not be sent": "تعذّر إرسال الطلب",
  "Enter the administrator's first and last name.": "أدخل الاسم الأول واسم العائلة للمسؤول.",
  "Enter the administrator's email address.": "أدخل بريد المسؤول.",
  "Renewal": "التجديد",
  "Users": "المستخدمون",
  "Trial until {date}": "فترة تجريبية حتى {date}",
  "Renews {date}": "يتجدد في {date}",
  "Ended {date}": "انتهى في {date}",
  "Your requests": "طلباتك",
  "No requests yet": "لا توجد طلبات بعد",
  "Answer": "الرد",
  "Withdraw": "سحب",
  "Request withdrawn": "سُحب الطلب",
  "The request could not be withdrawn": "تعذّر سحب الطلب",
  "What we agreed": "ما اتفقنا عليه",
  "Waiting for an answer": "بانتظار الرد",
  "Approved": "تمت الموافقة",
  "Refused": "مرفوض",
  "Withdrawn": "مسحوب",
  "Your partner": "شريكك",
  "{name} has been your MyTrade partner since {date}.": "{name} شريكك في MyTrade منذ {date}.",
  "Your partner sees your plan, its renewal, whether the account is active and how many users you have. It sees your data only while you let one of its people in, below.":
    "يرى شريكك خطتك وتجديدها وهل الحساب نشط وعدد مستخدميك. ولا يرى بياناتك إلا ما دمت تسمح لأحد موظفيه بالدخول، أدناه.",
  // Support access
  "Support access": "الدخول للدعم",
  "Support access: {company}": "الدخول للدعم: {company}",
  "You can see and change": "يمكنك العرض والتعديل",
  "You can only see": "يمكنك العرض فقط",
  "Leave": "مغادرة",
  "1 day": "يوم واحد",
  "1 hour": "ساعة واحدة",
  "{hours} hours": "{hours} ساعات",
  "See and change": "عرض وتعديل",
  "Only see": "عرض فقط",
  "See, add and edit": "عرض وإضافة وتعديل",
  "Modules": "الوحدات",
  "What they may do": "ما يُسمح به",
  "For how long": "المدة",
  "Never: users and rights, company settings, approving, deleting or exporting.": "لا يشمل أبدًا: المستخدمين والصلاحيات وإعدادات الشركة والاعتماد والحذف والتصدير.",
  "Person": "الشخص",
  "What for": "السبب",
  "Rights": "الصلاحيات",
  "Time": "المدة",
  "Actions": "الإجراءات",
  "Last there {date}": "آخر دخول {date}",
  "Show all": "عرض الكل",
  "Let in": "مسموح بالدخول",
  "Ended": "انتهى",
  "Time over": "انتهت المدة",
  "That support access is over: the company ended it, or its time ran out. You are back in your own company.": "انتهى هذا الدخول للدعم: أنهته الشركة أو انتهت مدته. لقد عدت إلى شركتك.",
  "Companies that let you in": "الشركات التي سمحت لك بالدخول",
  "Each opens in a new tab with a yellow bar. Everything you do there is in that company's audit log under your name.": "تُفتح كل شركة في تبويب جديد بشريط أصفر. وكل ما تفعله هناك يُسجَّل باسمك في سجل تدقيق تلك الشركة.",
  "Nobody has let you in at the moment": "لم تسمح لك أي شركة بالدخول حاليًا",
  "The support access could not be loaded": "تعذّر تحميل الدخول للدعم",
  "Open": "فتح",
  "Choose the customer.": "اختر العميل.",
  "Choose who will help.": "اختر من سيساعد.",
  "Say what the help is about.": "اذكر موضوع المساعدة.",
  "Choose at least one module.": "اختر وحدة واحدة على الأقل.",
  "The customer was asked": "أُرسل الطلب إلى العميل",
  "The customer could not be asked": "تعذّر إرسال الطلب إلى العميل",
  "Ask a customer to let one of your people in for a while. Its administrator decides, and can end it at any moment.": "اطلب من عميل السماح لأحد موظفيك بالدخول لمدة. يقرر مسؤوله ذلك ويمكنه إنهاؤه في أي وقت.",
  "Ask to help": "طلب المساعدة",
  "Customer": "العميل",
  "Who will help": "من سيساعد",
  "Choose a person": "اختر شخصًا",
  "What for (the customer reads this)": "السبب (يقرؤه العميل)",
  "Ask the customer": "إرسال الطلب إلى العميل",
  "You haven't asked for support access yet": "لم تطلب الدخول للدعم بعد",
  "Support access ended": "أُنهي الدخول للدعم",
  "The support access could not be changed": "تعذّر تغيير الدخول للدعم",
  "People of your partner who asked to come in and help. Nobody gets in before you allow it. After End they are out within 5 minutes. What they do is in your audit log under their name and the partner's.":
    "موظفو شريكك الذين طلبوا الدخول للمساعدة. لا يدخل أحد قبل سماحك. وبعد «إنهاء» يخرجون خلال 5 دقائق. ويُسجَّل ما يفعلونه في سجل التدقيق باسمهم واسم الشريك.",
  "Nobody has asked": "لم يطلب أحد",
  "Answer the request": "الرد على الطلب",
  "Allow": "السماح",
  "{name} is let in": "سُمح بدخول {name}",
  "Reason, if you refuse": "السبب إن رفضت",
  "Let {name} in?": "هل تسمح بدخول {name}؟",
  // Commission
  "Commission, first year (%)": "العمولة، السنة الأولى (%)",
  "Commission, renewals (%)": "العمولة، التجديدات (%)",
  "Empty: no commission": "فارغ: بلا عمولة",
  "Enter both percents (0 for none), or neither.": "أدخل النسبتين (0 إن لم توجد)، أو اتركهما فارغتين.",
  "A percent is from 0 to 100.": "النسبة من 0 إلى 100.",
  "Commission {first}% first year, {later}% renewals": "العمولة {first}% للسنة الأولى و{later}% للتجديدات",
  "Commission": "العمولة",
  "Partner commission": "عمولة الشريك",
  "Commission of": "عمولة شهر",
  "Every paid period that started is listed, with earlier ones not settled yet. A period that started isn't proof that it was paid: untick what wasn't.": "تُعرض كل فترة مدفوعة بدأت، مع الفترات السابقة غير المسوّاة. بدء الفترة لا يثبت دفعها: ألغِ تحديد ما لم يُدفع.",
  "No commission is agreed with this partner. Enter the two percents with Edit.": "لا توجد عمولة متفق عليها مع هذا الشريك. أدخل النسبتين من «تعديل».",
  "The commission could not be loaded": "تعذّر تحميل العمولة",
  "The commission could not be changed": "تعذّر تغيير العمولة",
  "Commission approved": "اعتُمدت العمولة",
  "Approval taken back": "أُلغي الاعتماد",
  "Payment noted": "سُجّل الدفع",
  "Approve {total}": "اعتماد {total}",
  "A month can be approved once it is over.": "يمكن اعتماد الشهر بعد انتهائه.",
  "Take the approval back": "إلغاء الاعتماد",
  "Note the payment": "تسجيل الدفع",
  "Paid on": "تاريخ الدفع",
  "Paid on {date}": "دُفعت في {date}",
  "Reference": "المرجع",
  "Not approved yet": "لم تُعتمد بعد",
  "Approved, not paid": "معتمدة وغير مدفوعة",
  "Paid": "مدفوعة",
  "Renewal period": "تجديد",
  "First year": "السنة الأولى",
  "Another period was set in its place": "حُدّدت فترة أخرى بدلًا منها",
  "A settled period covers these days": "تغطي هذه الأيام فترة مسوّاة",
  "No price agreed": "لا سعر متفق عليه",
  "Billing": "الفوترة",
  "From": "من",
  "To": "إلى",
  "Kind": "النوع",
  "Currency": "العملة",
  "Plan price": "سعر الخطة",
  "Total": "الإجمالي",
  "Settle": "تسوية",
  "Period": "الفترة",
  "No paid periods started": "لم تبدأ أي فترة مدفوعة",
  "Your commission": "عمولتك",
  "First year {first}%, renewals {later}% of the agreed plan price. A month appears once MyTrade has approved it.": "السنة الأولى {first}% والتجديدات {later}% من سعر الخطة المتفق عليه. يظهر الشهر بعد أن تعتمده MyTrade.",
  "No statement yet": "لا يوجد كشف بعد",
  "Month": "الشهر",
};
export const px = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};