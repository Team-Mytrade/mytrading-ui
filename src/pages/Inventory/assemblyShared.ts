// Recipes and assemblies (INV-4, backlog 9.3.7): API, types and Arabic.
import { language, t } from "../../i18n/i18n";

export const PRODUCTION_API = "/v1/api/inventory/production";

export interface Component { productId: number; productName?: string | null; quantity: number; wastePercent: number }
export interface Recipe {
  id: number; productId: number; productName: string; version: number; active: boolean; quantityMade: number; labourCost: number; otherCost: number; notes?: string | null; soldAsKit: boolean;
  components: Component[];
}
export interface AssemblyLine { productId: number; productName: string; recipeQuantity: number; quantity: number; unitCost?: number | null; totalCost: number; serialNumbers: string[] }
export interface Assembly {
  id: number; number: string; kind: Kind; date: string; recipeId: number; recipeVersion: number; productId: number; productName: string; warehouseId: number; warehouseName: string;
  quantity: number; materialCost: number; labourCost: number; otherCost: number; totalCost: number; unitCost: number; batchNumber?: string | null; serialNumbers: string[];
  notes?: string | null; undoneOn?: string | null; undoneBy?: string | null; undoReason?: string | null; createdBy?: string | null; lines: AssemblyLine[];
}
export type Kind = "MAKE" | "TAKE_APART";
export interface PlanLine { productId: number; productName: string; needed: number; available: number; shortBy: number; unitCost?: number | null; cost?: number | null; batchTracked: boolean; serialTracked: boolean }
export interface Plan {
  recipeId: number; productId: number; productName: string; quantity: number; onHand: number; canMake: number; lines: PlanLine[]; materialCost?: number | null; labourCost: number;
  otherCost: number; totalCost?: number | null; unitCost?: number | null; batchTracked: boolean; expiryTracked: boolean; serialTracked: boolean;
}

export type OrderStatus = "PLANNED" | "STARTED" | "DONE" | "CANCELLED";
export interface Elsewhere { warehouseId: number; warehouseName: string; free: number }
export interface OrderRow {
  id: number; number: string; status: OrderStatus; productId: number; productName: string; warehouseId: number; warehouseName: string; quantity: number; made: number; scrapped: number;
  dueOn?: string | null; late: boolean; wipCost: number; isShort: boolean;
}
export interface OrderComponent {
  productId: number; productName: string; planned: number; issued: number; issuedCost: number; remaining: number; free: number; shortBy: number; elsewhere: Elsewhere[]; serialTracked: boolean;
}
export interface OrderEvent {
  id: number; number: string; kind: "ISSUE" | "RECEIPT"; date: string; quantity: number; scrapQuantity?: number | null; scrapCost?: number | null; materialCost: number; unitCost?: number | null;
  batchNumber?: string | null; serialNumbers: string[]; undoneOn?: string | null; undoneBy?: string | null; undoReason?: string | null; lines: AssemblyLine[];
}
export interface OrderView {
  order: OrderRow; recipeId: number; notes?: string | null; closeReason?: string | null; plannedMaterial?: number | null; plannedLabour: number; plannedOther: number; actualMaterial: number;
  actualLabour: number; actualOther: number; scrapCost: number; writtenOff: number; goodsCost: number; batchTracked: boolean; expiryTracked: boolean; serialTracked: boolean;
  components: OrderComponent[]; events: OrderEvent[];
}
export interface Shortage {
  productId: number; productName: string; warehouseId: number; warehouseName: string; needed: number; free: number; shortBy: number; orders: string[]; elsewhere: Elsewhere[];
}
export interface KitAvailable { productId: number; productName: string; quantity: number; available: number; warehouse: { id: number; name: string } }
export interface CostNode {
  productId: number; productName: string; quantity: number; stockCost?: number | null; recipeCost?: number | null; labourAndOther: number; hasRecipe: boolean; components: CostNode[];
}
export interface ProductRow {
  id?: number; productId: number; productName: string; made: number; takenApart: number; scrapped: number; materialCost: number; labourCost: number; otherCost: number; totalCost: number;
  unitCost?: number | null; recipeCost?: number | null; lossCost: number;
}
export interface KitRow { id?: number; productId: number; productName: string; sold: number; returned: number; cost: number; unitCost?: number | null; recipeCost?: number | null }
export interface UsedRow { id?: number; productId: number; productName: string; used: number; cost: number }
export interface ProductionReportData { from: string; to: string; products: ProductRow[]; kits: KitRow[]; components: UsedRow[]; inProduction: number }

