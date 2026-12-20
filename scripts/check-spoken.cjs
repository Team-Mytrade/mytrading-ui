// Checks the voice side that needs no browser (backlog 10.19 LEAD-28): spoken numbers and dates, names and the draft's
// day. Run: node scripts/check-spoken.cjs
const path = require("path");
const { buildSync } = require("esbuild");

const load = (file) => {
  const { outputFiles } = buildSync({ entryPoints: [path.join(__dirname, "../src/voice", file)], bundle: true, platform: "node", format: "cjs", write: false });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputFiles[0].text)(module, module.exports, require);
  return module.exports;
};
const { spokenNumber, spokenDate } = load("spokenValues.ts");
const { matchNames, sureMatch } = load("spokenNames.ts");
const { draftWhen } = load("commandDraft.ts");
const { confirmationOf } = load("spokenConfirm.ts");

let failed = 0;
let count = 0;
const is = (what, got, wanted) => {
  count++;
  if (got !== wanted) {
    failed++;
    console.log(`✘ ${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(wanted)}`);
  }
};

const NUMBERS = {
  // English
  "two fifty": 250, "two fifty five": 255, "one twenty five": 125, "twelve fifty": 1250, "twenty five": 25, "twenty-five": 25, "250": 250, "2:50": 250, "2 50": 250,
  "1,250.50": 1250.5, "1,50,000": 150000, "two hundred and fifty": 250, "two hundred fifty": 250, "a hundred": 100, "twelve hundred": 1200,
  "two thousand five hundred": 2500, "two thousand and five": 2005, "one lakh twenty thousand": 120000, "two crore": 20000000, "two fifty thousand": 250000,
  "three five zero": 350, "two point five": 2.5, "point two five": 0.25, "two and a half": 2.5, "two and a half thousand": 2500, "a million and a half": 1500000,
  "half": 0.5, "half a dozen": 6, "two dozen": 24, "5k": 5000, "AED 250": 250, "AED250": 250, "fifty cartons": 50, "250 dirhams please.": 250, "zero": 0,
  "2,000 five hundred": 2500, "1.5 million": 1500000, "nineteen": 19, "100": 100, "one hundred and five": 105,
  // Arabic, as spoken in the Gulf and Egypt
  "خمسة وعشرين": 25, "خمسه و عشرين": 25, "مية وخمسة وعشرين": 125, "ميتين وخمسين": 250, "مئتان وخمسون": 250, "خمسطعش": 15, "خمسة عشر": 15, "اثنعش": 12,
  "واحد": 1, "واحد وعشرين": 21, "مية وواحد": 101, "ألف": 1000, "ألفين": 2000, "ألف وخمسمية": 1500, "ألفين وخمسمية": 2500, "ثلاثة آلاف": 3000,
  "ثلاث مية": 300, "ثلاثة آلاف وميتين وخمسين": 3250, "خمسة وعشرين ألف": 25000, "ألف ونص": 1500, "ثلاثة ونص": 3.5, "نص": 0.5, "خمسة فاصلة خمسة": 5.5,
  "٢٥٠": 250, "١٬٢٥٠٫٥": 1250.5, "٢٥٠ درهم": 250, "خمسين كرتون": 50, "مليون ونص": 1500000, "١٠٠ و ٢٥": 125, "ألف ومية": 1100, "ألفين و خمسة": 2005,
  // Not one clear number: refused
  "twenty or thirty": null, "ten dirhams fifty fils": null, "ten and fifty": null, "minus five": null, "-5": null, "five hundred hundred": null, "hello": null, "": null,
  "thousand million": null, "1/2": null, "fifty fifty": null, "خمسة عشرين": null, "عشرة دراهم وخمسين": null, "2,5": null, "aed": null, "250 300": null,
};
for (const [said, value] of Object.entries(NUMBERS)) is(`number "${said}"`, spokenNumber(said), value);

