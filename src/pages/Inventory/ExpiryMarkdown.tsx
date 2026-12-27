// Short path I2: goods that won't sell before they expire get their suggested discount by rule. The switch (Off, Try, On) and what the rule did.
import { useCallback, useState } from "react";
import { useNavigate } from "react-router";
import ShortPathDialog, { PATH_INPUT, PathTexts, RuleMark, ShortPathRun, ShortPathSettings, Words, pathWords } from "../../shortpaths/ShortPathDialog";
import { formatDate, formatMoney, formatNumber } from "../../company/format";

interface Settings extends ShortPathSettings { withinDays: number }
interface Run extends ShortPathRun {
  sourceId: number; sourceNumber: string | null; priceBefore: number | null; priceAfter: number | null; units: number | null;
  expiryDate: string | null; untilDate: string | null; priceListName: string | null; endedOn: string | null;
}

// This rule's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Near-expiry prices": "أسعار ما قبل انتهاء الصلاحية",
  "Prices lowered near expiry by rule": "أسعار تخفّضها القاعدة قرب انتهاء الصلاحية",
  "Goods that won't sell before they expire get the discount suggested here as a temporary price, without anyone accepting it. The rule looks once a day, and never goes below your lowest margin.":
    "تحصل البضائع التي لن تُباع قبل انتهاء صلاحيتها على الخصم المقترح هنا كسعر مؤقت دون أن يقبله أحد. تنظر القاعدة مرة في اليوم، ولا تنزل أبدًا عن أدنى هامش حددته.",
  "A person accepts the suggestions.": "يقبل شخص الاقتراحات.",
  "No price changes. The list shows which would have.": "لا يتغيّر أي سعر. تعرض القائمة الأسعار التي كانت ستتغيّر.",
  "Prices change without anyone looking at them.": "تتغيّر الأسعار دون أن يراجعها أحد.",
  "Most one price may give away ({currency})": "أقصى ما يتنازل عنه السعر الواحد ({currency})",
  "Most prices a day": "أقصى عدد أسعار في اليوم",
  "Only when it expires within (days)": "فقط إذا كانت تنتهي خلال (أيام)",
  "Given away is the discount on everything expected to sell until the goods expire. A price ends when the next, larger discount is due, on the expiry date, or as soon as those goods are sold, also after the rule is switched off. Left to a person: a product that is on another temporary price list. Customers with an agreed price keep it.":
    "المتنازل عنه هو الخصم على كل ما يُتوقع بيعه حتى انتهاء الصلاحية. ينتهي السعر عند موعد الخصم التالي الأكبر، أو في تاريخ انتهاء الصلاحية، أو فور بيع تلك البضائع، حتى بعد إيقاف القاعدة. ويُترك لشخص: المنتج الموجود في قائمة أسعار مؤقتة أخرى. ويحتفظ العملاء ذوو السعر المتفق عليه بسعرهم.",
  "Only people who may approve in inventory and add in sales can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في المخزون والإنشاء في المبيعات.",
  "Nothing yet. The rule looks within an hour of being switched on, then once a day.": "لا شيء بعد. تنظر القاعدة خلال ساعة من تشغيلها، ثم مرة في اليوم.",
  "From now on, prices of goods that won't sell before they expire go down by rule, each giving away up to {amount}. Customers see them at once. Switch it on?":
    "من الآن فصاعدًا تخفّض القاعدة أسعار البضائع التي لن تُباع قبل انتهاء صلاحيتها، ويتنازل كل سعر عن {amount} على الأكثر. ويراها العملاء فورًا. هل تريد التشغيل؟",
  "Would lower": "كانت ستُخفّض",
  "Lowered": "خُفّضت",
  "{before} → {after}": "من {before} إلى {after}",
  "{n} units expire from {date}": "{n} وحدة تنتهي صلاحيتها بدءًا من {date}",
  "until {date}": "حتى {date}",
  "ended {date}, the goods are gone": "انتهى في {date} لنفاد البضائع",
  "By rule": "بالقاعدة",
  // The reasons the service gives; a price list follows the first after a colon
  "On another temporary price list": "في قائمة أسعار مؤقتة أخرى",
  "Gives away more than the rule may": "يتنازل عن أكثر مما يُسمح للقاعدة",
  "The rule already made its prices for the day": "أنشأت القاعدة أسعارها لهذا اليوم",
};
const words = pathWords(AR);
/** A reason that names a price list keeps the name and translates the rest. */
const td: Words = (text, vars) => {
  const colon = text.indexOf(": ");
  const start = colon > 0 ? text.slice(0, colon) : "";
  return start in AR && !(text in AR) ? `${words(start)}: ${text.slice(colon + 2)}` : words(text, vars);
};

const TEXTS: PathTexts = {
  title: "Prices lowered near expiry by rule",
  intro: "Goods that won't sell before they expire get the discount suggested here as a temporary price, without anyone accepting it. The rule looks once a day, and never goes below your lowest margin.",
  modes: {
    OFF: "A person accepts the suggestions.",
    TRY: "No price changes. The list shows which would have.",
    ON: "Prices change without anyone looking at them.",
  },
  max: "Most one price may give away ({currency})",
  perDay: "Most prices a day",
  always: "Given away is the discount on everything expected to sell until the goods expire. A price ends when the next, larger discount is due, on the expiry date, or as soon as those goods are sold, also after the rule is switched off. Left to a person: a product that is on another temporary price list. Customers with an agreed price keep it.",
  noRight: "Only people who may approve in inventory and add in sales can change this.",
  empty: "Nothing yet. The rule looks within an hour of being switched on, then once a day.",
  outcomes: { WOULD: "Would lower", DONE: "Lowered" },
  confirm: "From now on, prices of goods that won't sell before they expire go down by rule, each giving away up to {amount}. Customers see them at once. Switch it on?",
};

export const expiryRuleLabel = () => td("Near-expiry prices");
/** How the service signs the decisions of the rule. */
export const EXPIRY_RULE = "Rule: near-expiry prices";
export const ExpiryRuleMark = () => <RuleMark label={td("By rule")} />;

export default function ExpiryMarkdown({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [within, setWithin] = useState("30");
  const onSettings = useCallback((s: Settings) => setWithin(String(s.withinDays)), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/inventory/price-suggestions/expiring" texts={TEXTS} td={td}
      onSettings={onSettings}
      extra={(editable) => (
        <label className="text-xs text-slate-600">{td("Only when it expires within (days)")}
          <input type="number" min={1} max={90} className={PATH_INPUT} value={within} disabled={!editable} onChange={(e) => setWithin(e.target.value)} />
        </label>
      )}
      extraBody={() => ({ withinDays: Number(within) })}
      describe={(r) => ({
        source: r.customerName ?? r.sourceNumber,
        who: r.priceBefore == null || r.priceAfter == null ? null : td("{before} → {after}", { before: formatMoney(r.priceBefore), after: formatMoney(r.priceAfter) }),
        document: r.priceListName,
        notes: [
          r.units != null && r.expiryDate && td("{n} units expire from {date}", { n: formatNumber(r.units, 0), date: formatDate(r.expiryDate) }),
          r.endedOn ? td("ended {date}, the goods are gone", { date: formatDate(r.endedOn) })
            : r.outcome !== "LEFT" && r.untilDate && td("until {date}", { date: formatDate(r.untilDate) }),
        ],
      })}
      onOpenDocument={() => navigate("/sales-price-lists")}
    />
  );
}
