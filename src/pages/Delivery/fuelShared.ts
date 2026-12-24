// Vehicle fuel (LEAD-17 step 1): shapes of delivery-service FuelService, and the words shared by the Fuel page, the vehicle
// form and Driver Mode. English wording is the key; the Arabic is here so the shared dictionary stays untouched.
import axios from "axios";
import { formatDate, formatNumber, getRegional } from "../../company/format";
import { language, t } from "../../i18n/i18n";
import { DELIVERY_API, apiError } from "./deliveryShared";
import { shrinkPhoto } from "./proofOfDelivery";
import { DRIVER_API } from "./trackingApi";

export const FUEL_API = `${DELIVERY_API}/fuel`;
export const DRIVER_FUEL_API = `${DRIVER_API}/fuel`;

export type FuelUnit = "L" | "KG" | "KWH";
export type FuelType = "DIESEL" | "PETROL" | "CNG" | "HYBRID" | "ELECTRIC";
export const FUEL_TYPES: FuelType[] = ["DIESEL", "PETROL", "CNG", "HYBRID", "ELECTRIC"];

export interface FuelFlag {
  code: "ODOMETER_BACK" | "ODOMETER_JUMP" | "OVER_TANK" | "SAME_RECEIPT" | "GPS_FAR";
  accepted: boolean;
  previousOdometerKm: number | null;
  otherAt: string | null;
  otherPlate: string | null;
  odometerKm: number | null;
  gpsKm: number | null;
  tankSize: number | null;
}

export interface FuelEntry {
  id: number;
  vehicleId: number;
  vehiclePlate: string;
  filledAt: string;
  quantity: number;
  unit: FuelUnit;
  amount: number | null;
  odometerKm: number | null;
  fullTank: boolean;
  fuelType: FuelType | null;
  station: string | null;
  receiptNumber: string | null;
  note: string | null;
  source: "DRIVER" | "OFFICE";
  driverName: string | null;
  hasPhoto: boolean;
  flags: FuelFlag[];
  toCheck: boolean;
  checkedAt: string | null;
  checkedBy: string | null;
  checkNote: string | null;
  // The full tank this entry closed, when it could be measured
  tankKm: number | null;
  tankPer100Km: number | null;
}

/** The last two full tanks against the vehicle's usual (step 3); over from 20% more. null: too few tanks, or none lately. */
export interface OverUse {
  usualPer100Km: number;
  usualTanks: number;
  recentPer100Km: number;
  recentTanks: number;
  recentKm: number;
  recentFrom: string;
  recentTo: string;
  extra: number;
  percent: number;
  over: boolean;
}

export interface VehicleFuel {  vehicleId: number;
  vehiclePlate: string;
  model: string | null;
  fuelType: FuelType | null;
  unit: FuelUnit;
  tankSize: number | null;
  expectedPer100Km: number | null;
  entries: number;
  quantity: number;
  amount: number;
  odometerKm: number | null;
  consumption: { tanks: number; km: number; quantity: number; per100Km: number; enough: boolean } | null;
  overUse: OverUse | null;
}

export interface FuelBoard {
  from: string;
  to: string;
  entries: FuelEntry[];
  vehicles: VehicleFuel[];
  toCheck: number;
  amount: number;
  quantities: Partial<Record<FuelUnit, number>>;
}

export interface DriverFuel {
  vehicleId: number;
  vehiclePlate: string;
  unit: FuelUnit;
  lastOdometerKm: number | null;
  entries: FuelEntry[];
}

