// Short path D1: the driver's proof of delivery confirms the delivery note. The switch (Off, Try, On) and what the rule did.
import ShortPathDialog, { PathTexts, RuleMark, ShortPathRun, ShortPathSettings, pathWords } from "../../shortpaths/ShortPathDialog";
import { DELIVERY_API } from "./deliveryShared";

/** Who confirmed a delivery note the rule confirmed (DeliveryNote.confirmedBy). */
const RULE_USER = "RULE-pod-confirms";

interface Run extends ShortPathRun { sourceNumber: string | null; receiverName: string | null; deliveryNoteId: number | null; deliveryNoteNumber: string | null; dispatchNumber: string | null }

// This dialog's Arabic (the shared dictionary is edited by other work at the same time)
const AR: Record<string, string> = {
  "Confirm on proof": "التأكيد بإثبات التسليم",
  "Delivery confirmed on proof": "تأكيد التسليم بإثبات التسليم",
  "When the driver marks an order delivered in full, with the receiver's signature or code, its delivery note is confirmed by itself: the goods leave stock and the dispatch can be invoiced.":
    "عندما يسجل السائق تسليم الطلب كاملًا مع توقيع المستلم أو رمزه، يُؤكَّد إشعار التسليم تلقائيًا: تخرج البضاعة من المخزون ويمكن إصدار فاتورة للإرسالية.",
  "Every delivery note is confirmed by a person.": "يؤكد شخص كل إشعار تسليم.",
  "No note is confirmed. The list shows which ones the rule would have confirmed.": "لا يُؤكَّد أي إشعار. تعرض القائمة الإشعارات التي كانت القاعدة ستؤكدها.",
  "Delivery notes are confirmed without anyone looking at them first.": "تُؤكَّد إشعارات التسليم دون أن يراجعها أحد أولًا.",
  "Most deliveries a day": "أقصى عدد تسليمات في اليوم",
  "Always left to a person: a part delivery, more than one visit, several delivery notes for one order, and a note whose quantities aren't the order's.":
    "يُترك دائمًا لشخص: التسليم الجزئي، وأكثر من زيارة، وعدة إشعارات تسليم لطلب واحد، والإشعار الذي تختلف كمياته عن كميات الطلب.",
  "Only people who may approve in delivery can change this.": "لا يغيّر هذا إلا من يحق له الاعتماد في التسليم.",
  "Nothing yet. Deliveries with proof from now on appear here within a minute or two.": "لا شيء بعد. تظهر هنا التسليمات المثبتة من الآن خلال دقيقة أو دقيقتين.",
  "From now on, a delivery note is confirmed as soon as the driver's proof shows a full delivery: the goods leave stock without anyone looking first. Switch it on?":
    "من الآن فصاعدًا يُؤكَّد إشعار التسليم فور أن يُظهر إثبات السائق تسليمًا كاملًا، وتخرج البضاعة من المخزون دون أن يراجعها أحد أولًا. هل تريد التشغيل؟",
  "Would confirm": "كانت ستُؤكَّد",
  "Confirmed": "أُكّدت",
  "Waiting": "بالانتظار",
  "Received by {name}": "استلمها {name}",
  "Dispatch {number}": "الإرسالية {number}",
  "Confirmed by the rule": "أكّدتها القاعدة",
  "Refresh the list to see this delivery note": "حدّث القائمة لعرض إشعار التسليم هذا",
  // The reasons the service gives
  "Only part of it was delivered": "سُلّم جزء منها فقط",
  "It was delivered in more than one visit": "سُلّمت في أكثر من زيارة",
  "The order has no delivery note yet": "لا يوجد إشعار تسليم للطلب بعد",
  "No delivery note was written within 7 days": "لم يُكتب إشعار تسليم خلال 7 أيام",
  "The order has several delivery notes": "للطلب عدة إشعارات تسليم",
  "Someone already confirmed the delivery note": "أكّد شخص إشعار التسليم بالفعل",
  "The delivery note was cancelled": "أُلغي إشعار التسليم",
  "The delivery order is no longer marked delivered": "لم يعد أمر التسليم مسجلًا كمُسلَّم",
  "The delivery note is for another customer than the order": "إشعار التسليم لعميل غير عميل الطلب",
  "The delivery note's quantities aren't the order's": "كميات إشعار التسليم ليست كميات الطلب",
  "The sales dispatch was cancelled or changed": "أُلغيت إرسالية المبيعات أو تغيّرت",
};
const td = pathWords(AR);

const TEXTS: PathTexts = {
  title: "Delivery confirmed on proof",
  intro: "When the driver marks an order delivered in full, with the receiver's signature or code, its delivery note is confirmed by itself: the goods leave stock and the dispatch can be invoiced.",
  modes: {
    OFF: "Every delivery note is confirmed by a person.",
    TRY: "No note is confirmed. The list shows which ones the rule would have confirmed.",
    ON: "Delivery notes are confirmed without anyone looking at them first.",
  },
  perDay: "Most deliveries a day",
  always: "Always left to a person: a part delivery, more than one visit, several delivery notes for one order, and a note whose quantities aren't the order's.",
  noRight: "Only people who may approve in delivery can change this.",
  empty: "Nothing yet. Deliveries with proof from now on appear here within a minute or two.",
  outcomes: { WOULD: "Would confirm", DONE: "Confirmed", WAITING: "Waiting" },
  confirm: "From now on, a delivery note is confirmed as soon as the driver's proof shows a full delivery: the goods leave stock without anyone looking first. Switch it on?",
};
const none = () => undefined;

/** The mark on a delivery note nobody looked at before it was confirmed. */
export const ConfirmedByRule = ({ confirmedBy }: { confirmedBy?: string | null }) => (confirmedBy === RULE_USER ? <RuleMark label={td("Confirmed by the rule")} /> : null);

export const deliveryOnProofLabel = () => td("Confirm on proof");
export const noteNotListed = () => td("Refresh the list to see this delivery note");

export default function DeliveryOnProof({ open, canChange, onClose, onOpenNote }: {
  open: boolean; canChange: boolean; onClose: () => void; onOpenNote: (id: number) => void;
}) {
  return (
    <ShortPathDialog<ShortPathSettings, Run> open={open} canChange={canChange} onClose={onClose} api={`${DELIVERY_API}/delivery-notes/on-proof`} texts={TEXTS} td={td} onSettings={none}
      extra={() => null} extraBody={() => ({})}
      describe={(r) => ({
        source: r.sourceNumber, document: r.deliveryNoteId ? r.deliveryNoteNumber : null,
        notes: [r.receiverName && td("Received by {name}", { name: r.receiverName }), r.dispatchNumber && td("Dispatch {number}", { number: r.dispatchNumber })],
      })}
      onOpenDocument={(r) => r.deliveryNoteId && onOpenNote(r.deliveryNoteId)}
    />
  );
}