import { useContext } from "react";
import { hasPermission } from "../access/access";
import { formatDate, formatMoney, formatNumber } from "../company/format";
import { AuthContext } from "../context/AuthContext";
import { language, t } from "../i18n/i18n";
import { FoldBox, Name, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";

/**
 * Price lists → Trade schemes: customers whose pace ends short of their next period rebate target, and the running scheme
 * that gives them a reason to order more, with its cost (smart check sales.scheme-advice; SALES:APPROVE). Changes nothing.
 */

interface Choice {
  code: string; name: string; kind: string; summary: string; running: boolean; taken: boolean; until: string | null; orders: number; orderValue: number; cost: number; worth: boolean;
}
interface Row {
  schemeCode: string; schemeName: string; customerId: number; customerName: string | null; to: string; byValue: boolean; currency: string | null; reached: number; expected: number;
  target: number; targetPercent: number | null; extraSales: number | null; extraRebate: number | null; profitKnown: boolean; advice: "REMIND" | "SCHEME" | "NONE" | "NO_ORDERS";
  choices: Choice[];
}
interface View { on: boolean; unread: boolean; onTrack: number; far: number; early: number; rows: Row[]; more: number }

// This file's Arabic (the shared list is edited by other work at the same time)
const AR: Record<string, string> = {
  "Scheme advice": "نصائح العروض",
  "The rebates couldn't be read from finance just now.": "تعذّرت قراءة خصومات الفترة من المالية الآن.",
  "No running rebate has a customer to look at.": "لا عميل للنظر فيه ضمن خصومات الفترة الجارية.",
  "Customers likely to end just short of their rebate target: {n}": "عملاء يُرجَّح أن يقفوا دون هدف الخصم بقليل: {n}",
  "No customer is likely to end just short of a target.": "لا عميل يُرجَّح أن يقف دون الهدف بقليل.",
  "On track or at the top target: {n}": "على المسار أو بلغوا أعلى هدف: {n}",
  "Too far away for a scheme to help: {n}": "أبعد من أن يفيدهم عرض: {n}",
  "Too early in the period to tell: {n}": "من المبكر الحكم في هذه الفترة: {n}",
  "Customer #{id}": "العميل رقم {id}",
  "Reached {reached} of {target}. At this pace {expected} by {date}.": "بلغ {reached} من {target}. وبهذه الوتيرة {expected} بحلول {date}.",
  "Rebate at the target: {percent}%.": "الخصم عند الهدف: {percent}%.",
  "Reaching it would sell about {sales} more and cost {rebate} more in rebate.": "بلوغه يبيع نحو {sales} إضافية ويكلّف {rebate} إضافية من الخصم.",
  "Close enough: a reminder of the rebate may do, without a scheme.": "الفارق صغير: قد يكفي التذكير بالخصم دون عرض.",
  "No running scheme gives this customer a reason to order more that pays for itself.": "لا عرض جارٍ يعطي هذا العميل سببًا مجديًا لزيادة طلباته.",
  "No sales orders in the last year to judge schemes by.": "لا أوامر بيع في السنة الأخيرة للحكم على العروض.",
  "Suggested: {scheme}": "المقترح: {scheme}",
  "Or: {scheme}": "أو: {scheme}",
  "{scheme} would cost more than it brings": "{scheme} يكلّف أكثر مما يجلب",
  "Already open to this customer: tell them about it.": "متاح لهذا العميل بالفعل: أخبره به.",
  "Not open to this customer: add them to the scheme.": "غير متاح لهذا العميل: أضفه إلى العرض.",
  "Used it in the last year.": "استفاد منه في السنة الأخيرة.",
  "It takes about {orders} orders of {value}.": "يتطلب نحو {orders} من الطلبات بقيمة {value} لكل منها.",
  "The scheme would cost about {cost}.": "يكلّف العرض نحو {cost}.",
  "The scheme ends on {date}, before the rebate does.": "ينتهي العرض في {date}، قبل خصم الفترة.",
  "What some of the goods cost isn't known, so schemes are compared with the extra sales, not the profit. Check the margin first.": "تكلفة بعض البضائع غير معروفة، لذلك تُقارن العروض بالمبيعات الإضافية لا بالربح. راجع الهامش أولًا.",
  "And {n} more.": "و{n} غيرهم.",
  "By fixed rules: the pace so far in the period goes on, with the customer's usual goods and order size of the last year. Whether a scheme makes them order more isn't known in advance. Nothing is changed or sent.": "بقواعد ثابتة: تستمر الوتيرة الحالية في الفترة، بالبضائع المعتادة وحجم الطلب المعتاد للعميل في السنة الأخيرة. ولا يُعرف مسبقًا هل يزيد العرض طلباته. لا يُغيَّر شيء ولا يُرسل شيء.",
};
const tr = (text: string, vars?: Record<string, string | number>) => {
  const own = language() === "ar" ? AR[text] : undefined;
  return own ? own.replace(/\{(\w+)\}/g, (all, key) => (vars && key in vars ? String(vars[key]) : all)) : t(text, vars);
};

function Scheme({ choice, row, first }: { choice: Choice; row: Row; first: boolean }) {
  const money = (v: number) => formatMoney(v, { currency: row.currency || undefined });
  const name = `${choice.code} (${choice.summary})`;
  return (
    <li>
      <span className="font-medium">
        {tr(!choice.worth ? "{scheme} would cost more than it brings" : first && row.advice === "SCHEME" ? "Suggested: {scheme}" : "Or: {scheme}", { scheme: name })}
      </span>
      <div className={NOTE}>
        {tr("It takes about {orders} orders of {value}.", { orders: choice.orders, value: money(choice.orderValue) })} {tr("The scheme would cost about {cost}.", { cost: money(choice.cost) })}{" "}
        {tr(choice.running ? "Already open to this customer: tell them about it." : "Not open to this customer: add them to the scheme.")}
        {choice.taken && ` ${tr("Used it in the last year.")}`}
        {choice.until && choice.until < row.to && ` ${tr("The scheme ends on {date}, before the rebate does.", { date: formatDate(choice.until) })}`}
      </div>
    </li>
  );
}

export default function SchemeAdvice() {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>(hasPermission(access, "SALES:APPROVE") ? "/v1/api/sales/schemes/advice" : null);
  if (!view?.on) return null;
  const { rows } = view;
  const looked = rows.length + view.onTrack + view.far + view.early > 0;
  const summary = view.unread ? tr("The rebates couldn't be read from finance just now.")
    : !looked ? tr("No running rebate has a customer to look at.")
      : rows.length ? tr("Customers likely to end just short of their rebate target: {n}", { n: rows.length + view.more })
        : tr("No customer is likely to end just short of a target.");
  return (
    <div className="mt-4">
      <FoldBox name="scheme-advice" title={tr("Scheme advice")} summary={summary} warn={view.unread || rows.length > 0}>
        <ul className="divide-y divide-slate-100 dark:divide-gray-800">
          {rows.map((r) => {
            const figure = (v: number) => (r.byValue ? formatMoney(v, { currency: r.currency || undefined }) : formatNumber(v, 0));
            const money = (v: number) => formatMoney(v, { currency: r.currency || undefined });
            return (
              <li key={`${r.schemeCode}|${r.customerId}`} className="space-y-1 py-2 text-xs text-slate-600 dark:text-gray-300">
                <p><Name>{r.customerName ?? tr("Customer #{id}", { id: r.customerId })}</Name> <span className={NOTE}><bdi>{r.schemeCode}</bdi> <bdi>{r.schemeName}</bdi></span></p>
                <p>
                  {tr("Reached {reached} of {target}. At this pace {expected} by {date}.", { reached: figure(r.reached), target: figure(r.target), expected: figure(r.expected), date: formatDate(r.to) })}{" "}
                  {r.targetPercent != null && tr("Rebate at the target: {percent}%.", { percent: formatNumber(r.targetPercent, 2) })}
                </p>
                {r.extraSales != null && r.extraRebate != null && (
                  <p>{tr("Reaching it would sell about {sales} more and cost {rebate} more in rebate.", { sales: money(r.extraSales), rebate: money(r.extraRebate) })}</p>
                )}
                {r.advice === "REMIND" && <p className="font-medium">{tr("Close enough: a reminder of the rebate may do, without a scheme.")}</p>}
                {r.advice === "NONE" && <p className="font-medium">{tr("No running scheme gives this customer a reason to order more that pays for itself.")}</p>}
                {r.advice === "NO_ORDERS" && <p>{tr("No sales orders in the last year to judge schemes by.")}</p>}
                {r.choices.length > 0 && <ul className="space-y-1 ps-3">{r.choices.map((c, i) => <Scheme key={c.code} choice={c} row={r} first={i === 0} />)}</ul>}
                {r.choices.length > 0 && !r.profitKnown && (
                  <p className={WARN}>{tr("What some of the goods cost isn't known, so schemes are compared with the extra sales, not the profit. Check the margin first.")}</p>
                )}
              </li>
            );
          })}
        </ul>
        {view.more > 0 && <p className={`${NOTE} mt-2`}>{tr("And {n} more.", { n: view.more })}</p>}
        {looked && (
          <p className={`${NOTE} mt-2`}>
            {[view.onTrack > 0 && tr("On track or at the top target: {n}", { n: view.onTrack }), view.far > 0 && tr("Too far away for a scheme to help: {n}", { n: view.far }),
              view.early > 0 && tr("Too early in the period to tell: {n}", { n: view.early })].filter(Boolean).join(" · ")}
          </p>
        )}
        <p className={`${NOTE} mt-2`}>
          {tr("By fixed rules: the pace so far in the period goes on, with the customer's usual goods and order size of the last year. Whether a scheme makes them order more isn't known in advance. Nothing is changed or sent.")}
        </p>
      </FoldBox>
    </div>
  );
}