const AR: Record<string, string> = {
  Fuel: "الوقود",
  "What goes into each vehicle's tank, and what it really uses": "ما يدخل خزان كل مركبة، وما تستهلكه فعلًا",
  Diesel: "ديزل",
  Petrol: "بنزين",
  "CNG (natural gas)": "غاز طبيعي مضغوط",
  Hybrid: "هجين",
  Electric: "كهربائية",
  L: "لتر",
  kg: "كجم",
  kWh: "ك.و.س",
  "Fuel type": "نوع الوقود",
  "Tank size ({unit})": "سعة الخزان ({unit})",
  "Battery size ({unit})": "سعة البطارية ({unit})",
  "Expected use ({unit} per 100 km)": "الاستهلاك المتوقع ({unit} لكل 100 كم)",
  "The expected use stands in until three full tanks are measured.": "يُستخدم الاستهلاك المتوقع إلى أن تُقاس ثلاثة خزانات ممتلئة.",
  "Add fuel": "إضافة وقود",
  "Change the fuel entry": "تعديل قيد الوقود",
  "Filled at": "وقت التعبئة",
  "How much ({unit})": "الكمية ({unit})",
  "Amount paid ({currency})": "المبلغ المدفوع ({currency})",
  "Odometer (km)": "عداد المسافة (كم)",
  "Last reading: {km} km": "آخر قراءة: {km} كم",
  "This is lower than the last reading. Check it before you send.": "هذه أقل من آخر قراءة. تحقق منها قبل الإرسال.",
  "Full tank": "خزان ممتلئ",
  "Filled to the top": "عُبّئ حتى الامتلاء",
  "Real consumption is measured from one full tank to the next, so tick it when you fill up.":
    "يُقاس الاستهلاك الفعلي من خزان ممتلئ إلى الذي يليه، فعلّمه عند التعبئة الكاملة.",
  Station: "المحطة",
  "Receipt number": "رقم الإيصال",
  "Photo of the receipt": "صورة الإيصال",
  "A new photo replaces the one kept.": "تحل الصورة الجديدة محل المحفوظة.",
  "Choose a vehicle": "اختر مركبة",
  "Enter how much was filled": "أدخل الكمية المعبأة",
  "{field}: enter a number": "{field}: أدخل رقمًا",
  "Fuel saved": "حُفظ الوقود",
  "Fuel saved. The office will check it: {why}": "حُفظ الوقود. سيراجعه المكتب: {why}",
  "Could not save the fuel": "تعذّر حفظ الوقود",
  "Could not load the fuel": "تعذّر تحميل الوقود",
  "Send": "إرسال",
  "Sending…": "جارٍ الإرسال…",
  "Not sent. Check the connection and tap Send again: it is never saved twice.": "لم يُرسل. تحقق من الاتصال واضغط «إرسال» مجددًا: لن يُحفظ مرتين.",
  "Your last entries": "آخر ما أدخلته",
  "To check": "للمراجعة",
  "All vehicles": "كل المركبات",
  Filled: "المعبأ",
  "Amount paid": "المبلغ المدفوع",
  "Vehicles measured": "مركبات مقيسة",
  "{n} of {m}": "{n} من {m}",
  "What each vehicle uses": "ما تستهلكه كل مركبة",
  "Real use is all the fuel between full tanks over the odometer's kilometres, in the year up to the end of the period. Entries to check are left out.":
    "الاستهلاك الفعلي هو كل الوقود بين خزانات ممتلئة على كيلومترات العداد، خلال السنة المنتهية بنهاية الفترة. وتُستبعد القيود قيد المراجعة.",
  "Real use / 100 km": "الفعلي / 100 كم",
  Expected: "المتوقع",
  "Against expected": "مقارنة بالمتوقع",
  Odometer: "العداد",
  "{n} full tank(s), {km} km": "{n} خزان ممتلئ، {km} كم",
  "{n} more to rely on it": "يلزم {n} أخرى للاعتماد عليه",
  "{percent}% more than usual": "أكثر من المعتاد بنسبة {percent}%",
  "Its last {n} full tanks ({km} km) took {recent} {unit} per 100 km, against its usual {usual}: about {extra} {unit} more. Check the load, the tyres, the entries and the engine.":
    "استهلكت آخر {n} خزانات ممتلئة ({km} كم) {recent} {unit} لكل 100 كم، مقابل المعتاد {usual}: نحو {extra} {unit} أكثر. تحقق من الحمولة والإطارات والقيود والمحرك.",
  "No full tanks measured yet": "لم يُقس أي خزان ممتلئ بعد",
  "Set the fuel type": "حدد نوع الوقود",
  "Fuel entries": "قيود الوقود",
  "Last tank": "الخزان الأخير",
  "{km} km": "{km} كم",
  "No fuel entered in this period": "لا وقود مُدخلًا في هذه الفترة",
  "Nothing to check in this period": "لا شيء للمراجعة في هذه الفترة",
  Driver: "السائق",
  "By driver": "من السائق",
  "By office": "من المكتب",
  "Receipt photo": "صورة الإيصال",
  "Show the photo": "عرض الصورة",
  "It is right": "صحيح كما هو",
  "Keep this entry as it is?": "الإبقاء على هذا القيد كما هو؟",
  "It counts in the consumption from now on. Say why if it helps (a new odometer, a second tank).":
    "سيُحتسب في الاستهلاك من الآن. اذكر السبب إن أفاد (عداد جديد، خزان ثانٍ).",
  "Checked by {name}": "راجعه {name}",
  "Entry kept as it is": "أُبقي القيد كما هو",
  "Delete this fuel entry?": "حذف قيد الوقود هذا؟",
  "It and its photo are deleted for good.": "يُحذف هو وصورته نهائيًا.",
  "Fuel entry deleted": "حُذف قيد الوقود",
  "Could not delete the fuel entry": "تعذّر حذف قيد الوقود",
  "The odometer is lower than the {km} km read on {date}.": "العداد أقل من {km} كم المقروءة في {date}.",
  "{km} km since {date}: the odometer may have a digit too many.": "{km} كم منذ {date}: قد يكون في العداد رقم زائد.",
  "More than the tank holds ({size} {unit}).": "أكثر مما يتسع له الخزان ({size} {unit}).",
  "Looks like the same receipt as {plate} on {date}.": "يبدو الإيصال نفسه المُدخل للمركبة {plate} في {date}.",
  "{km} km on the odometer but {gps} km by GPS since {date}.": "{km} كم على العداد مقابل {gps} كم حسب GPS منذ {date}.",
  "Amounts are for information. Book the fuel bill in finance on the vehicle's cost centre as usual.":
    "المبالغ للعلم فقط. سجّل فاتورة الوقود في المالية على مركز تكلفة المركبة كالمعتاد.",
};

