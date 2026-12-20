/**
 * Spoken numbers and dates as values (backlog 10.19 LEAD-28 step 3), in English and Arabic as spoken in the Gulf:
 * "two fifty" → 250, "خمسة وعشرين" → 25, "بكرة", "الأحد الجاي". A whole phrase is read or it is refused (null): nothing
 * is guessed from half of it, and what was made of it is always shown to the person. No browser API here: checked by
 * scripts/check-spoken.cjs.
 */

/** One way of writing: Western digits, lower case, no vowel marks, أ/إ/آ as ا, ة as ه, ى as ي. */
const fold = (text: string): string => text
  .normalize("NFKD")
  .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, "")
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
  .replace(/٫/g, ".").replace(/٬/g, ",").replace(/،/g, " ")
  .replace(/ة/g, "ه").replace(/ى/g, "ي")
  .toLowerCase();

/* ================= Numbers ================= */

const pairs = (values: [number, string][]): Map<string, number> =>
  new Map(values.flatMap(([n, words]) => words.split(" ").map((w) => [fold(w), n] as [string, number])));

const EN_NUMBERS = pairs([
  [0, "zero nil"], [1, "one"], [2, "two"], [3, "three"], [4, "four"], [5, "five"], [6, "six"], [7, "seven"], [8, "eight"], [9, "nine"],
  [10, "ten"], [11, "eleven"], [12, "twelve"], [13, "thirteen"], [14, "fourteen"], [15, "fifteen"], [16, "sixteen"], [17, "seventeen"],
  [18, "eighteen"], [19, "nineteen"], [20, "twenty"], [30, "thirty"], [40, "forty fourty"], [50, "fifty"], [60, "sixty"], [70, "seventy"],
  [80, "eighty"], [90, "ninety"],
]);
const AR_NUMBERS = pairs([
  [0, "صفر"], [1, "واحد وحدة واحدة"], [2, "اثنين اثنان اثنتين ثنين ثنتين اتنين"], [3, "ثلاثة ثلاث تلاتة تلات"], [4, "أربعة أربع"], [5, "خمسة خمس"],
  [6, "ستة ست"], [7, "سبعة سبع"], [8, "ثمانية ثمان ثماني ثمانيه تمانية تمن"], [9, "تسعة تسع"], [10, "عشرة عشر"],
  [11, "احدعش حداشر"], [12, "اثنعش ثنعش اطنعش اتناشر"], [13, "ثلطعش ثلاثطعش ثلتعش تلتاشر"], [14, "أربعطعش أربعتعش أربعتاشر"],
  [15, "خمسطعش خمستعش خمستاشر"], [16, "ستطعش ستعش ستاشر"], [17, "سبعطعش سبعتعش سبعتاشر"], [18, "ثمنطعش ثمانطعش ثمنتعش تمنتاشر"],
  [19, "تسعطعش تسعتعش تسعتاشر"], [20, "عشرين عشرون"], [30, "ثلاثين ثلاثون تلاتين"], [40, "أربعين أربعون"], [50, "خمسين خمسون"],
  [60, "ستين ستون"], [70, "سبعين سبعون"], [80, "ثمانين ثمانون تمانين"], [90, "تسعين تسعون"],
]);
// Whole hundreds said as one word: added to, like "one hundred"
const AR_HUNDREDS = pairs([
  [200, "ميتين مئتين مئتان مائتين مائتان"], [300, "ثلاثمية ثلاثمئة ثلاثمائة ثلثمية تلتمية"], [400, "أربعمية أربعمئة أربعمائة ربعمية"],
  [500, "خمسمية خمسمئة خمسمائة"], [600, "ستمية ستمئة ستمائة"], [700, "سبعمية سبعمئة سبعمائة"], [800, "ثمانمية ثمانمئة ثمانمائة ثمنمية تمنمية"],
  [900, "تسعمية تسعمئة تسعمائة"],
]);
const HUNDRED = new Set(["hundred", "مية", "مئة", "مائة", "ميه"].map(fold));
const SCALES = pairs([
  [1e3, "thousand ألف آلاف الآف"], [1e5, "lakh lakhs lac لاك"], [1e6, "million مليون ملايين"], [1e7, "crore crores كرور"],
]);
const AR_TWO_OF = pairs([[2e3, "ألفين ألفان"], [2e6, "مليونين مليونان"]]);
const DOZEN = new Set(["dozen", "درزن", "دزينة"].map(fold));
const HALF = new Set(["half", "نص", "نصف"].map(fold));
const QUARTER = new Set(["quarter", "ربع"].map(fold));
const POINT = new Set(["point", "فاصلة", "فاصل"].map(fold));
const AND = new Set(["and", "و"]);
// Said around a figure without changing it; a second figure after one is refused ("ten dirhams fifty fils")
const AROUND = new Set([
  "only", "just", "please", "aed", "sar", "inr", "usd", "omr", "qar", "bhd", "kwd", "dirham", "dirhams", "riyal", "riyals", "rial", "rials",
  "rupee", "rupees", "dinar", "dinars", "dollar", "dollars", "carton", "cartons", "box", "boxes", "piece", "pieces", "pcs", "bag", "bags", "unit", "units",
  "pack", "packs", "pallet", "pallets", "kilo", "kilos", "kg", "litre", "litres", "liter", "liters", "metre", "metres", "meter", "meters",
  "درهم", "دراهم", "ريال", "ريالات", "روبية", "روبيات", "دينار", "دنانير", "دولار", "كرتون", "كراتين", "كرتونة", "حبة", "حبات", "قطعة", "قطع", "كيس",
  "أكياس", "صندوق", "صناديق", "علبة", "علب", "كيلو", "لتر", "متر", "فقط", "بس",
].map(fold));

