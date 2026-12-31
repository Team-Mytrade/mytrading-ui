import { language, t } from "../i18n/i18n";

// The Arabic of the next cost on a quotation (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "What the next delivery will cost": "ما ستكلفه الدفعة القادمة",
  "expected at {next}": "التكلفة المتوقعة {next}",
  "expected at {next} without freight, which isn't known yet": "التكلفة المتوقعة {next} دون الشحن، وهو غير معروف بعد",
  "between {low} and {high}": "بين {low} و{high}",
  "today's cost {cost}": "التكلفة الحالية {cost}",
  "nothing costed in stock today": "لا مخزون بتكلفة معروفة اليوم",
  "due {date}": "تصل في {date}",
  "late": "متأخرة",
  "Margin then {then}% instead of {now}%.": "يصبح الهامش {then}% بدلًا من {now}%.",
  "Margin then {then}%.": "يصبح الهامش {then}%.",
  "That is below cost.": "أي أقل من التكلفة.",
  "That is under the company floor of {floor}%.": "أي أقل من حد الشركة الأدنى {floor}%.",
  "Per base unit, an estimate from your purchase orders and past shipments. It changes no price and asks for no approval.":
    "لكل وحدة أساسية، تقدير من أوامر الشراء وشحناتكم السابقة. لا يغيّر أي سعر ولا يطلب أي موافقة.",
};

export const ncw = (text: string, vars?: Record<string, string>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : own;
};