/** The text in the screen language: this feature's Arabic first, then the shared dictionary. */
export const tf = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const TYPE_LABEL: Record<FuelType, string> = { DIESEL: "Diesel", PETROL: "Petrol", CNG: "CNG (natural gas)", HYBRID: "Hybrid", ELECTRIC: "Electric" };
export const fuelTypeLabel = (type?: FuelType | null) => (type ? tf(TYPE_LABEL[type]) : "—");
export const unitOf = (type?: string | null): FuelUnit => (type === "CNG" ? "KG" : type === "ELECTRIC" ? "KWH" : "L");
export const unitLabel = (unit: FuelUnit) => tf(unit === "KG" ? "kg" : unit === "KWH" ? "kWh" : "L");

export const flagText = (flag: FuelFlag, unit: FuelUnit): string => {
  const date = formatDate(flag.otherAt);
  switch (flag.code) {
    case "ODOMETER_BACK":
      return tf("The odometer is lower than the {km} km read on {date}.", { km: formatNumber(flag.previousOdometerKm, 0), date });
    case "ODOMETER_JUMP":
      return tf("{km} km since {date}: the odometer may have a digit too many.", { km: formatNumber(flag.odometerKm, 0), date });
    case "OVER_TANK":
      return tf("More than the tank holds ({size} {unit}).", { size: formatNumber(flag.tankSize), unit: unitLabel(unit) });
    case "SAME_RECEIPT":
      return tf("Looks like the same receipt as {plate} on {date}.", { plate: flag.otherPlate ?? "", date });
    default:
      return tf("{km} km on the odometer but {gps} km by GPS since {date}.", {
        km: formatNumber(flag.odometerKm, 0), gps: formatNumber(flag.gpsKm, 0), date });
  }
};

/** What is wrong with an entry that no one has accepted yet. */
export const doubts = (entry: FuelEntry) => entry.flags.filter((f) => !f.accepted).map((f) => flagText(f, entry.unit));

/** A typed number: Arabic-Indic digits and thousands separators too. Empty gives null; anything unclear gives NaN. */
export const typedNumber = (text: string): number | null => {
  const plain = text.trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
  if (!plain) return null;
  if (/^\d+(\.\d+)?$/.test(plain)) return Number(plain);
  // 80,125 or 1,20,500; never 45,5, which could mean 45.5
  return /^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(plain) ? Number(plain.replace(/,/g, "")) : NaN;
};

/** Now in the company's time zone, as a datetime-local value. */
export const companyNow = (): string =>
  new Date().toLocaleString("sv-SE", { timeZone: getRegional().timeZone || undefined }).slice(0, 16).replace(" ", "T");

export interface FuelValues {
  vehicleId: number | null;
  // Empty: now, by the server's clock in the company's time zone
  filledAt?: string;
  quantity: number;
  amount: number | null;
  odometerKm: number | null;
  fullTank: boolean;
  station?: string;
  receiptNumber?: string;
  note?: string;
  driverName?: string;
  clientReference?: string;
}

/** The form as the server reads it; what is empty is left out. */
export const fuelForm = async (values: FuelValues, photo?: File | null): Promise<FormData> => {
  const form = new FormData();
  Object.entries(values).forEach(([key, value]) => {
    const text = value == null ? "" : String(value).trim();
    if (text) form.append(key, text);
  });
  if (photo) {
    const small = await shrinkPhoto(photo);
    form.append("photo", small, `receipt.${small.type === "image/png" ? "png" : small.type === "image/webp" ? "webp" : "jpg"}`);
  }
  return form;
};

/** The server's message without the field name in front ("quantity: Enter …"). */
export const fuelError = (err: unknown, fallback: string) => apiError(err, fallback).replace(/^[a-zA-Z]+: /, "");
export const noAnswer = (err: unknown) => axios.isAxiosError(err) && !err.response;
export const newReference = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