interface Figure { is: "n"; n: number; arabic: boolean; digits: boolean; joined: boolean }
interface Scale { is: "scale"; n: number; joined: boolean }
interface Word { is: "hundred" | "half" | "quarter" | "point" | "around"; joined: boolean }
type Token = Figure | Scale | Word;
type Last = "none" | "unit" | "teen" | "tens" | "hundred" | "scale" | "number" | "done" | "after";

const tokenOf = (word: string, joined: boolean): Token | null => {
  if (EN_NUMBERS.has(word)) return { is: "n", n: EN_NUMBERS.get(word)!, arabic: false, digits: false, joined };
  const arabic = AR_NUMBERS.get(word) ?? AR_HUNDREDS.get(word) ?? AR_TWO_OF.get(word);
  if (arabic != null) return { is: "n", n: arabic, arabic: true, digits: false, joined };
  if (HUNDRED.has(word)) return { is: "hundred", joined };
  if (SCALES.has(word)) return { is: "scale", n: SCALES.get(word)!, joined };
  if (DOZEN.has(word)) return { is: "scale", n: 12, joined };
  if (HALF.has(word)) return { is: "half", joined };
  if (QUARTER.has(word)) return { is: "quarter", joined };
  if (POINT.has(word)) return { is: "point", joined };
  if (AROUND.has(word)) return { is: "around", joined };
  if (/^\d+(\.\d+)?$/.test(word) || /^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(word)) {
    return { is: "n", n: Number(word.replace(/,/g, "")), arabic: false, digits: true, joined };
  }
  return null;
};

const tokensOf = (text: string): Token[] | null => {
  const clean = fold(text)
    .replace(/د\.?\s?إ\.?|د\.ا\.?|ر\.س\.?|[$₹€£]/g, " ")
    // "2:50" is how some browsers write "two fifty"
    .replace(/(\d):(\d\d)\b/g, "$1 $2")
    .replace(/(\d)(k)\b/g, "$1 thousand")
    .replace(/(\d)(?=[a-z\u0621-\u064a])/g, "$1 ")
    .replace(/([a-z\u0621-\u064a])(?=\d)/g, "$1 ")
    .replace(/(^|\s)[-−](?=\s*\d)/g, "$1 minus ")
    .replace(/([a-z])-(?=[a-z])/g, "$1 ")
    .replace(/[.!?؟]+(?=\s|$)/g, " ");
  const out: Token[] = [];
  let joined = false;
  for (const word of clean.split(/\s+/).filter(Boolean)) {
    if (AND.has(word)) {
      joined = true;
      continue;
    }
    // "and a half", "half a dozen"
    if (word === "a" || word === "an") continue;
    let token = tokenOf(word, joined);
    // "وعشرين" = and twenty; "واحد" is its own word, found first
    if (!token && word.startsWith("و")) token = tokenOf(word.slice(1), true);
    if (!token) return null;
    out.push(token);
    joined = false;
  }
  return out;
};

