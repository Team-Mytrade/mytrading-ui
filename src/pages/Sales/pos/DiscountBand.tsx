// Short path POS1: a small discount at the till needs no supervisor's PIN. The switch (Off, Try, On) with its band, what the
// rule did, and what the till shows a cashier while it is on.
import { useCallback, useState } from "react";
import axios from "axios";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../../shortpaths/ShortPathDialog";

const API = "/v1/api/sales/pos/discount-band";
/** Who allowed a line's lower price when the rule did (PosSaleLine.priceOverrideBy). */
export const BAND_USER = "RULE-discount-band";

interface Settings extends ShortPathSettings { maxPercent: number }
interface Run extends ShortPathRun { sourceNumber: string | null; personName: string | null; percent: number | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Discount band": "نطاق الخصم",
  "Discount band (rule)": "نطاق الخصم (قاعدة)",
  "A cashier may go a little under the price without a supervisor's PIN. It holds for the whole sale: when one item is over the band, the sale asks for the PIN as today.":
    "يحق لأمين الصندوق النزول قليلًا عن السعر دون رمز المشرف. ويسري ذلك على البيع كله: إذا تجاوز صنف واحد النطاق طلب البيع الرمز كما هو الحال اليوم.",
  "Every lower price or discount needs a supervisor's PIN.": "كل سعر أقل أو خصم يحتاج إلى رمز المشرف.",
  "The PIN is still asked for. The list shows which sales the rule would have let go without it.":
    "يبقى الرمز مطلوبًا. تعرض القائمة المبيعات التي كانت القاعدة ستسمح بها دونه.",
  "Sales within the band go without a PIN, and no supervisor sees them first.": "تمر المبيعات ضمن النطاق دون رمز، ولا يراها مشرف أولًا.",
  "Most taken off one sale, before tax ({currency})": "أقصى ما يُخصم من بيع واحد، قبل الضريبة ({currency})",
  "Most such sales a day, for each cashier": "أقصى عدد لهذه المبيعات في اليوم، لكل أمين صندوق",
  "Furthest under the price, on each item (%)": "أقصى نزول عن السعر، لكل صنف (%)",
  "The rule never goes under the company's margin floor (set under Price Lists), and needs one to be set. A product whose cost or price isn't known, and every service, still asks for the PIN. The cashier isn't told why. Without a connection only a supervisor lowers a price.":
    "لا تنزل القاعدة أبدًا عن الحد الأدنى لهامش الربح في الشركة (يُحدَّد في قوائم الأسعار)، ويجب أن يكون محددًا. وكل منتج لا تُعرف تكلفته أو سعره، وكل خدمة، يبقى محتاجًا إلى الرمز. ولا يُخبَر أمين الصندوق بالسبب. ودون اتصال لا يخفض السعر إلا المشرف.",
  "Only supervisors (Sales approve) can change this.": "لا يغيّر هذا إلا المشرفون (صلاحية اعتماد المبيعات).",
  "Nothing yet. Sales with a lower price or a discount appear here from now on.": "لا شيء بعد. تظهر هنا من الآن المبيعات بسعر أقل أو بخصم.",
  "From now on cashiers may take up to {amount} off a sale without a supervisor, within the band and the margin floor. Switch it on?":
    "من الآن فصاعدًا يحق لأمناء الصندوق خصم ما يصل إلى {amount} من البيع دون مشرف، ضمن النطاق والحد الأدنى للهامش. هل تريد التشغيل؟",
  "Would allow": "كانت ستُسمح",
  "Without a PIN": "دون رمز",
  "Needed the PIN": "احتاجت إلى الرمز",
  "{percent}% under the price": "أقل من السعر بنسبة {percent}%",
  "Cashier: {name}": "أمين الصندوق: {name}",
  "Up to {percent}% under the price may go without a supervisor's PIN": "ما يصل إلى {percent}% تحت السعر قد يمر دون رمز المشرف",
  "There's no connection, and a lower price has to be checked. Try again.": "لا يوجد اتصال، والسعر الأقل يجب التحقق منه. حاول مرة أخرى.",
  // The reasons the service gives
  "Over the discount band": "يتجاوز نطاق الخصم",
  "A product has no price to compare with": "لأحد المنتجات لا يوجد سعر للمقارنة",
  "More taken off than the rule allows on one sale": "خُصم أكثر مما تسمح به القاعدة في بيع واحد",
  "The company has no margin floor": "لا يوجد حد أدنى لهامش الربح في الشركة",
  "A price is under the company's margin floor": "سعر أقل من الحد الأدنى لهامش الربح في الشركة",
  "The cost of a product isn't known": "تكلفة أحد المنتجات غير معروفة",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Discount band",
  intro: "A cashier may go a little under the price without a supervisor's PIN. It holds for the whole sale: when one item is over the band, the sale asks for the PIN as today.",
  modes: {
    OFF: "Every lower price or discount needs a supervisor's PIN.",
    TRY: "The PIN is still asked for. The list shows which sales the rule would have let go without it.",
    ON: "Sales within the band go without a PIN, and no supervisor sees them first.",
  },
  max: "Most taken off one sale, before tax ({currency})",
  perDay: "Most such sales a day, for each cashier",
  always: "The rule never goes under the company's margin floor (set under Price Lists), and needs one to be set. A product whose cost or price isn't known, and every service, still asks for the PIN. The cashier isn't told why. Without a connection only a supervisor lowers a price.",
  noRight: "Only supervisors (Sales approve) can change this.",
  empty: "Nothing yet. Sales with a lower price or a discount appear here from now on.",
  confirm: "From now on cashiers may take up to {amount} off a sale without a supervisor, within the band and the margin floor. Switch it on?",
  outcomes: { WOULD: "Would allow", DONE: "Without a PIN", LEFT: "Needed the PIN" },
};

export const discountBandLabel = () => td("Discount band");
/** Named as the approver in the till report. */
export const bandApproverLabel = () => td("Discount band (rule)");
export const bandHint = (percent: number) => td("Up to {percent}% under the price may go without a supervisor's PIN", { percent });
export const bandNoConnection = () => td("There's no connection, and a lower price has to be checked. Try again.");

/** How far under the price a cashier may try without the PIN; null when the rule isn't on. The server decides each sale. */
export const readBand = (): Promise<number | null> =>
  axios.get<Settings>(`${API}/settings`).then((r) => (r.data?.mode === "ON" ? Number(r.data.maxPercent) : null)).catch(() => null);

/** The sale needs a supervisor after all (PosService.checkPrices). */
export const needsSupervisor = (message: string) => /only a supervisor can (sell|give)/i.test(message);

export default function DiscountBand({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const [percent, setPercent] = useState("5");
  const onSettings = useCallback((s: Settings) => setPercent(String(s.maxPercent)), []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api={API} texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ maxPercent: percent === "" ? null : Number(percent) })}
      extra={(editable) => (
        <label className="text-xs text-slate-600">{td("Furthest under the price, on each item (%)")}
          <input type="number" min={0.01} max={50} step="any" className={PATH_INPUT} value={percent} disabled={!editable} onChange={(e) => setPercent(e.target.value)} />
        </label>
      )}
      describe={(r) => ({
        source: r.sourceNumber, document: null,
        notes: [r.percent != null && td("{percent}% under the price", { percent: Number(r.percent) }), r.personName && td("Cashier: {name}", { name: r.personName })],
      })}
      onOpenDocument={() => undefined}
    />
  );
}
