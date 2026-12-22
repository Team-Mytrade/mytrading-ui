// Fuel and CO2 (LEAD-17 steps 2 and 3): shapes of delivery-service Co2Service, shared by the Fuel and CO2 report, the yearly
// CO2 statement, the CO2 column of Delivery Cost, the run's CO2 on Delivery Runs and the factors on the Fuel page. English wording is the key; the Arabic is
// here so the shared dictionary stays untouched.
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { language, t } from "../../../i18n/i18n";
import { Period, num } from "./reportKit";

export const CO2_API = "/v1/api/delivery/reports/co2";
export const CO2_FACTORS_API = "/v1/api/delivery/fuel/co2-factors";

export type Co2Unit = "L" | "KG" | "KWH";
/** How a vehicle's use per 100 km was found, or why a trip has no fuel or CO2. */
export type Co2Basis = "REAL" | "REAL_FEW" | "EXPECTED" | "NO_USE" | "NO_FUEL_TYPE" | "NO_GPS_KM" | "NO_FACTOR";

export interface Co2Factor {
  fuelType: string;
  unit: Co2Unit;
  /** null: no figure (electric until the company enters its grid's) */
  kgPerUnit: number | null;
  source: string | null;
  year: number | null;
  /** The company's own figure; otherwise the built-in one */
  own: boolean;
  changedAt: string | null;
  changedBy: string | null;
}

export interface Co2Row {
  key: string;
  label: string;
  trips: number;
  km: number;
  fuel: Partial<Record<Co2Unit, number>>;
  /** null: none of its trips could be worked out */
  kgCo2: number | null;
  deliveries: number;
  kgPerDelivery: number | null;
  kgPerKm: number | null;
  // Vehicles only
  fuelType?: string | null;
  basis?: Co2Basis | null;
  per100Km?: number | null;
}

export interface Co2NotCounted {
  reason: Co2Basis;
  trips: number;
  km: number;
  vehicles: string[];
}

/** Deliveries that ended without a trip here, so without CO2: by the transporter on the order (null: none on it). */
export interface Co2WithoutTrip {
  transporter: string | null;
  deliveries: number;
}

export interface Co2Report {  from: string;
  to: string;
  summary: { trips: number; km: number; countedTrips: number; countedKm: number; fuel: Partial<Record<Co2Unit, number>>; kgCo2: number; deliveries: number;
    kgPerDelivery: number | null; kgPerKm: number | null };
  vehicles: Co2Row[];
  drivers: Co2Row[];
  routes: Co2Row[];
  customers: Co2Row[];
  months: Co2Row[];
  notCounted: Co2NotCounted[];
  withoutTrip: Co2WithoutTrip[];
  factors: Co2Factor[];
}

/** Twelve months, or the part of them so far. measuredKm: the part of the counted km worked out from real use. */
export interface Co2Year {
  from: string;
  to: string;
  firstTrip: string | null;
  summary: Co2Report["summary"];
  measuredKm: number;
  fuels: { fuelType: string; unit: Co2Unit; fuel: number; km: number; kgCo2: number | null; factor: number | null }[];
  notCounted: Co2NotCounted[];
  withoutTrip: Co2WithoutTrip[];
}

/** The yearly CO2 statement (step 3), for the company or one customer. before: null when nothing was recorded then. */
export interface Co2StatementData {
  from: string;
  to: string;
  soFar: boolean;
  customerId: number | null;
  customerName: string | null;
  year: Co2Year;
  before: Co2Year | null;
  months: { month: string; kgCo2: number | null; deliveries: number; kgCo2Before: number | null; deliveriesBefore: number }[];
  factors: Co2Factor[];
  customers: { id: number; name: string }[];
}
export interface Co2Share {
  deliveryOrderId: number;
  number: string | null;
  status: string | null;
  customerId: number | null;
  customerName: string | null;
  routeId: number | null;
  routeName: string | null;
  km: number;
  fuel: number | null;
  kgCo2: number | null;
}

export interface Co2Trip {
  tripId: number | null;
  vehicleId: number;
  vehiclePlate: string;
  driver: string | null;
  startedAt: string | null;
  km: number;
  fuelType: string | null;
  unit: Co2Unit;
  basis: Co2Basis;
  per100Km: number | null;
  fuel: number | null;
  kgCo2: number | null;
  factor: number | null;
  runId: number | null;
  sharedBy: "KM" | "EQUAL" | "NONE";
  shares: Co2Share[];
}