/** The number the whole phrase says, or null: never part of it, never below zero. */
export const spokenNumber = (text: string): number | null => {
  const tokens = tokensOf(text);
  return tokens ? valueOf(tokens) : null;
};

const valueOf = (tokens: Token[]): number | null => {
  let total = 0;
  let current: number | null = null;
  let scale = Infinity;
  // What came before: decides whether the next word adds to it, continues it or doesn't belong
  let last = "none" as Last;
  let lastArabic = false;
  let spelled = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.is === "around") {
      if (last !== "none") last = "after";
      continue;
    }
    if (last === "after" || last === "done") return null;
    if (t.is === "point") {
      // "two point five", "point two five", "خمسة فاصلة خمسة"
      const rest = tokens.slice(i + 1);
      while (rest.length && rest[rest.length - 1].is === "around") rest.pop();
      if (!rest.length || rest.some((r) => r.is !== "n" || !Number.isInteger(r.n))) return null;
      const ns = rest as Figure[];
      const all = ns.every((r) => r.n < 10) ? ns.map((r) => r.n).join("") : String(valueOf(ns) ?? "");
      if (!all || total % 1 || (current ?? 0) % 1) return null;
      return Number(`${total + (current ?? 0)}.${all}`);
    }
    if (t.is === "half" || t.is === "quarter") {
      const part = t.is === "half" ? 0.5 : 0.25;
      if (last === "scale" && t.joined) {
        // "a million and a half", "ألف ونص" = 1,500
        total += part * scale;
        last = "done";
      } else if (last === "none") {
        current = part;
        last = "number";
      } else if (t.joined && (last === "unit" || last === "teen" || last === "tens") && current! % 1 === 0) {
        current = current! + part;
        last = "number";
      } else return null;
      continue;
    }
    if (t.is === "hundred") {
      if (current != null && (current >= 100 || current % 1 || last === "hundred")) {
        return null;
      }
      // "ألف ومية" adds one hundred; "خمسة ومية" isn't said
      if (current != null && t.joined) return null;
      current = (current ?? 1) * 100;
      last = "hundred";
      continue;
    }
    if (t.is === "scale") {
      if (t.n >= scale || (last === "scale" && current == null && !t.joined)) return null;
      if (current != null && t.joined) return null;
      total += (current ?? 1) * t.n;
      scale = t.n;
      current = null;
      last = "scale";
      continue;
    }
    if (t.is !== "n") return null;
    const n = t.n;
    const kind = n % 1 ? "number" : n >= 1000 ? "thousands" : n >= 100 ? (n % 100 ? "number" : "hundred") : n >= 20 ? (n % 10 ? "number" : "tens") : n >= 10 ? "teen" : "unit";
    if (kind === "thousands") {
      if (current != null || total) return null;
      total = n;
      // 2,000 can still be added to; 2,350 is complete
      scale = n % 1e6 === 0 ? 1e6 : n % 1000 === 0 ? 1000 : 1;
      last = scale === 1 ? "number" : "scale";
      if (scale === 1) {
        current = null;
        last = "done";
      }
      continue;
    }
    if (current == null) {
      current = n;
      spelled = false;
    } else if (t.arabic && !t.digits && n === 10 && last === "unit" && lastArabic && !t.joined) {
      current += 10; // خمسة عشر
      last = "teen";
      continue;
    } else if (kind === "tens" && t.joined && (t.arabic || lastArabic) && last === "unit" && !spelled && current % 100 === current % 10 && current % 10) {
      current += n; // خمسة وعشرين, مية وخمسة وعشرين
      last = "number";
      continue;
    } else if (last === "hundred" && n < 100) {
      current += n;
    } else if (last === "tens" && kind === "unit" && n > 0 && !t.joined) {
      current += n; // twenty five
      last = "number";
      continue;
    } else if (last === "unit" && kind === "unit" && !t.joined && (current < 10 || spelled)) {
      current = current * 10 + n; // three five zero
      spelled = true;
    } else if ((last === "unit" || last === "teen") && !spelled && current < 20 && current > 0 && !t.joined && !t.arabic && !lastArabic && n >= 10 && n < 100) {
      current = current * 100 + n; // two fifty
    } else {
      return null;
    }
    last = kind;
    lastArabic = t.arabic;
  }
  if (last === "none") return null;
  if (current != null && total && current >= scale) return null;
  const value = total + (current ?? 0);
  // Without the noise of binary fractions
  return Number(value.toFixed(6));
};

