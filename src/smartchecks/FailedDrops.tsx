import { useContext, useState } from "react";
import axios from "axios";
import { hasPermission, pageDenied } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { formatTime } from "../company/format";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { language, t } from "../i18n/i18n";
import { FoldBox, Name, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";

/**
 * Delivery Runs: why deliveries failed in the last 180 days, the addresses where it keeps happening, and a delivery window
 * for those where nobody was there (smart check delivery.failed-drops). A window is saved only when a person clicks.
 */

interface Suggestion { from: string; to: string; taken: number; tried: number; allTaken: number; allTried: number }
interface Place {
  addressId: number | null; customerId: number | null; customer: string | null; address: string | null; failed: number; ended: number; main: string; mainCount: number;
  timed: number; windowFrom: string | null; windowTo: string | null; suggest: Suggestion | null; closedOn: string | null;
}
interface View { on: boolean; ended: number; failed: number; groups: { group: string; count: number; examples: string[] }[]; places: Place[]; morePlaces: number }

const GROUPS: Record<string, string> = {
  CLOSED: "Closed, or nobody there to receive it", NO_ANSWER: "The customer didn't answer the phone", ADDRESS: "Wrong address or not found", GOODS: "Damaged, wrong or missing goods",
  PAYMENT: "Payment not ready", REFUSED: "Refused by the customer", ROAD: "Traffic, the vehicle or no access", OTHER: "Other reasons", NO_REASON: "No reason given",
};
// What usually helps
const HELP: Record<string, string> = {
  CLOSED: "Agree a delivery window, and send the order's time before the van leaves.", NO_ANSWER: "Ask for a second phone number.", ADDRESS: "Correct the address and pin it on the map.",
  GOODS: "Check the goods against the order when loading.", PAYMENT: "Tell the customer the amount the day before.", REFUSED: "Confirm the order before it is loaded.",
  ROAD: "Look at the route, the vehicle's service and gate passes.", NO_REASON: "Ask for a reason whenever goods come back.",
};

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Failed delivery patterns": "أنماط تعذّر التوصيل",
  "No failed deliveries in the last 180 days.": "لا توصيلات متعذرة في آخر 180 يومًا.",
  "{failed} of {ended} deliveries failed in the last 180 days ({percent}%)": "تعذّر {failed} من {ended} من التوصيلات في آخر 180 يومًا ({percent}%)",
  "Why": "الأسباب",
  "Where it keeps happening": "أين يتكرر ذلك",
  "Closed, or nobody there to receive it": "مغلق، أو لا أحد للاستلام",
  "The customer didn't answer the phone": "العميل لم يرد على الهاتف",
  "Wrong address or not found": "العنوان خطأ أو لم يُعثر عليه",
  "Damaged, wrong or missing goods": "بضاعة تالفة أو خاطئة أو ناقصة",
  "Payment not ready": "الدفعة غير جاهزة",
  "Refused by the customer": "رفضها العميل",
  "Traffic, the vehicle or no access": "الزحام أو المركبة أو تعذّر الدخول",
  "Other reasons": "أسباب أخرى",
  "No reason given": "دون ذكر سبب",
  "Agree a delivery window, and send the order's time before the van leaves.": "اتفق على نافذة توصيل، وأرسل موعد الطلب قبل خروج الشاحنة.",
  "Ask for a second phone number.": "اطلب رقم هاتف ثانيًا.",
  "Correct the address and pin it on the map.": "صحّح العنوان وحدده على الخريطة.",
  "Check the goods against the order when loading.": "طابق البضاعة مع الطلب عند التحميل.",
  "Tell the customer the amount the day before.": "أخبر العميل بالمبلغ في اليوم السابق.",
  "Confirm the order before it is loaded.": "أكّد الطلب قبل تحميله.",
  "Look at the route, the vehicle's service and gate passes.": "راجع المسار وصيانة المركبة وتصاريح الدخول.",
  "Ask for a reason whenever goods come back.": "اطلب ذكر السبب كلما عادت البضاعة.",
  "{failed} of {ended} failed, mostly: {why}": "تعذّر {failed} من {ended}، وأغلبها: {why}",
  "Try {window}: {taken} of {tried} drops in it were taken, against {allTaken} of {allTried} at any time.": "جرّب {window}: استُلم فيها {taken} من {tried}، مقابل {allTaken} من {allTried} في أي وقت.",
  "Usual window now: {window}.": "النافذة المعتادة الآن: {window}.",
  "Nobody was there on {day}, every time.": "لم يكن أحد هناك يوم {day} في كل مرة.",
  "Use this window": "استخدم هذه النافذة",
  "Saved as this address's usual window.": "حُفظت كنافذة معتادة لهذا العنوان.",
  "The window couldn't be saved": "تعذّر حفظ النافذة",
  "No address on the order, so a window can't be kept.": "لا عنوان على الطلب، لذلك لا يمكن حفظ نافذة.",
  "And {n} more places.": "وأماكن أخرى: {n}.",
  "Reasons are grouped by the words typed. A window needs 2 drops where nobody was there and 3 that were taken, with times given by the driver's phone at the address. Agree it with the customer first. It is used when the next runs are planned.": "تُجمع الأسباب بحسب الكلمات المكتوبة. وتحتاج النافذة إلى محاولتين لم يكن فيهما أحد و3 استُلمت، بأوقات من هاتف السائق عند العنوان. اتفق عليها مع العميل أولًا. وتُستخدم عند تخطيط الجولات التالية.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
// 4 January 2026 was a Sunday
const dayName = (day: string) => new Intl.DateTimeFormat(language() === "ar" ? "ar" : "en", { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 4 + DAYS.indexOf(day))));
const span = (from: string | null, to: string | null) => `\u2068${from ? formatTime(from.slice(0, 5)) : "…"} – ${to ? formatTime(to.slice(0, 5)) : "…"}\u2069`;
const LINK = "text-xs font-medium text-cyan-700 underline disabled:opacity-50 dark:text-cyan-400";