export interface RunCo2 {
  runId: number;
  runDate: string;
  vehiclePlate: string;
  status: string;
  planned: boolean;
  trip: Co2Trip | null;
  note: string | null;
}

/** The period's fuel and CO2 report; error is the service's message. */
export const useCo2Report = (period: Period) => {
  const [report, setReport] = useState<Co2Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!period.from || !period.to) return;
    setLoading(true);
    setError(null);
    try {
      const { data } = await axios.get<Co2Report>(CO2_API, { params: { from: period.from, to: period.to }, skipSessionExpiredHandling: true } as object);
      setReport(data);
    } catch (err) {
      setReport(null);
      const e = err as { response?: { data?: { message?: string } } };
      setError(co2Error(e?.response?.data?.message) ?? tc("Could not load the fuel and CO2"));
    } finally {
      setLoading(false);
    }
  }, [period.from, period.to]);

  useEffect(() => {
    load();
  }, [load]);

  return { report, loading, error, reload: load };
};

/** The service's message without the field name in front ("to: Choose …"), translated when it is one of its fixed texts. */
export const co2Error = (message?: string | null) => (message ? tc(message.replace(/^[a-zA-Z]+: /, "")) : null);

export const unitText = (unit: string) => tc(unit === "KG" ? "kg" : unit === "KWH" ? "kWh" : "L");

/** "1,240 L + 85 kg"; "—" when nothing. */
export const fuelText = (fuel?: Partial<Record<string, number>> | null) =>
  Object.entries(fuel ?? {})
    .filter(([, n]) => num(n) > 0)
    .map(([unit, n]) => `${num(n).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${unitText(unit)}`)
    .join(" + ") || "—";

/** kg below a tonne, tonnes from there. */
export const co2Text = (kg?: number | null) => {
  if (kg == null) return "—";
  const n = num(kg);
  return n >= 1000
    ? `${(n / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${tc("t CO2")}`
    : `${n.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${tc("kg CO2")}`;
};

/** "Express Logistics (12), no transporter on the order (3)" */
export const withoutTripText = (list: Co2WithoutTrip[]) =>
  list.map((w) => `${w.transporter ?? tc("no transporter on the order")} (${w.deliveries})`).join(language() === "ar" ? "، " : ", ");
export const withoutTripCount = (list?: Co2WithoutTrip[] | null) => (list ?? []).reduce((n, w) => n + w.deliveries, 0);

export const kmText = (km: number) => `${num(km).toLocaleString(undefined, { maximumFractionDigits: 1 })} ${tc("km")}`;

const BASIS: Record<Co2Basis, string> = {
  REAL: "Real use (three or more full tanks)",
  REAL_FEW: "Real use from fewer than three full tanks",
  EXPECTED: "Expected use set on the vehicle (fewer than three full tanks measured)",
  NO_USE: "No use known: set the expected use on the vehicle or enter full tanks",
  NO_FUEL_TYPE: "No fuel type on the vehicle",
  NO_GPS_KM: "No GPS km: Driver Mode was off",
  NO_FACTOR: "No CO2 factor for its fuel: enter one on the Fuel page",
};
export const basisText = (basis?: Co2Basis | null) => (basis ? tc(BASIS[basis] ?? basis) : "—");
// For a table cell; the sentence above goes in the title and the list of trips left out
const BASIS_SHORT: Record<Co2Basis, string> = {
  REAL: "Real use",
  REAL_FEW: "Real use, under 3 full tanks",
  EXPECTED: "Expected use, under 3 full tanks",
  NO_USE: "No use known",
  NO_FUEL_TYPE: "No fuel type",
  NO_GPS_KM: "No GPS km",
  NO_FACTOR: "No CO2 factor",
};
export const basisShort = (basis?: Co2Basis | null) => (basis ? tc(BASIS_SHORT[basis] ?? basis) : "—");