/* ================= Dates ================= */

const DAYS: Map<string, number> = pairs([
  [0, "sunday الأحد أحد"], [1, "monday الاثنين الإثنين اثنين"], [2, "tuesday الثلاثاء الثلوث ثلاثاء"], [3, "wednesday الأربعاء الربوع أربعاء"],
  [4, "thursday الخميس خميس"], [5, "friday الجمعة جمعة"], [6, "saturday السبت سبت"],
]);
const MONTHS: Map<string, number> = pairs([
  [1, "january jan يناير"], [2, "february feb فبراير"], [3, "march mar مارس"], [4, "april apr أبريل ابريل"], [5, "may مايو"], [6, "june jun يونيو"],
  [7, "july jul يوليو"], [8, "august aug أغسطس"], [9, "september sep sept سبتمبر"], [10, "october oct أكتوبر"], [11, "november nov نوفمبر"],
  [12, "december dec ديسمبر"],
]);
const ORDINALS: Map<string, string> = new Map(([
  ["first", "one"], ["second", "two"], ["third", "three"], ["fourth", "four"], ["fifth", "five"], ["sixth", "six"], ["seventh", "seven"], ["eighth", "eight"],
  ["ninth", "nine"], ["tenth", "ten"], ["eleventh", "eleven"], ["twelfth", "twelve"], ["thirteenth", "thirteen"], ["fourteenth", "fourteen"],
  ["fifteenth", "fifteen"], ["sixteenth", "sixteen"], ["seventeenth", "seventeen"], ["eighteenth", "eighteen"], ["nineteenth", "nineteen"],
  ["twentieth", "twenty"], ["thirtieth", "thirty"],
]));
const setOf = (words: string) => new Set(words.split("|").map(fold));
const TODAY = setOf("today|اليوم");
const TOMORROW = setOf("tomorrow|بكرة|بكرا|بكره|باكر|غدا|غدًا|الغد|بكير");
const AFTER_TOMORROW = setOf("day after tomorrow|the day after tomorrow|بعد بكرة|بعد بكرا|عقب بكرة|عقب باكر|بعد باكر|بعد غد|بعد الغد");
const YESTERDAY = setOf("yesterday|أمس|البارحة|امبارح|مبارح");
const MONTH_END = setOf("end of the month|end of month|month end|the end of the month|end of this month|آخر الشهر|نهاية الشهر|آخر هذا الشهر");
const NEXT = setOf("next|coming|this|الجاي|الجاية|الياي|الياية|القادم|القادمة|هذا|هذه");
const PAST = setOf("last|past|الماضي|الماضية|اللي فات|الفائت|الفايت");

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const plusDays = (day: string, n: number) => iso(new Date(utc(day).getTime() + n * 86400000));
const plusMonths = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
};
const real = (y: number, m: number, d: number): string | null => {
  const at = new Date(Date.UTC(y, m - 1, d));
  return m >= 1 && m <= 12 && d >= 1 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d ? iso(at) : null;
};
const RECENT_DAYS = 45;
/** With no year: the next such day, or the last one when it was only just. */
const nearest = (m: number, d: number, today: string): string | null => {
  const year = Number(today.slice(0, 4));
  const days = [year - 1, year, year + 1, year + 2, year + 3, year + 4].map((y) => real(y, m, d)).filter((x): x is string => !!x);
  const from = plusDays(today, -RECENT_DAYS);
  return days.find((x) => x >= from) ?? null;
};

