// Why the profit changed (backlog 9.1.20): what the profit bridge (REP-10) and price-volume-mix (REP-11) pages share.
import { language, t } from "../../../i18n/i18n";
import { num } from "./reportKit";

export interface Effects {
  before: number;
  now: number;
  volume: number;
  mix: number;
  price: number;
  discount: number;
  cost: number;
  added: number;
  stopped: number;
  returns: number;
  credits: number;
  uncosted: number;
  total: number;
  // The cost split (9.1.20): they add up to cost; an older service sends none of them
  purchasePrice?: number;
  exchange?: number;
  landedCost?: number;
  costNotSplit?: number;
}

export interface MixRow {
  key: string;
  code?: string | null;
  label?: string | null;
  effects: Effects;
}

export type EffectKey = Exclude<keyof Effects, "before" | "now" | "total">;

/** The sales causes: their name and what they mean, and the bridge's code for them. */
export const EFFECTS: { key: EffectKey; cause: string; label: string; hint: string }[] = [
  { key: "volume", cause: "VOLUME", label: "Volume", hint: "Selling more or less of everything alike, at the earlier margins" },
  { key: "mix", cause: "MIX", label: "Product mix", hint: "Selling more of what earns more, or of what earns less" },
  { key: "price", cause: "PRICE", label: "Selling price", hint: "Prices before discount, against the earlier ones" },
  { key: "discount", cause: "DISCOUNT", label: "Discounts", hint: "More or less discount a unit" },
  { key: "cost", cause: "GOODS_COST", label: "Cost of goods a unit", hint: "Dearer or cheaper goods: purchase prices, exchange rates and landed costs" },
  { key: "added", cause: "NEW_PRODUCTS", label: "Newly sold", hint: "Sold now, not in the compared dates: its whole margin" },
  { key: "stopped", cause: "STOPPED_PRODUCTS", label: "No longer sold", hint: "Sold in the compared dates, not now: the margin it had" },
  { key: "returns", cause: "RETURNS", label: "Sales returns", hint: "The margin given back with returned goods" },
  { key: "credits", cause: "CREDITS", label: "Other credit notes", hint: "Price, discount and correction credit notes" },
  { key: "uncosted", cause: "UNCOSTED", label: "Sales without a cost", hint: "Goods without a known cost: a change in them counts as their sales" },
];

/**
 * 9.1.20: the cost of goods a unit split by what inventory kept it to be made of. What can't be split (goods received
 * before, or too little known) stays as the cost of goods, not split.
 */
export const COST_PARTS: { key: EffectKey; cause: string; label: string; hint: string }[] = [
  { key: "purchasePrice", cause: "PURCHASE_PRICE", label: "Purchase prices", hint: "Suppliers' prices a unit, at the earlier exchange rates; a change of supplier counts here too" },
  { key: "exchange", cause: "PURCHASE_EXCHANGE", label: "Exchange rates on purchases", hint: "Goods bought in another currency costing more or less because its rate moved" },
  { key: "landedCost", cause: "LANDED_COST", label: "Landed costs", hint: "Freight, duty and insurance a unit" },
  {
    key: "costNotSplit",
    cause: "GOODS_COST",
    label: "Cost of goods, not split",
    hint: "Goods received before their cost was kept by currency and landed cost, or with too little of it known that way",
  },
];
const SPLIT: EffectKey[] = ["purchasePrice", "exchange", "landedCost"];

/** Whether any of these split the cost of goods. */
export const costIsSplit = (effects: Effects[]): boolean => effects.some((e) => SPLIT.some((k) => num(e[k]) !== 0));

/** The sales causes to show: the cost of goods as its parts where it is split, and only the parts something has. */
export const shownEffects = (effects: Effects[], always: EffectKey[]): typeof EFFECTS => {
  const split = costIsSplit(effects);
  return EFFECTS.flatMap((e) => (e.key === "cost" && split ? COST_PARTS : [e])).filter(
    (e) => always.includes(e.key) || effects.some((x) => num(x[e.key]) !== 0),
  );
};

/** What a product did to a bridge's sales cause; null for a cause that isn't one. The cost of goods is what wasn't split. */
export const effectOn = (cause: string, e: Effects): number | null => {
  const part = COST_PARTS.find((c) => c.cause === cause);
  if (part) return num(e[part.key] ?? (part.key === "costNotSplit" ? e.cost : 0));
  const effect = EFFECTS.find((x) => x.cause === cause);
  return effect ? num(e[effect.key]) : null;
};

