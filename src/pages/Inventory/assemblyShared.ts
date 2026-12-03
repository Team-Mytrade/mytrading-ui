// Recipes and assemblies (INV-4, backlog 9.3.7): API, types and Arabic.
import { language, t } from "../../i18n/i18n";

export const PRODUCTION_API = "/v1/api/inventory/production";

export interface Component { productId: number; productName?: string | null; quantity: number; wastePercent: number }
export interface Recipe {
  id: number; productId: number; productName: string; version: number; active: boolean; quantityMade: number; labourCost: number; otherCost: number; notes?: string | null;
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
  "Batch components are used first-expiring first.": "تُستخدم دفعات المكونات الأقرب انتهاءً أولًا.",
};
export const ta = (text: string) => (language() === "ar" && AR[text]) || t(text);