/** The day the whole phrase says as "YYYY-MM-DD", or null. today: the company's day. Numbers are day first (25/12). */
export const spokenDate = (text: string, today: string): string | null => {
  const said = fold(text).replace(/[.!?؟,]+(?=\s|$)/g, " ").replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:on|for|by|dated|date|the|يوم|بتاريخ|تاريخ|في)\s+)+/, "");
  if (!said) return null;
  if (TODAY.has(said)) return today;
  if (TOMORROW.has(said)) return plusDays(today, 1);
  if (AFTER_TOMORROW.has(said) || AFTER_TOMORROW.has(`the ${said}`)) return plusDays(today, 2);
  if (YESTERDAY.has(said)) return plusDays(today, -1);
  if (MONTH_END.has(said)) return plusDays(`${plusMonths(`${today.slice(0, 7)}-01`, 1)}`, -1);

  // A day of the week, alone or with next / last: never today itself
  const words = said.split(" ");
  const weekday = words.map((w) => DAYS.get(w)).find((d) => d != null);
  if (weekday != null) {
    const rest = words.filter((w) => !DAYS.has(w)).join(" ");
    const ahead = (weekday - utc(today).getUTCDay() + 7) % 7 || 7;
    if (!rest || NEXT.has(rest)) return plusDays(today, ahead);
    if (PAST.has(rest)) return plusDays(today, ahead === 7 ? -7 : ahead - 7);
    return null;
  }

  // In / after so many days, weeks or months
  const after = /^(?:in|after|بعد|عقب|خلال)\s+(.+)$/.exec(said)?.[1];
  if (after) {
    const pair = { [fold("يومين")]: [2, "d"], [fold("أسبوعين")]: [14, "d"], [fold("شهرين")]: [2, "m"] }[after] as [number, string] | undefined;
    if (pair) return pair[1] === "m" ? plusMonths(today, pair[0]) : plusDays(today, pair[0]);
    const m = /^(?:(.+)\s+)?(days?|يوم|ايام|weeks?|اسبوع|اسابيع|months?|شهر|شهور|اشهر)$/.exec(after);
    const n = !m ? null : !m[1] || m[1] === "a" || m[1] === "one" ? 1 : spokenNumber(m[1]);
    if (!m || n == null || n % 1 || n < 1 || n > 730) return null;
    if (/^(month|شهر|شهور|اشهر)/.test(m[2])) return n <= 24 ? plusMonths(today, n) : null;
    return plusDays(today, /^(week|اسبوع|اسابيع)/.test(m[2]) ? n * 7 : n);
  }

  // 2026-12-25, 25/12/2026, 25/12, 25 شهر 12
  const isoDay = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(said);
  if (isoDay) return real(+isoDay[1], +isoDay[2], +isoDay[3]);
  const figures = /^(\d{1,2})(?:\s*[/.-]\s*|\s*شهر\s*)(\d{1,2})(?:\s*[/.-]?\s*(20\d\d))?$/.exec(said);
  if (figures) return figures[3] ? real(+figures[3], +figures[2], +figures[1]) : nearest(+figures[2], +figures[1], today);

  // 25 December, December 25th 2026, the twenty fifth of March, خمسة وعشرين ديسمبر
  const at = words.findIndex((w) => MONTHS.has(w));
  const spokenMonth = said.split(/\s+شهر\s+/);
  let month: number | null = at >= 0 ? MONTHS.get(words[at])! : null;
  let others = words.filter((_, i) => i !== at);
  if (month == null && spokenMonth.length === 2) {
    month = spokenNumber(spokenMonth[1]);
    others = spokenMonth[0].split(" ");
  }
  if (month == null || month % 1) return null;
  const year = others.find((w) => /^20\d\d$/.test(w));
  const day = spokenNumber(others.filter((w) => w !== year && w !== "of" && w !== "the").map((w) => ORDINALS.get(w) ?? w.replace(/^(\d{1,2})(?:st|nd|rd|th)$/, "$1")).join(" "));
  if (day == null || day % 1 || day < 1 || day > 31) return null;
  return year ? real(+year, month, day) : nearest(month, day, today);
};
