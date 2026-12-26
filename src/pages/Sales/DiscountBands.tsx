// Short path S3: quotations under the price list need no sales approver within the discount band of the person's role. The
// switch (Off, Try, On) with a band for each role, what the rule did, and its words on the quotation.
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import ShortPathDialog, { PATH_INPUT, PathTexts, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";

interface Band { roleId: number; roleName: string | null; maxPercent: number | null }
interface Settings extends ShortPathSettings { bands: Band[]; rolesKnown: boolean }
interface Run extends ShortPathRun { sourceId: number; sourceNumber: string | null; personName: string | null; percent: number | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Discount bands": "نطاقات الخصم",
  "Discount band (rule)": "نطاق الخصم (قاعدة)",
  "Each role may quote a little under the price list without a sales approver. It holds for the whole quotation: when one line is over the band, the quotation waits as today.": "يحق لكل دور أن يعرض سعرًا أقل قليلًا من قائمة الأسعار دون معتمد مبيعات. ويسري ذلك على العرض كله: إذا تجاوز بند واحد النطاق انتظر العرض كما هو الحال اليوم.",
  "Every price below the price list waits for a sales approver.": "كل سعر أقل من قائمة الأسعار ينتظر معتمد المبيعات.",
  "Quotations still wait. The list shows which ones the bands would have let through.": "تبقى العروض منتظرة. تعرض القائمة ما كانت النطاقات ستسمح به منها.",
  "Quotations within the band can be sent at once, and no approver sees them first.": "يمكن إرسال العروض ضمن النطاق فورًا، ولا يراها معتمد أولًا.",
  "Most taken off one quotation, before tax ({currency})": "أقصى ما يُخصم من عرض واحد، قبل الضريبة ({currency})",
  "Most such quotations a day, for each person": "أقصى عدد لهذه العروض في اليوم، لكل شخص",
  "Furthest under the price list, for each role (%)": "أقصى نزول عن قائمة الأسعار، لكل دور (%)",
  "Empty: always needs an approver. Someone with several roles has the widest of their bands.": "فارغ: يحتاج دائمًا إلى معتمد. ومن له عدة أدوار يُطبَّق عليه أوسع نطاقاته.",
  "The company's roles couldn't be read, so only those with a band are shown.": "تعذّرت قراءة أدوار الشركة، لذلك تظهر الأدوار التي لها نطاق فقط.",
  "The bands never go under the company's margin floor, and need one to be set, with approval below the price list ticked. A line whose cost isn't known, and every service below its price, still waits. So do prices saved by the person who switched this on, and a quotation whose prices a person refused.": "لا تنزل النطاقات أبدًا عن الحد الأدنى لهامش الشركة، ويجب أن يكون محددًا مع تفعيل الموافقة على السعر الأقل من قائمة الأسعار. وكل بند لا تُعرف تكلفته، وكل خدمة بأقل من سعرها، يبقى منتظرًا. وكذلك الأسعار التي حفظها من شغّل هذه القاعدة، والعرض الذي رفض شخص أسعاره.",
  "Only sales approvers (Sales approve) can change this.": "لا يغيّر هذا إلا معتمدو المبيعات (صلاحية اعتماد المبيعات).",
  "Nothing yet. Quotations below the price list appear here when they are saved.": "لا شيء بعد. تظهر هنا العروض الأقل من قائمة الأسعار عند حفظها.",
  "From now on quotations up to {amount} under the price list can be sent without an approver, within each role's band and the margin floor. Switch it on?": "من الآن فصاعدًا يمكن إرسال العروض الأقل من قائمة الأسعار بما يصل إلى {amount} دون معتمد، ضمن نطاق كل دور والحد الأدنى للهامش. هل تريد التشغيل؟",
  "Would allow": "كانت ستُسمح",
  "Allowed": "سُمح بها",
  "Needed an approver": "احتاجت إلى معتمد",
  "{percent}% under the price list": "أقل من قائمة الأسعار بنسبة {percent}%",
  "Saved by {name}": "حفظها {name}",
  "Within your discount band": "ضمن نطاق خصمك",
  "The prices need no approver; the quotation can be sent.": "لا تحتاج الأسعار إلى معتمد؛ ويمكن إرسال العرض.",
  "Below the price list, but within your discount band of {percent}%: no approver is needed.": "أقل من قائمة الأسعار، لكن ضمن نطاق خصمك البالغ {percent}%: لا حاجة إلى معتمد.",
  "{percent}% under the price list; {role} may go up to {band}%": "أقل من قائمة الأسعار بنسبة {percent}%؛ ويحق للدور {role} ما يصل إلى {band}%",
  "The person who switched the rule on saved these prices": "حفظ هذه الأسعار من شغّل القاعدة",
  "The person's role has no discount band": "ليس لدور هذا الشخص نطاق خصم",
  "Over the role's discount band": "يتجاوز نطاق خصم الدور",
  "A price is under the company's margin floor": "سعر أقل من الحد الأدنى لهامش الربح في الشركة",
  "The company has no margin floor": "لا يوجد حد أدنى لهامش الربح في الشركة",
  "The margin couldn't be checked": "تعذّر التحقق من الهامش",
  "The cost of a product isn't known": "تكلفة أحد المنتجات غير معروفة",
  "More taken off than the rule allows on one quotation": "خُصم أكثر مما تسمح به القاعدة في عرض واحد",
  "The person already had their number of discounts for the day": "بلغ هذا الشخص عدد خصوماته لليوم",
  "A person refused this quotation's prices before": "رفض شخص أسعار هذا العرض من قبل",
  "Something couldn't be checked": "تعذّر التحقق من شيء",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Discount bands",
  intro: "Each role may quote a little under the price list without a sales approver. It holds for the whole quotation: when one line is over the band, the quotation waits as today.",
  modes: {
    OFF: "Every price below the price list waits for a sales approver.",
    TRY: "Quotations still wait. The list shows which ones the bands would have let through.",
    ON: "Quotations within the band can be sent at once, and no approver sees them first.",
  },
  max: "Most taken off one quotation, before tax ({currency})",
  perDay: "Most such quotations a day, for each person",
  always: "The bands never go under the company's margin floor, and need one to be set, with approval below the price list ticked. A line whose cost isn't known, and every service below its price, still waits. So do prices saved by the person who switched this on, and a quotation whose prices a person refused.",
  noRight: "Only sales approvers (Sales approve) can change this.",
  empty: "Nothing yet. Quotations below the price list appear here when they are saved.",
  confirm: "From now on quotations up to {amount} under the price list can be sent without an approver, within each role's band and the margin floor. Switch it on?",
  outcomes: { WOULD: "Would allow", DONE: "Allowed", LEFT: "Needed an approver" },
};

/** Named as the approver of a quotation the rule let through (QuoteDiscountBandService.RULE_NAME). */
const RULE_NAME = "Discount band (rule)";
export const allowedByBand = (approvedBy?: string | null) => approvedBy === RULE_NAME;
export const bandApproverLabel = () => td(RULE_NAME);
export const discountBandsLabel = () => td("Discount bands");
export const withinBandTitle = () => td("Within your discount band");
export const withinBandText = () => td("The prices need no approver; the quotation can be sent.");
export const withinBandHint = (percent: number) => td("Below the price list, but within your discount band of {percent}%: no approver is needed.", { percent });
/** The note of the rule's approval, in the reader's language. */
export const bandNote = (note: string): string => {
  const m = note.match(/^([\d.]+)% under the price list; (.+) may go up to ([\d.]+)%$/);
  return m ? td("{percent}% under the price list; {role} may go up to {band}%", { percent: m[1], role: m[2], band: m[3] }) : note;
};

export default function DiscountBands({ open, canChange, onClose }: { open: boolean; canChange: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const [bands, setBands] = useState<{ roleId: number; roleName: string | null; percent: string }[]>([]);
  const [rolesKnown, setRolesKnown] = useState(true);
  const onSettings = useCallback((s: Settings) => {
    setBands(s.bands.map((b) => ({ roleId: b.roleId, roleName: b.roleName, percent: b.maxPercent == null ? "" : String(Number(b.maxPercent)) })));
    setRolesKnown(s.rolesKnown);
  }, []);
  return (
    <ShortPathDialog<Settings, Run> open={open} canChange={canChange} onClose={onClose} api="/v1/api/sales/quotations/discount-bands" texts={TEXTS} td={td} onSettings={onSettings}
      extraBody={() => ({ bands: bands.filter((b) => b.percent.trim() !== "").map((b) => ({ roleId: b.roleId, maxPercent: Number(b.percent) })) })}
      extra={(editable) => (
        <fieldset className="min-w-0 flex-1">
          <legend className="text-xs font-semibold text-slate-700">{td("Furthest under the price list, for each role (%)")}</legend>
          <p className="text-xs text-slate-500">{td("Empty: always needs an approver. Someone with several roles has the widest of their bands.")}{!rolesKnown && <> {td("The company's roles couldn't be read, so only those with a band are shown.")}</>}</p>
          <div className="mt-1 grid max-h-56 gap-x-4 gap-y-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {bands.map((b) => (
              <label key={b.roleId} className="flex items-center justify-between gap-2 text-sm text-slate-700">
                <span className="min-w-0 truncate" title={b.roleName ?? undefined}>{b.roleName ?? `#${b.roleId}`}</span>
                <span className="w-24 shrink-0">
                  <input type="number" min={0.01} max={50} step="any" className={PATH_INPUT} value={b.percent} disabled={!editable}
                    onChange={(e) => setBands((all) => all.map((x) => (x.roleId === b.roleId ? { ...x, percent: e.target.value } : x)))} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      describe={(r) => ({
        source: null, document: r.sourceNumber,
        notes: [r.percent != null && td("{percent}% under the price list", { percent: Number(r.percent) }), r.personName && td("Saved by {name}", { name: r.personName })],
      })}
      onOpenDocument={(r) => { onClose(); navigate(`/quotations?approval=${r.sourceId}`); }}
    />
  );
}