const FUEL_LABEL: Record<string, string> = { DIESEL: "Diesel", PETROL: "Petrol", CNG: "CNG (natural gas)", HYBRID: "Hybrid", ELECTRIC: "Electric" };
export const fuelTypeText = (type?: string | null) => (type ? tc(FUEL_LABEL[type] ?? type) : "—");

// The service's own labels for "none" are translated; plates, names, routes and months are not
const OWN_LABELS = ["Not recorded", "No route", "No customer", "No delivery on the trip"];
export const co2Label = (label: string) => (OWN_LABELS.includes(label) ? tc(label) : label === "-" ? tc("No date") : label);

const AR: Record<string, string> = {
  "Fuel and CO2": "الوقود وثاني أكسيد الكربون",
  "Fuel and CO2 per vehicle, driver, route, customer and month, from the GPS km of each trip.":
    "الوقود وثاني أكسيد الكربون لكل مركبة وسائق ومسار وعميل وشهر، من كيلومترات GPS لكل رحلة.",
  "Fuel and CO2 of the run": "وقود الجولة وثاني أكسيد الكربون",
  "By vehicle": "حسب المركبة",
  "By driver": "حسب السائق",
  "By route": "حسب المسار",
  "By customer": "حسب العميل",
  "By month": "حسب الشهر",
  By: "حسب",
  Vehicle: "المركبة",
  Driver: "السائق",
  Route: "المسار",
  Customer: "العميل",
  Month: "الشهر",
  Trips: "الرحلات",
  Distance: "المسافة",
  Deliveries: "التوصيلات",
  Fuel: "الوقود",
  CO2: "ثاني أكسيد الكربون",
  "CO2 (kg)": "ثاني أكسيد الكربون (كجم)",
  "CO2 / delivery": "ثاني أكسيد الكربون / توصيلة",
  "CO2 / km": "ثاني أكسيد الكربون / كم",
  "kg CO2 / delivery": "كجم ثاني أكسيد الكربون / توصيلة",
  "kg CO2 / km": "كجم ثاني أكسيد الكربون / كم",
  "Fuel type": "نوع الوقود",
  "Use / 100 km": "الاستهلاك / 100 كم",
  "Worked out from": "محسوب من",
  Total: "الإجمالي",
  km: "كم",
  Km: "كم",
  L: "لتر",
  kg: "كجم",
  kWh: "ك.و.س",
  "kg CO2": "كجم CO2",
  "t CO2": "طن CO2",
  "{n} of {m} trips": "{n} من {m} رحلة",
  "Fuel used": "الوقود المستهلك",
  "Trips with CO2": "رحلات محسوبة",
  "Most CO2 by vehicle": "الأكثر انبعاثًا حسب المركبة",
  "Most CO2 by driver": "الأكثر انبعاثًا حسب السائق",
  "Most CO2 by route": "الأكثر انبعاثًا حسب المسار",
  "Most CO2 by customer": "الأكثر انبعاثًا حسب العميل",
  "CO2 by month": "ثاني أكسيد الكربون حسب الشهر",
  "Nothing in this period": "لا شيء في هذه الفترة",
  "Loading…": "جارٍ التحميل…",
  "Not recorded": "غير مسجل",
  "No route": "بلا مسار",
  "No customer": "بلا عميل",
  "No delivery on the trip": "رحلة بلا توصيل",
  "No date": "بلا تاريخ",
  "Not counted": "غير محتسبة",
  "{n} trip(s), {km}": "{n} رحلة، {km}",
  "Could not load the fuel and CO2": "تعذّر تحميل الوقود وثاني أكسيد الكربون",
  "Real use (three or more full tanks)": "الاستهلاك الفعلي (ثلاثة خزانات ممتلئة أو أكثر)",
  "Real use from fewer than three full tanks": "استهلاك فعلي من أقل من ثلاثة خزانات ممتلئة",
  "Expected use set on the vehicle (fewer than three full tanks measured)": "الاستهلاك المتوقع المحدد على المركبة (قيس أقل من ثلاثة خزانات ممتلئة)",
  "No use known: set the expected use on the vehicle or enter full tanks": "الاستهلاك غير معروف: حدد الاستهلاك المتوقع على المركبة أو أدخل خزانات ممتلئة",
  "No fuel type on the vehicle": "لا نوع وقود على المركبة",
  "No GPS km: Driver Mode was off": "لا كيلومترات GPS: كان وضع السائق مغلقًا",
  "No CO2 factor for its fuel: enter one on the Fuel page": "لا معامل CO2 لوقودها: أدخله في صفحة الوقود",
  "Real use": "الاستهلاك الفعلي",
  "Real use, under 3 full tanks": "فعلي، أقل من 3 خزانات ممتلئة",
  "Expected use, under 3 full tanks": "متوقع، أقل من 3 خزانات ممتلئة",
  "No use known": "الاستهلاك غير معروف",
  "No fuel type": "بلا نوع وقود",
  "No GPS km": "بلا كيلومترات GPS",
  "No CO2 factor": "بلا معامل CO2",
  "These trips are left out of the CO2 and are never guessed:": "هذه الرحلات مستبعدة من ثاني أكسيد الكربون ولا تُقدَّر أبدًا:",
  "Estimates: the GPS km of each trip × the vehicle's fuel use per 100 km × the CO2 factor of its fuel. Burning the fuel only (tank to wheel). Trips driven with Driver Mode only: deliveries by transporters, or without a trip, are not included.":
    "تقديرات: كيلومترات GPS لكل رحلة × استهلاك المركبة لكل 100 كم × معامل CO2 لوقودها. احتراق الوقود فقط (من الخزان إلى العجلة). رحلات «وضع السائق» فقط: لا تشمل توصيلات شركات النقل ولا التوصيلات بلا رحلة.",
  "A trip's total is shared over its run's deliveries by the km to each stop; without a run, or without map pins, equally over the deliveries made while it was on the road.":
    "يُوزَّع إجمالي الرحلة على توصيلات جولتها حسب الكيلومترات إلى كل محطة؛ ودون جولة أو دون دبابيس خريطة يُوزَّع بالتساوي على التوصيلات التي تمت أثناء الرحلة.",
  "CO2 factors used": "معاملات CO2 المستخدمة",
  "Change them on the Fuel page.": "غيّرها في صفحة الوقود.",
  "{kg} kg CO2 per {unit}": "{kg} كجم CO2 لكل {unit}",
  "No factor": "لا معامل",
  "Company's own": "خاص بالشركة",
  "Built in": "مدمج",
  Diesel: "ديزل",
  Petrol: "بنزين",
  "CNG (natural gas)": "غاز طبيعي مضغوط",
  Hybrid: "هجين",
  Electric: "كهربائية",
  // The run
  "Worked out from the GPS km": "محسوب من كيلومترات GPS",
  Planned: "مخطط",
  "Shared by the km to each stop": "موزعة حسب الكيلومترات إلى كل محطة",
  "Shared equally": "موزعة بالتساوي",
  "Delivery order": "أمر التوصيل",
  "The trip has no GPS km (Driver Mode was off), so its fuel and CO2 can't be worked out.":
    "لا كيلومترات GPS للرحلة (كان وضع السائق مغلقًا)، فلا يمكن حساب وقودها وثاني أكسيد الكربون.",
  "The trip also drove other runs that day: its total is shared over all their stops.":
    "قطعت الرحلة جولات أخرى في اليوم نفسه: يُوزَّع إجماليها على كل محطاتها.",
  "Not driven yet, and the run has no planned km (its stops have no map pins).":
    "لم تُقطع بعد، ولا كيلومترات مخططة للجولة (محطاتها بلا دبابيس خريطة).",
  "Planned: worked out from the run's planned km. It changes to the GPS km once the run is driven.":
    "مخطط: محسوب من الكيلومترات المخططة للجولة. ويتحول إلى كيلومترات GPS بعد قطع الجولة.",
  "{per100} {unit} / 100 km × {km} = {fuel} {unit}": "{per100} {unit} / 100 كم × {km} = {fuel} {unit}",
  "An estimate. See the Fuel and CO2 report for the period.": "تقدير. راجع تقرير الوقود وثاني أكسيد الكربون للفترة.",
  // Deliveries without a trip
  "no transporter on the order": "بلا شركة نقل على الأمر",
  "{n} deliveries have no recorded trip, so no CO2 here: {list}": "{n} توصيلة بلا رحلة مسجلة، فلا ثاني أكسيد كربون لها هنا: {list}",
  // The yearly statement
  "CO2 Statement": "بيان ثاني أكسيد الكربون",
  "Yearly CO2 statement": "البيان السنوي لثاني أكسيد الكربون",
  "Financial year": "السنة المالية",
  "Calendar year": "السنة الميلادية",
  "Whole company": "الشركة كلها",
  "Key figures": "الأرقام الرئيسية",
  "This year": "هذه السنة",
  "This year so far": "هذه السنة حتى الآن",
  "Year before": "السنة السابقة",
  "{percent} against the year before": "{percent} مقارنة بالسنة السابقة",
  Change: "التغيّر",
  "Total CO2": "إجمالي ثاني أكسيد الكربون",
  "Fuel used ({unit})": "الوقود المستهلك ({unit})",
  "Distance (km)": "المسافة (كم)",
  "Fuels and factors": "أنواع الوقود والمعاملات",
  "Factor (kg CO2 per unit)": "المعامل (كجم CO2 لكل وحدة)",
  "Where the factor comes from": "مصدر المعامل",
  "What the figures cover": "ما تشمله الأرقام",
  Method: "الطريقة",
  "{from} to {to}": "من {from} إلى {to}",
  "The year isn't over: it is compared with the same days a year earlier.": "السنة لم تكتمل: تُقارن بالأيام نفسها قبل سنة.",
  "The year isn't over.": "السنة لم تكتمل.",
  "There is nothing to compare with: no trip or delivery was recorded in the year before.": "لا شيء للمقارنة: لم تُسجَّل رحلة أو توصيلة في السنة السابقة.",
  "The year before has trips only from {date}, so the totals are not compared: compare the figures per delivery and per km.":
    "رحلات السنة السابقة مسجلة من {date} فقط، فلا تُقارن الإجماليات: قارن الأرقام لكل توصيلة ولكل كم.",
  "Trips are recorded only from {date} in this year.": "الرحلات مسجلة من {date} فقط في هذه السنة.",
  "{n} of {m} trips are counted.": "احتُسبت {n} من {m} رحلة.",
  "Left out: {n} trip(s), {km}. {reason}": "مستبعدة: {n} رحلة، {km}. {reason}",
  "{percent}% of the counted km use the vehicles' real use, measured from full tank to full tank; the rest use the expected use set on the vehicle or fewer than three full tanks.":
    "{percent}% من الكيلومترات المحتسبة بالاستهلاك الفعلي للمركبات، المقيس من خزان ممتلئ إلى خزان ممتلئ؛ والباقي بالاستهلاك المتوقع المحدد على المركبة أو بأقل من ثلاثة خزانات ممتلئة.",
  "Both years use the same CO2 factors, so a change comes from the driving and the vehicles, not from the factors.":
    "تستخدم السنتان معاملات CO2 نفسها، فأي تغيّر سببه القيادة والمركبات لا المعاملات.",
  "Only this customer's part of each trip is counted.": "يُحتسب نصيب هذا العميل فقط من كل رحلة.",
  "An estimate for information, not a certified or audited carbon footprint.": "تقدير للعلم، وليس بصمة كربونية معتمدة أو مدققة.",
  "No trips recorded in this year": "لا رحلات مسجلة في هذه السنة",
  "Could not load the CO2 statement": "تعذّر تحميل بيان ثاني أكسيد الكربون",
  "The statement could not be made": "تعذّر إنشاء البيان",
  "Page {n} of {m}": "صفحة {n} من {m}",
  "See the Fuel and CO2 report for one period, by vehicle, driver and route.": "راجع تقرير الوقود وثاني أكسيد الكربون لفترة واحدة، حسب المركبة والسائق والمسار.",
  // The factors
  "CO2 factors": "معاملات CO2",
  "The kg of CO2 that burning one litre, kg or kWh gives. The built-in figures are from the US EPA GHG Emission Factors Hub 2025 (burning only). Use your own if your country or auditor gives another.":
    "كجم CO2 الناتجة عن حرق لتر أو كجم أو ك.و.س واحد. الأرقام المدمجة من مركز معاملات انبعاثات غازات الدفيئة لوكالة حماية البيئة الأمريكية 2025 (الاحتراق فقط). استخدم أرقامك إن أعطت دولتك أو مدققك غيرها.",
  "Electric has no built-in figure: a kWh's CO2 depends on how your country's grid makes electricity. In India the CEA's CO2 Baseline Database gives the grid average (about 0.73 kg per kWh for 2023-24); elsewhere ask your electricity company or grid authority.":
    "لا رقم مدمج للكهرباء: يعتمد CO2 للكيلوواط ساعة على طريقة توليد شبكة دولتك للكهرباء. في الهند تعطي قاعدة بيانات خط الأساس لـCEA متوسط الشبكة (نحو 0.73 كجم لكل ك.و.س لعام 2023-24)؛ وفي غيرها اسأل شركة الكهرباء أو هيئة الشبكة.",
  "kg CO2 per unit": "كجم CO2 لكل وحدة",
  // The built-in factors' sources (Co2Service.DEFAULTS); a company's own source is shown as typed
  "US EPA GHG Emission Factors Hub 2025, Table 2: 10.21 kg CO2 a US gallon of diesel (3.785 litres), burning only":
    "مركز معاملات انبعاثات غازات الدفيئة لوكالة حماية البيئة الأمريكية US EPA 2025، الجدول 2: 10.21 كجم CO2 لكل جالون أمريكي من الديزل (3.785 لتر)، الاحتراق فقط",
  "US EPA GHG Emission Factors Hub 2025, Table 2: 8.78 kg CO2 a US gallon of motor gasoline (3.785 litres), burning only":
    "مركز معاملات انبعاثات غازات الدفيئة لوكالة حماية البيئة الأمريكية US EPA 2025، الجدول 2: 8.78 كجم CO2 لكل جالون أمريكي من بنزين السيارات (3.785 لتر)، الاحتراق فقط",
  "The petrol factor: a hybrid burns petrol": "معامل البنزين: المركبة الهجينة تحرق البنزين",
  "Methane burnt fully: 44.01 kg CO2 for 16.04 kg (CNG is mostly methane)": "احتراق الميثان الكامل: 44.01 كجم CO2 لكل 16.04 كجم (الغاز الطبيعي المضغوط ميثان في معظمه)",
  Source: "المصدر",
  Year: "السنة",
  "Changed by {name}": "غيّره {name}",
  "Change the factor": "تغيير المعامل",
  "Use the built-in one": "استخدام المدمج",
  "Factor for {fuel}": "معامل {fuel}",
  "kg of CO2 for one {unit}": "كجم CO2 لكل {unit}",
  "Where the figure comes from": "مصدر الرقم",
  "The year it is for": "السنة التي يخصها",
  "Factor saved": "حُفظ المعامل",
  "Back to the built-in factor": "عاد إلى المعامل المدمج",
  "Could not save the factor": "تعذّر حفظ المعامل",
  "Could not load the CO2 factors": "تعذّر تحميل معاملات CO2",
  "Use the built-in {fuel} factor again?": "استخدام معامل {fuel} المدمج مجددًا؟",
  "Reports from now on use the built-in figure. Your own figure is deleted.": "تستخدم التقارير الرقم المدمج من الآن. ويُحذف رقمك.",
  "Enter a number": "أدخل رقمًا",
  // The service's checks
  "Choose the year": "اختر السنة",
  "This year hasn't started yet": "لم تبدأ هذه السنة بعد",
  "Choose the period": "اختر الفترة",
  "The end of the period is before its start": "نهاية الفترة قبل بدايتها",
  "Choose a period of at most a year": "اختر فترة لا تزيد على سنة",
  "Say where the figure comes from": "اذكر مصدر الرقم",
  "Enter the year the figure is for": "أدخل السنة التي يخصها الرقم",
  "This is far more than any fuel gives": "هذا أكثر بكثير مما يعطيه أي وقود",
  "Enter the kg of CO2 for one litre": "أدخل كجم CO2 للتر واحد",
  "Enter the kg of CO2 for one kg": "أدخل كجم CO2 لكجم واحد",
  "Enter the kg of CO2 for one kWh": "أدخل كجم CO2 لكيلوواط ساعة واحد",
};

/** The text in the screen language: this feature's Arabic first, then the shared dictionary. */
export const tc = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};