/** The other causes of a bridge. */
export const CAUSES: Record<string, { label: string; hint?: string }> = {
  ...Object.fromEntries(EFFECTS.map((e) => [e.cause, { label: e.label, hint: e.hint }])),
  ...Object.fromEntries(COST_PARTS.filter((c) => c.cause !== "GOODS_COST").map((c) => [c.cause, { label: c.label, hint: c.hint }])),
  BOOKS: {
    label: "Other sales and cost entries",
    hint: "What the books have beyond the invoices' own margins: landed cost added after a sale, goods costed in another period than invoiced, journals by hand",
  },
  SALES: { label: "Sales" },
  COST_OF_SALES: { label: "Cost of sales" },
  REBATES: { label: "Customer rebates" },
  STOCK_LOSS: { label: "Stock losses and adjustments" },
  TILL: { label: "Till differences" },
  EXCHANGE: { label: "Exchange differences" },
  OTHER_INCOME: { label: "Other income" },
  ONE_OFF: { label: "One-off items", hint: "Income and costs marked as one-off, taken out of their own causes" },
};

export interface Bar {
  start: number;
  width: number;
}

/**
 * Where a waterfall's bars lie, in % of its width: the first total, a floating step per amount, the last total. Zero is
 * in view, so totals grow from it.
 */
export const waterfall = (before: number, amounts: number[]): { bars: Bar[]; zero: number } => {
  const levels = [before];
  amounts.forEach((a) => levels.push(levels[levels.length - 1] + num(a)));
  const low = Math.min(0, ...levels);
  const span = Math.max(0, ...levels) - low || 1;
  const at = (v: number) => ((v - low) / span) * 100;
  const bar = (a: number, b: number): Bar => ({ start: at(Math.min(a, b)), width: at(Math.max(a, b)) - at(Math.min(a, b)) });
  return {
    bars: [bar(0, before), ...amounts.map((_, i) => bar(levels[i], levels[i + 1])), bar(0, levels[levels.length - 1])],
    zero: at(0),
  };
};