const AR: Record<string, string> = {
  "Kits & Assembly": "التجميع والأطقم",
  "Assemblies": "عمليات التجميع",
  "Recipes": "الوصفات",
  "Make or take apart": "صنع أو تفكيك",
  "Make": "صنع",
  "Take apart": "تفكيك",
  "Made": "صُنع",
  "Taken apart": "فُكّك",
  "Undone": "أُلغي",
  "Undo": "تراجع",
  "Why is it undone?": "لماذا يُلغى؟",
  "The components go back into stock and what was made leaves it, at today's date.": "تعود المكونات إلى المخزون ويخرج ما صُنع منه بتاريخ اليوم.",
  "The product goes back into stock and its components leave it, at today's date.": "يعود المنتج إلى المخزون وتخرج مكوناته منه بتاريخ اليوم.",
  "Nothing has been made yet.": "لم يُصنع شيء بعد.",
  "No recipes yet. Add one to make a product from its components.": "لا توجد وصفات بعد. أضف وصفة لصنع منتج من مكوناته.",
  "Add recipe": "إضافة وصفة",
  "Recipe": "الوصفة",
  "Change recipe": "تغيير الوصفة",
  "Recipe makes": "تصنع الوصفة",
  "Version": "الإصدار",
  "Components": "المكونات",
  "Component": "المكوّن",
  "Add component": "إضافة مكوّن",
  "Quantity": "الكمية",
  "Waste %": "الهدر %",
  "Labour cost": "تكلفة العمالة",
  "Other cost": "تكلفة أخرى",
  "Labour and other cost": "العمالة وتكاليف أخرى",
  "For the whole recipe": "للوصفة كلها",
  "Material cost": "تكلفة المواد",
  "Total cost": "التكلفة الإجمالية",
  "Cost of one": "تكلفة الواحد",
  "By recipe": "حسب الوصفة",
  "Used": "المستخدم",
  "Comes back": "يعود",
  "Free": "متاح",
  "Short by": "ناقص",
  "Can make": "يمكن صنع",
  "In stock": "في المخزون",
  "Warehouse": "المستودع",
  "Date": "التاريخ",
  "Number": "الرقم",
  "Product": "المنتج",
  "Batch number": "رقم الدفعة",
  "Empty = the assembly number": "فارغ = رقم التجميع",
  "Expiry date": "تاريخ الانتهاء",
  "Serial numbers, one a line": "الأرقام التسلسلية، رقم في كل سطر",
  "Serial numbers of what is made": "الأرقام التسلسلية لما يُصنع",
  "Serial numbers of what is taken apart": "الأرقام التسلسلية لما يُفكَّك",
  "Notes": "ملاحظات",
  "Post": "ترحيل",
  "Saved": "تم الحفظ",
  "Posted": "تم الترحيل",
  "Could not load": "تعذر التحميل",
  "Could not save": "تعذر الحفظ",
  "Choose the product": "اختر المنتج",
  "Choose the recipe and the warehouse": "اختر الوصفة والمستودع",
  "Enter the quantity": "أدخل الكمية",
  "Not enough components in this warehouse.": "المكونات غير كافية في هذا المستودع.",
  "A component has no cost yet, so it can't be used.": "لا تكلفة بعد لأحد المكونات، فلا يمكن استخدامه.",
  "Nothing was made with it yet: it changes in place.": "لم يُصنع بها شيء بعد: تتغيّر كما هي.",
  "Once something was made with a recipe, a change becomes its next version.": "بعد الصنع بوصفة، يصبح أي تغيير إصدارها التالي.",
  "Remove the recipe?": "إزالة الوصفة؟",
  "What was made with it stays.": "يبقى ما صُنع بها.",
  "Reason": "السبب",
  "Details": "التفاصيل",
  "Production orders": "أوامر الإنتاج",
  "Report": "تقرير",
  "Cost": "التكلفة",
  "Kit": "الطقم",
  "Kits free": "أطقم متاحة",
  "Sold as a kit": "يُباع كطقم",
  "Sold as kits": "ما بيع كأطقم",
  "Sold as a kit: one line, its components are reserved and dispatched": "يُباع كطقم: سطر واحد، وتُحجز مكوناته وتُشحن",
  "The kit has no stock of its own and is not made. Its price is the product's own price. Products with serial numbers can't be in it.": "ليس للطقم مخزون خاص ولا يُصنع، وسعره سعر المنتج نفسه. ولا تدخل فيه منتجات ذات أرقام تسلسلية.",
  "Average cost in stock": "متوسط التكلفة في المخزون",
  "Cost of one by recipe": "تكلفة الواحد حسب الوصفة",
  "For one unit, waste included, from the lowest level up. What has no recipe counts at its average cost in stock.": "لوحدة واحدة شاملة الهدر، من أدنى مستوى صعودًا. وما لا وصفة له يُحسب بمتوسط تكلفته في المخزون.",
  "By recipe today": "حسب الوصفة اليوم",
  "Scrap and write-offs": "التالف والمشطوب",
  "Made and taken apart": "ما صُنع وما فُكّك",
  "Components used": "المكونات المستخدمة",
  "Sold": "مبيع",
  "Returned": "مرتجع",
  "From": "من",
  "To": "إلى",
  "Nothing in this period.": "لا شيء في هذه الفترة.",
  "Postings undone aren't counted. By recipe today: from the lowest level up, at today's average costs.": "لا تُحسب الترحيلات الملغاة. حسب الوصفة اليوم: من أدنى مستوى صعودًا بمتوسط تكاليف اليوم.",
  "New order": "أمر جديد",
  "Change order": "تغيير الأمر",
  "No production orders yet.": "لا توجد أوامر إنتاج بعد.",
  "Planned": "مخطط",
  "Started": "بدأ",
  "Done": "منجز",
  "Cancelled": "ملغى",
  "Start": "بدء",
  "Made of planned": "المصنوع من المخطط",
  "Scrapped": "تالف",
  "Scrap": "التالف",
  "Due": "الاستحقاق",
  "In production": "قيد التصنيع",
  "Components short": "مكونات ناقصة",
  "Free elsewhere": "متاح في مستودعات أخرى",
  "Still needed": "لا يزال مطلوبًا",
  "Issued": "مصروف",
  "Issued cost": "تكلفة المصروف",
  "Issue": "صرف",
  "Issue components": "صرف المكونات",
  "Components issued": "صُرفت المكونات",
  "Record made": "تسجيل المصنوع",
  "Close short": "إغلاق قبل الاكتمال",
  "Cancel order": "إلغاء الأمر",
  "Order cost": "تكلفة الأمر",
  "Actual": "فعلي",
  "Difference": "الفرق",
  "Into goods": "دخل في البضائع",
  "Written off at close": "شُطب عند الإغلاق",
  "Planned is for the whole order, actual is what was booked so far.": "المخطط للأمر كله، والفعلي ما سُجّل حتى الآن.",
  "What all open orders together still need, against what is free in their warehouse.": "ما تحتاجه كل الأوامر المفتوحة معًا مقابل المتاح في مستودعها.",
  "Orders": "الأوامر",
  "Left to make": "المتبقي للصنع",
  "Empty = the order number": "فارغ = رقم الأمر",
  "First issue what the recipe still needs for these units": "اصرف أولًا ما تحتاجه الوصفة لهذه الوحدات",
  "Scrapped units take their share of the components; it is booked as a loss.": "تأخذ الوحدات التالفة حصتها من المكونات وتُقيَّد خسارة.",
  "The components go back into stock, at today's date.": "تعود المكونات إلى المخزون بتاريخ اليوم.",
  "What was made leaves stock and its cost goes back into the order, at today's date.": "يخرج ما صُنع من المخزون وتعود تكلفته إلى الأمر بتاريخ اليوم.",
  "Nothing more can be posted to it or undone. What is left in production is written off as a loss; undo issues first to bring components back.": "لا يمكن بعدها الترحيل إليه أو التراجع. يُشطب ما بقي قيد التصنيع كخسارة؛ تراجع عن الصرف أولًا لإعادة المكونات.",
  "Nothing was issued or made yet.": "لم يُصرف شيء ولم يُصنع شيء بعد.",
  "Batch components are used first-expiring first.": "تُستخدم دفعات المكونات الأقرب انتهاءً أولًا.",
};
export const ta = (text: string) => (language() === "ar" && AR[text]) || t(text);