export default function FailedDrops() {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>("/v1/api/delivery/runs/failed-drops");
  const [saved, setSaved] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  if (!view?.on) return null;
  const mayChange = hasPermission(access, "DELIVERY:UPDATE") && !pageDenied(access, "/delivery-runs", "UPDATE");

  const use = async (p: Place) => {
    if (!p.addressId || !p.suggest) return;
    setBusy(true);
    try {
      await axios.put(`/v1/api/delivery/runs/addresses/${p.addressId}/window`, { from: p.suggest.from, to: p.suggest.to });
      setSaved((before) => [...before, p.addressId as number]);
    } catch (e) {
      ToasterService.error(apiError(e, tr("The window couldn't be saved")));
    } finally {
      setBusy(false);
    }
  };

  const summary = view.failed === 0 ? tr("No failed deliveries in the last 180 days.")
    : tr("{failed} of {ended} deliveries failed in the last 180 days ({percent}%)", { failed: view.failed, ended: view.ended, percent: Math.round((view.failed / view.ended) * 100) });
  return (
    <div className="mt-4">
      <FoldBox name="failed-drops" title={tr("Failed delivery patterns")} summary={summary}>
        {view.groups.length > 0 && (
          <>
            <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("Why")}</h3>
            <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
              {view.groups.map((g) => (
                <li key={g.group} data-group={g.group} className="py-1.5 text-xs text-slate-600 dark:text-gray-300">
                  <Name>{g.count} × {tr(GROUPS[g.group] ?? g.group)}</Name>
                  {HELP[g.group] && <> · {tr(HELP[g.group])}</>}
                  {g.examples.length > 0 && <span className={`block ${NOTE}`}>{g.examples.map((e, i) => <span key={e}>{i > 0 && " · "}<bdi>“{e}”</bdi></span>)}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        {view.places.length > 0 && (
          <>
            <h3 className="mt-3 text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("Where it keeps happening")}</h3>
            <ul className="mt-1 max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
              {view.places.map((p) => (
                <li key={`${p.addressId ?? "c"}-${p.customerId ?? ""}`} data-place={p.addressId ?? ""} className="space-y-0.5 py-1.5 text-xs text-slate-600 dark:text-gray-300">
                  <p><Name>{p.customer || "—"}</Name>{p.address && <> · <bdi>{p.address}</bdi></>}</p>
                  <p>{tr("{failed} of {ended} failed, mostly: {why}", { failed: p.failed, ended: p.ended, why: tr(GROUPS[p.main] ?? p.main) })}</p>
                  {p.closedOn && <p className="font-medium">{tr("Nobody was there on {day}, every time.", { day: dayName(p.closedOn) })}</p>}
                  {p.suggest && (
                    <p className="font-medium text-slate-800 dark:text-white">
                      {tr("Try {window}: {taken} of {tried} drops in it were taken, against {allTaken} of {allTried} at any time.",
                        { window: span(p.suggest.from, p.suggest.to), taken: p.suggest.taken, tried: p.suggest.tried, allTaken: p.suggest.allTaken, allTried: p.suggest.allTried })}
                      {(p.windowFrom || p.windowTo) && <> {tr("Usual window now: {window}.", { window: span(p.windowFrom, p.windowTo) })}</>}{" "}
                      {p.addressId === null ? <span className={NOTE}>{tr("No address on the order, so a window can't be kept.")}</span>
                        : saved.includes(p.addressId) ? <span role="status" className="text-emerald-700 dark:text-emerald-300">{tr("Saved as this address's usual window.")}</span>
                          : mayChange && <button type="button" data-use-window disabled={busy} onClick={() => use(p)} className={LINK}>{tr("Use this window")}</button>}
                    </p>
                  )}
                </li>
              ))}
            </ul>
            {view.morePlaces > 0 && <p className={NOTE}>{tr("And {n} more places.", { n: view.morePlaces })}</p>}
          </>
        )}
        {view.failed > 0 && (
          <p className={`mt-2 ${NOTE}`}>
            {tr("Reasons are grouped by the words typed. A window needs 2 drops where nobody was there and 3 that were taken, with times given by the driver's phone at the address. Agree it with the customer first. It is used when the next runs are planned.")}
          </p>
        )}
      </FoldBox>
    </div>
  );
}