const AR: Record<string, string> = {
  "Profit Bridge": "تحليل تغيّر الربح",
  "Why the net profit changed, cause by cause": "لماذا تغيّر صافي الربح، سببًا بسبب",
  "Price, Volume and Mix": "السعر والحجم والمزيج",
  "Why the gross margin of sales changed": "لماذا تغيّر هامش ربح المبيعات",
  Volume: "الحجم",
  "Selling more or less of everything alike, at the earlier margins": "بيع المزيد أو الأقل من كل شيء بالتساوي، بالهوامش السابقة",
  "Product mix": "مزيج المنتجات",
  "Selling more of what earns more, or of what earns less": "بيع المزيد مما يربح أكثر، أو مما يربح أقل",
  "Selling price": "سعر البيع",
  "Prices before discount, against the earlier ones": "الأسعار قبل الخصم مقارنةً بالسابقة",
  Discounts: "الخصومات",
  "More or less discount a unit": "خصم أكبر أو أقل للوحدة",
  "Cost of goods a unit": "تكلفة البضائع للوحدة",
  "Dearer or cheaper goods: purchase prices, exchange rates and landed costs": "بضائع أغلى أو أرخص: أسعار الشراء وأسعار الصرف وتكاليف الوصول",
  "Purchase prices": "أسعار الشراء",
  "Suppliers' prices a unit, at the earlier exchange rates; a change of supplier counts here too":
    "أسعار الموردين للوحدة بأسعار الصرف السابقة؛ ويُحسب هنا تغيير المورد أيضًا",
  "Exchange rates on purchases": "أسعار الصرف على المشتريات",
  "Goods bought in another currency costing more or less because its rate moved": "بضائع مشتراة بعملة أخرى صارت أغلى أو أرخص لتغيّر سعر صرفها",
  "Landed costs": "تكاليف الوصول",
  "Freight, duty and insurance a unit": "الشحن والرسوم الجمركية والتأمين للوحدة",
  "Cost of goods, not split": "تكلفة البضائع غير المقسّمة",
  "Goods received before their cost was kept by currency and landed cost, or with too little of it known that way":
    "بضائع استُلمت قبل حفظ تكلفتها حسب العملة وتكاليف الوصول، أو عُرف القليل من تكلفتها بهذه الطريقة",
  "Newly sold": "بيع جديد",
  "Sold now, not in the compared dates: its whole margin": "بيع الآن ولم يُبع في تواريخ المقارنة: هامشه كله",
  "No longer sold": "لم يعد يُباع",
  "Sold in the compared dates, not now: the margin it had": "بيع في تواريخ المقارنة لا الآن: الهامش الذي كان له",
  "Sales returns": "مرتجعات المبيعات",
  "The margin given back with returned goods": "الهامش المُعاد مع البضائع المرتجعة",
  "Other credit notes": "إشعارات دائن أخرى",
  "Price, discount and correction credit notes": "إشعارات السعر والخصم والتصحيح",
  "Sales without a cost": "مبيعات بلا تكلفة معروفة",
  "Goods without a known cost: a change in them counts as their sales": "بضائع بلا تكلفة معروفة: يُحسب التغيّر فيها بقيمة مبيعاتها",
  "Other sales and cost entries": "قيود مبيعات وتكلفة أخرى",
  "What the books have beyond the invoices' own margins: landed cost added after a sale, goods costed in another period than invoiced, journals by hand":
    "ما في الدفاتر زيادةً على هوامش الفواتير: تكاليف وصول أضيفت بعد البيع، وبضائع سُجلت تكلفتها في فترة غير فترة فوترتها، وقيود يدوية",
  Sales: "المبيعات",
  "Cost of sales": "تكلفة المبيعات",
  "Customer rebates": "حسومات العملاء",
  "Stock losses and adjustments": "خسائر المخزون وتسوياته",
  "Till differences": "فروق الصندوق",
  "Exchange differences": "فروق العملة",
  "Other income": "إيرادات أخرى",
  "One-off items": "بنود غير متكررة",
  "Income and costs marked as one-off, taken out of their own causes": "إيرادات وتكاليف معلَّمة غير متكررة، مُخرجة من أسبابها",
  "Net profit before": "صافي الربح السابق",
  "Net profit now": "صافي الربح الآن",
  "Budgeted net profit": "صافي الربح المخطط",
  "Change in net profit": "التغيّر في صافي الربح",
  "Net sales and income": "المبيعات والإيرادات",
  "From {from} to {to}": "من {from} إلى {to}",
  "What helped": "ما رفع الربح",
  "What hurt": "ما خفض الربح",
  Helped: "رفع الربح",
  Hurt: "خفض الربح",
  "Net profit": "صافي الربح",
  "Effect on profit": "الأثر في الربح",
  "Share of the change": "الحصة من التغيّر",
  Before: "قبل",
  Now: "الآن",
  Cause: "السبب",
  "Why the profit changed": "لماذا تغيّر الربح",
  "Why was our net profit from {from} to {to} not what the budget planned?": "لماذا لم يكن صافي ربحنا من {from} إلى {to} كما خططت الموازنة؟",
  "Why did our net profit change from {from} to {to}, compared with {comparedFrom} to {comparedTo}?": "لماذا تغيّر صافي ربحنا من {from} إلى {to} مقارنةً بالفترة من {comparedFrom} إلى {comparedTo}؟",
  "(branch {branch})": "(الفرع {branch})",
  "Click a cause to see what is behind it.": "انقر سببًا لترى ما وراءه.",
  "Products that moved it most": "المنتجات الأكثر أثرًا فيه",
  "Open the ledger": "افتح دفتر الأستاذ",
  "All products and customers": "كل المنتجات والعملاء",
  "Open Gross Margin": "افتح هامش الربح الإجمالي",
  "Open Returns & Refunds": "افتح المرتجعات والمبالغ المستردة",
  "Open Stock Losses": "افتح خسائر المخزون",
  "Open Till Report": "افتح تقرير الصندوق",
  "Open Overtime & Absence": "افتح العمل الإضافي والغياب",
  "Open Financial Statements": "افتح القوائم المالية",
  "The compared dates could not be worked out: choose others.": "تعذّر تحديد تواريخ المقارنة: اختر غيرها.",
  "No budget covers {months}; nothing is planned for them.": "لا موازنة تغطي {months}؛ فلا شيء مخطط لها.",
  "Failed to load the profit bridge": "تعذّر تحميل تحليل تغيّر الربح",
  "Failed to load price, volume and mix": "تعذّر تحميل السعر والحجم والمزيج",
  "Nothing changed the profit in these dates": "لم يغيّر شيءٌ الربحَ في هذه التواريخ",
  "Nothing was sold in either period": "لم يُبع شيء في أيٍّ من الفترتين",
  "Gross margin before": "هامش الربح السابق",
  "Gross margin now": "هامش الربح الآن",
  "Change in gross margin": "التغيّر في هامش الربح",
  "Volume and mix": "الحجم والمزيج",
  "Price and discounts": "السعر والخصومات",
  "By customer, a price is what each customer paid; by product, what all of them paid together.": "حسب العميل، السعر هو ما دفعه كل عميل؛ وحسب المنتج، ما دفعوه جميعًا معًا.",
  "Click a row to see its sales in Gross Margin.": "انقر صفًّا لترى مبيعاته في هامش الربح الإجمالي.",
  "Parts that add up to the change": "أجزاء مجموعها يساوي التغيّر",
  "Some goods have no known cost, so a change in them shows as their sales, under Without a cost.":
    "بعض البضائع بلا تكلفة معروفة، فيظهر التغيّر فيها بقيمة مبيعاتها تحت «مبيعات بلا تكلفة معروفة».",
};

/** These pages' own Arabic; anything else from the shared words. */
export const tx = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