// Saturday 19 December 2026
const TODAY = "2026-12-19";
const DATES = {
  "today": "2026-12-19", "Tomorrow.": "2026-12-20", "the day after tomorrow": "2026-12-21", "yesterday": "2026-12-18", "Sunday": "2026-12-20", "on Sunday": "2026-12-20",
  "next Thursday": "2026-12-24", "Saturday": "2026-12-26", "last Monday": "2026-12-14", "last Saturday": "2026-12-12", "in three days": "2026-12-22", "in a week": "2026-12-26",
  "after two weeks": "2027-01-02", "in 30 days": "2027-01-18", "in two months": "2027-02-19", "end of the month": "2026-12-31",
  "25 December": "2026-12-25", "December 25th": "2026-12-25", "December 25, 2027": "2027-12-25", "the twenty fifth of March": "2027-03-25", "1 December": "2026-12-01",
  "25/12/2026": "2026-12-25", "5/1": "2027-01-05", "2027-02-01": "2027-02-01",
  "بكرة": "2026-12-20", "باكر": "2026-12-20", "غدًا": "2026-12-20", "عقب باكر": "2026-12-21", "بعد بكرة": "2026-12-21", "أمس": "2026-12-18", "الأحد الجاي": "2026-12-20",
  "يوم الخميس الياي": "2026-12-24", "الأربعاء": "2026-12-23", "الاثنين الماضي": "2026-12-14", "بعد ثلاثة أيام": "2026-12-22", "بعد يومين": "2026-12-21",
  "بعد أسبوعين": "2027-01-02", "بعد شهر": "2027-01-19", "آخر الشهر": "2026-12-31", "خمسة وعشرين ديسمبر": "2026-12-25", "٢٥ ديسمبر": "2026-12-25",
  "٢٥/١٢/٢٠٢٦": "2026-12-25", "عشرة شهر واحد": "2027-01-10", "٢٥ شهر ١٢": "2026-12-25",
  "31 February": null, "30/2/2027": null, "Sunday or Monday": null, "soon": null, "December": null, "": null, "بعدين": null, "in zero days": null,
};
for (const [said, value] of Object.entries(DATES)) is(`date "${said}"`, spokenDate(said, TODAY), value);

const find = (heard, names) => sureMatch(matchNames(heard, names, (n) => [n]));
const SHOPS = ["Al-Noor Trading LLC", "Bright Mart", "Fresh Mart Supermarket", "شركة النور للتجارة", "Desert Rose Café", "Al Madina Hypermarket"];
is("al noor", find(["al noor"], SHOPS), "Al-Noor Trading LLC");
is("النور", find(["النور"], SHOPS), "شركة النور للتجارة");
is("bright mart is not fresh mart", matchNames(["bright mart"], SHOPS, (n) => [n]).length, 1);
is("al madina", find(["al madina"], SHOPS), "Al Madina Hypermarket");
is("two Al Noors: the person chooses", find(["al noor"], ["Al Noor Trading", "Al Noor Foods"]), null);
is("two Ravis: the person chooses", find(["ravi"], ["Ravi Kumar", "Ravi Shah"]), null);
is("nobody by that name", matchNames(["Zebra Motors"], SHOPS, (n) => [n]).length, 0);

const NOW = "2026-12-19T15:20";
is("a task with no day", draftWhen({ kind: "TASK", date: null, time: null }, NOW), null);
is("a task with no time", draftWhen({ kind: "TASK", date: "2026-12-20", time: null }, NOW), "2026-12-20T10:00");
is("a call that happened isn't ahead of now", draftWhen({ kind: "LOG", date: "2026-12-19", time: "18:00" }, NOW), NOW);

const DRAFT = { kind: "TASK", text: "ravi to call al noor tomorrow at ten", title: "Call Al Noor", recordNames: ["Al Noor"], personNames: ["Ravi"], leftOut: null };
is("read out", confirmationOf(DRAFT, { person: "Ravi Kumar", record: "Al-Noor Trading LLC", when: "2026-12-20T10:00" }),
  "A task for Ravi Kumar: Call Al Noor. Sunday 20 December at 10:00. About Al-Noor Trading LLC. Open it, check it and save.");
is("read out, still to choose", confirmationOf(DRAFT, { person: null, record: null, when: null }),
  "A task: Call Al Noor. Choose who it is for. Choose the customer. Open it, check it and save.");
const ARABIC = confirmationOf({ ...DRAFT, text: "ذكرني أتصل بالنور بكرة", title: "الاتصال بالنور" }, { person: "ME", record: null, when: "2026-12-20T10:00" });
is("read out in the language spoken", ARABIC.startsWith("مهمة لك: الاتصال بالنور.") && ARABIC.includes("الساعة 10:00") && !/[a-z]/i.test(ARABIC), true);

console.log(failed ? `${failed} of ${count} spoken checks failed.` : `✔ ${count} spoken checks: numbers, dates, names, draft times and what is read out.`);
process.exit(failed ? 1 : 0);
