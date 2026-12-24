import { language, t } from "../../../i18n/i18n";

// The till's offline and card terminal texts (9.3.8)
const AR: Record<string, string> = {
  "Default walk-in customer": "العميل النقدي الافتراضي",
  "Customer for this sale": "عميل عملية البيع هذه",
  "The quantities you enter determine the amount. Select {action} to submit the return.": "تحدد الكميات التي تُدخلها المبلغ. اختر «{action}» لتقديم طلب الإرجاع.",
  "Price excl. tax": "السعر غير شامل الضريبة",
  "Excl. tax": "غير شامل الضريبة",
  "Enter the till code.": "أدخل رمز الصندوق.",
  "Enter the till name.": "أدخل اسم الصندوق.",
  "Choose a warehouse.": "اختر مستودعًا.",
  "Choose a walk-in customer.": "اختر عميل البيع المباشر.",
  "Enter the starting cash (0 if none)": "أدخل النقد في البداية (0 إن لم يوجد)",
  "Cash counted cannot be negative.": "لا يمكن أن يكون النقد المعدود سالبًا.",
  "Cash is over by {amount}.": "هناك زيادة نقدية قدرها {amount}.",
  "Cash is short by {amount}.": "هناك عجز نقدي قدره {amount}.",
  "This shift has been open since {date}.": "هذه الوردية مفتوحة منذ {date}.",
  "The card amount {amount} is less than the total {total}.": "مبلغ البطاقة {amount} أقل من الإجمالي {total}.",
  "The payment is less than the total {total}.": "الدفعة أقل من الإجمالي {total}.",
  "{product} is out of stock at this till. Remove it from the basket.": "نفد مخزون {product} في هذا الصندوق. أزله من السلة.",
  "Not enough stock at this till. Reduce the quantity or remove the item.": "المخزون غير كافٍ في هذا الصندوق. قلّل الكمية أو أزل الصنف.",
  "Stock could not be confirmed at this till.": "تعذّر تأكيد المخزون في هذا الصندوق.",
  "No connection: selling from what this till kept {when}. Sales are kept on this device and sent when it's back.": "لا يوجد اتصال: البيع مما حفظه هذا الصندوق {when}. تُحفظ المبيعات على هذا الجهاز وتُرسل عند عودة الاتصال.",
  "This till can sell without a connection (kept {when}).": "يمكن لهذا الصندوق البيع دون اتصال (حُفظت البيانات {when}).",
  "This device couldn't keep what's needed to sell without a connection (a private window, or no space left).": "تعذّر على هذا الجهاز حفظ ما يلزم للبيع دون اتصال (نافذة خاصة، أو لا توجد مساحة).",
  "This device couldn't keep the sale (a private window, or no space left). Don't hand over the goods.": "تعذّر على هذا الجهاز حفظ البيع (نافذة خاصة، أو لا توجد مساحة). لا تسلّم البضاعة.",
  "There's no connection. With a supervisor's PIN or an exchange credit the sale has to wait; try again.": "لا يوجد اتصال. البيع برمز المشرف أو برصيد استبدال يجب أن ينتظر؛ حاول مرة أخرى.",
  "{number}: kept on this device; it's sent when the connection is back.": "{number}: محفوظ على هذا الجهاز؛ يُرسل عند عودة الاتصال.",
  "Sales not sent yet": "مبيعات لم تُرسل بعد",
  "Waiting for a connection.": "بانتظار الاتصال.",
  "Sent, but no answer came back. It's sent again by itself, and never saved twice.": "أُرسل دون رد. يُعاد إرساله تلقائيًا ولا يُحفظ مرتين.",
  "Send now": "أرسل الآن",
  "Send again": "أرسل مرة أخرى",
  "Discard": "تجاهل",
  "Discard this sale? The customer has the goods, and nothing of it is in MyTrade.": "تجاهل هذا البيع؟ البضاعة لدى العميل، ولا شيء منه في MyTrade.",
  "{count} sale(s) sent.": "أُرسل {count} من المبيعات.",
  "Send the sales kept on this device before you close the shift.": "أرسل المبيعات المحفوظة على هذا الجهاز قبل إغلاق الوردية.",
  "Sales may be made without a connection and sent later": "يمكن البيع دون اتصال والإرسال لاحقًا",
  "Offline sales to check": "مبيعات دون اتصال تحتاج مراجعة",
  "Stock pending": "المخزون معلق",
  "The stock couldn't go": "تعذّر خروج المخزون",
  "Take the stock and invoice it": "أخرج المخزون وأصدر الفاتورة",
  "Checked": "تمت المراجعة",
  "{number}: done.": "{number}: تم.",
  "Sold offline": "بيع دون اتصال",
  "The sale couldn't be finished yet": "تعذّر إكمال البيع بعد",
  "Till number": "رقم الصندوق",
  "Note": "ملاحظة",
  "Card terminal": "جهاز البطاقات",
  "Card terminals": "أجهزة البطاقات",
  "Choose the terminal": "اختر الجهاز",
  "Approval code": "رمز الموافقة",
  "Send {amount} to the terminal": "أرسل {amount} إلى الجهاز",
  "Waiting for the customer to pay on {name}": "بانتظار دفع العميل على {name}",
  "Approved on {name}": "تمت الموافقة على {name}",
  "Not paid: {detail}": "لم يُدفع: {detail}",
  "Cancel on the terminal": "إلغاء على الجهاز",
  "The terminal says approved": "الجهاز يقول: تمت الموافقة",
  "It wasn't taken": "لم يُحصَّل",
  "Enter the approval code from the terminal's slip.": "أدخل رمز الموافقة من قسيمة الجهاز.",
  "Choose the card terminal.": "اختر جهاز البطاقات.",
  "The terminal couldn't be used": "تعذّر استخدام الجهاز",
  "The customer already paid: the payment is approved.": "دفع العميل بالفعل: تمت الموافقة على الدفعة.",
  "Card payments without a sale": "مدفوعات بطاقة دون بيع",
  "Use for this sale": "استخدم لهذا البيع",
  "Given back on the terminal": "رُدّت على الجهاز",
  "Ask again": "اسأل مجددًا",
  "No terminals yet. Without one, the cashier types the approval code.": "لا توجد أجهزة بعد. دونها يكتب أمين الصندوق رمز الموافقة.",
  "Add a terminal": "إضافة جهاز",
  "Terminal": "الجهاز",
  "Provider": "المزوّد",
  "Other card machine": "جهاز بطاقات آخر",
  "Terminal number (TID)": "رقم الجهاز (TID)",
  "Connected: the till sends the amount to it": "متصل: يرسل الصندوق المبلغ إليه",
  "This provider's terminals can't be connected yet; the cashier types the approval code.": "لا يمكن ربط أجهزة هذا المزوّد بعد؛ يكتب أمين الصندوق رمز الموافقة.",
  "Test environment": "بيئة اختبار",
  "Merchant ID": "معرّف التاجر",
  "Store ID": "معرّف المتجر",
  "Client ID": "معرّف العميل (الجهاز)",
  "Security token": "رمز الأمان",
  "Stored; leave empty to keep it": "محفوظ؛ اتركه فارغًا للإبقاء عليه",
  "Connected": "متصل",
  "Typed by the cashier": "يكتبه أمين الصندوق",
  "Inactive": "غير نشط",
  "The terminal could not be saved": "تعذّر حفظ الجهاز",
  "Terminal saved.": "حُفظ الجهاز.",
  "Till": "الصندوق",
  "Name": "الاسم",
  "Active": "نشط",
  "Change": "تغيير",
  "Card by terminal": "البطاقات حسب الجهاز",
  "Without a terminal": "دون جهاز",
  "Without a connection only a supervisor can change it": "دون اتصال لا يغيّره إلا المشرف",
  "Returns, closing the shift and other customers need a connection.": "المرتجعات وإغلاق الوردية واختيار عميل آخر تحتاج إلى اتصال.",
};

/** The text in the screen language (these first, then the shared dictionary). */
export const tp = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  return own ? (vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own) : t(text, vars);
};

/** Show the cashier a stock message without exposing the inventory service response. */
export function posMessage(message: string, products: { id: number; productName?: string; productCode?: string }[] = []) {
  const missing = /No inventory available for product:\s*(\d+)/i.exec(message);
  if (missing) {
    const item = products.find((p) => p.id === Number(missing[1]));
    const product = item?.productName || item?.productCode;
    if (product) return tp("{product} is out of stock at this till. Remove it from the basket.", { product });
  }
  if (missing || /not enough stock in the chosen warehouse/i.test(message)) {
    return tp("Not enough stock at this till. Reduce the quantity or remove the item.");
  }
  if (/inventory reservation failed|inventoryclient#/i.test(message)) return tp("Stock could not be confirmed at this till.");
  return tp(message);
}
