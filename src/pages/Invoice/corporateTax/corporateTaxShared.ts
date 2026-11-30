// UAE Corporate Tax (TAX-2): what the service answers, the words for it, and a return laid out row by row for the page and
// the exports.
import { formatAmount, formatDate } from "../../../company/format";
import { t } from "../../../i18n/i18n";
import { INVOICE_API } from "../invoiceShared";

export const CT_API = `${INVOICE_API}/corporate-tax`;
// The page says itself what happened: no "Saved successfully" on every request
export const QUIET = { quiet: true } as object;

export interface CtSettings {
  trn: string | null;
  firstPeriodStart: string | null;
  realisationBasis: string;
  multinational: boolean;
  revenueExceededBefore: boolean;
  openingLosses: number;
  openingInterest: number;
  openingInterestFrom: string | null;
  freeZonePerson: boolean;
  freeZoneOutPeriods: number;
  openingIpLosses: number;
  currency: string | null;
}

/** Where income or a cost of a company in a free zone belongs. */
export type CtStream = "QUALIFYING" | "NON_QUALIFYING" | "DOMESTIC_PE" | "FOREIGN_PE" | "PROPERTY" | "INTELLECTUAL_PROPERTY" | "SHARED";
export type CtZoneStatus = "QUALIFYING" | "LOST" | "ELECTED_OUT" | "OUT";

export interface CtAccount {
  accountId: number;
  accountCode: string;
  accountName: string;
  accountType: "INCOME" | "EXPENSE";
  kind: string | null;
  byRole: string | null;
  suggested: string | null;
  stream: CtStream | null;
  streamByItself: CtStream | null;
}

export interface CtReturnRow {
  id: number;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: string;
  taxableIncome: number;
  payable: number;
  reliefApplied: boolean;
  filedOn: string | null;
  overdue: boolean;
  freeZone: CtZoneStatus | null;
  posted: number;
  paid: number;
}

export type CtSection = "UNREALISED" | "EXEMPT" | "RELIEFS" | "DEDUCTIONS" | "RELATED" | "INTEREST" | "OTHER";

export interface CtLine {
  section: CtSection;
  kind: string;
  article: string;
  label: string;
  accountId: number | null;
  adjustmentId: number | null;
  amount: number;
  effect: number;
  stream: CtStream | null;
}

export interface CtFreeZoneChoices {
  substance: boolean | null;
  armsLength: boolean | null;
  audited: boolean | null;
  election: string | null;
  otherIncomeStream: CtStream | null;
}

export interface CtPart {
  stream: CtStream;
  revenue: number;
  directCosts: number;
  sharedCosts: number;
  adjustments: number;
  income: number;
}

export interface CtMove {
  id: number;
  revenue: boolean;
  from: CtStream;
  to: CtStream;
  amount: number;
  description: string;
}

export interface CtFreeZone {
  status: CtZoneStatus;
  failed: string[];
  since: string | null;
  after: { periodsOut: number; since: string | null; electedNext: boolean };
  choices: CtFreeZoneChoices;
  deMinimis: { revenue: number; nonQualifying: number; fivePercent: number; limit: number; met: boolean };
  revenue: Partial<Record<CtStream, number>>;
  shares: Partial<Record<CtStream, number>>;
  parts: CtPart[];
  keys: { id: number; accountId: number | null; account: string | null; percents: Partial<Record<CtStream, number>>; basis: string }[];
  moves: CtMove[];
  shared: { accountId: number; account: string; amount: number }[];
  unassigned: { accountId: number; account: string; amount: number }[];
}

export interface CtResult {
  incomeBeforeInterest: number;
  interest: { net: number; broughtForward: number; expired: number; floor: number; ebitda: number; cap: number; disallowed: number; used: number; carriedForward: { periodEnd: string; amount: number }[] };
  incomeBeforeLosses: number;
  losses: { broughtForward: number; most: number; used: number; created: number; carriedForward: number };
  taxableIncome: number;
  atZero: number;
  atNine: number;
  tax: number;
  credits: { withholding: number; foreignLimit: number; foreign: number; other: number; refundable: number };
  payable: number;
  free: { qualifyingIncome: number; ipIncome: number; ipLosses: { broughtForward: number; most: number; used: number; created: number; carriedForward: number } } | null;
}

export interface CtChosen {
  smallBusinessRelief: boolean;
  otherIncome: number;
  otherIncomeNote: string | null;
  revenueOverride: number | null;
  lossesLapsed: boolean;
  withholdingCredit: number;
  foreignIncome: number;
  foreignTax: number;
  otherCredits: number;
  notes: string | null;
}

export interface CtReturn {
  id: number;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: string;
  filedOn: string | null;
  filingReference: string | null;
  filedBy: string | null;
  trn: string | null;
  accounting: { revenue: number; costs: number; profit: number; other: number; otherNote: string | null; income: number; taxPosted: number | null };
  lines: CtLine[];
  interestParts: { expense: number; income: number; historical: number; depreciation: number };
  relief: { elected: boolean; allowed: boolean; applied: boolean; reasons: string[]; revenue: number; revenueFromBooks: boolean };
  result: CtResult;
  chosen: CtChosen;
  unreviewed: { accountId: number; account: string; amount: number; suggested: string }[];
  warnings: { text: string; detail: string | null }[];
  booksChanged: { filed: number; now: number } | null;
  freeZone: CtFreeZone | null;
  books: CtBooks | null;
}

export interface CtBooks {
  posted: number;
  paid: number;
  toPost: number;
  due: number;
  suggestedDate: string;
  entries: {
    id: number; type: "TAX" | "PAYMENT"; date: string; amount: number; bankAccountId: number | null; bankAccount: string | null; reference: string | null;
    journalEntryId: number | null; journalNumber: string | null; undoneOn: string | null; undoneReason: string | null;
  }[];
}

/* ================= Words ================= */

export const KIND_LABELS: Record<string, string> = {
  ORDINARY: "Ordinary: taxed or deducted",
  UNREALISED: "Unrealised gains and losses",
  UNREALISED_GAIN: "Unrealised gain, left out",
  UNREALISED_LOSS: "Unrealised loss, added back",
  REALISED_GAIN: "Gain left out earlier, realised now",
  REALISED_LOSS: "Loss added back earlier, realised now",
  EXEMPT_DIVIDEND: "Dividends from UAE companies",
  EXEMPT_PARTICIPATION: "Income from a participation of 5% or more",
  EXEMPT_FOREIGN_BRANCH: "Profit of an exempt foreign branch",
  EXEMPT_LOSS: "Loss from exempt income",
  EXEMPT_COSTS: "Costs of earning exempt income",
  GROUP_TRANSFER: "Transfer within a qualifying group",
  RESTRUCTURING: "Business restructuring relief",
  TRANSITIONAL: "Transitional relief",
  RELIEF_REVERSED: "Relief taken back",
  ENTERTAINMENT: "Entertaining customers, suppliers or owners (half)",
  DONATION: "Donations, not to a qualifying charity",
  FINES: "Fines and penalties",
  BRIBES: "Bribes and illicit payments",
  OWNER: "Distributions and drawings of the owners",
  CORPORATE_TAX: "Corporate Tax itself",
  RECOVERABLE_VAT: "Recoverable VAT",
  FOREIGN_TAX: "Income tax paid abroad",
  NOT_BUSINESS: "Not for the business",
  CAPITAL: "Capital expenditure",
  PENSION_EXCESS: "Pension contributions over 15% of pay",
  OTHER_NON_DEDUCTIBLE: "Other costs that aren't deducted",
  RELATED_INTEREST: "Interest on a related party's loan",
  RELATED_PRICE: "Price difference with a related party",
  CONNECTED_PERSON: "Owners' and directors' pay above market value",
  INTEREST_EXPENSE: "Interest expense",
  INTEREST_INCOME: "Interest income",
  HISTORICAL_INTEREST: "Interest on debt from before 9 December 2022",
  DEPRECIATION: "Depreciation and amortisation",
  OTHER_ADD: "Other addition",
  OTHER_DEDUCT: "Other deduction",
};

export const SECTION_LABELS: Record<CtSection, string> = {
  UNREALISED: "Unrealised gains and losses",
  EXEMPT: "Exempt income",
  RELIEFS: "Reliefs",
  DEDUCTIONS: "Costs that aren't deducted",
  RELATED: "Related parties and connected persons",
  OTHER: "Other adjustments",
  INTEREST: "Interest and depreciation, read by the limit on interest",
};

/** What an account of each type can be, in the order the list shows them. */
export const ACCOUNT_KINDS: Record<"INCOME" | "EXPENSE", string[]> = {
  INCOME: ["ORDINARY", "EXEMPT_DIVIDEND", "EXEMPT_PARTICIPATION", "EXEMPT_FOREIGN_BRANCH", "INTEREST_INCOME", "UNREALISED"],
  EXPENSE: ["ORDINARY", "ENTERTAINMENT", "DONATION", "FINES", "BRIBES", "OWNER", "CORPORATE_TAX", "RECOVERABLE_VAT", "FOREIGN_TAX", "NOT_BUSINESS", "CAPITAL", "EXEMPT_COSTS",
    "EXEMPT_LOSS", "OTHER_NON_DEDUCTIBLE", "RELATED_INTEREST", "INTEREST_EXPENSE", "HISTORICAL_INTEREST", "DEPRECIATION", "UNREALISED"],
};

/** What an adjustment can be, by section. */
export const ADJUSTMENT_KINDS: { section: CtSection; kinds: string[] }[] = [
  { section: "DEDUCTIONS", kinds: ["ENTERTAINMENT", "DONATION", "FINES", "BRIBES", "OWNER", "CORPORATE_TAX", "RECOVERABLE_VAT", "FOREIGN_TAX", "NOT_BUSINESS", "CAPITAL", "PENSION_EXCESS", "OTHER_NON_DEDUCTIBLE"] },
  { section: "EXEMPT", kinds: ["EXEMPT_DIVIDEND", "EXEMPT_PARTICIPATION", "EXEMPT_FOREIGN_BRANCH", "EXEMPT_LOSS", "EXEMPT_COSTS"] },
  { section: "RELATED", kinds: ["RELATED_INTEREST", "RELATED_PRICE", "CONNECTED_PERSON"] },
  { section: "UNREALISED", kinds: ["UNREALISED_GAIN", "UNREALISED_LOSS", "REALISED_GAIN", "REALISED_LOSS"] },
  { section: "RELIEFS", kinds: ["GROUP_TRANSFER", "RESTRUCTURING", "TRANSITIONAL", "RELIEF_REVERSED"] },
  { section: "INTEREST", kinds: ["INTEREST_EXPENSE", "INTEREST_INCOME", "HISTORICAL_INTEREST", "DEPRECIATION"] },
  { section: "OTHER", kinds: ["OTHER_ADD", "OTHER_DEDUCT"] },
];

const DEDUCTING = ["UNREALISED_GAIN", "REALISED_LOSS", "EXEMPT_DIVIDEND", "EXEMPT_PARTICIPATION", "EXEMPT_FOREIGN_BRANCH", "GROUP_TRANSFER", "RESTRUCTURING", "TRANSITIONAL", "OTHER_DEDUCT"];
/** What an adjustment of this kind does, in a few words. */
export const effectWords = (kind: string) =>
  kind === "ENTERTAINMENT" ? t("Half is added") : ADJUSTMENT_KINDS.find((g) => g.section === "INTEREST")?.kinds.includes(kind) ? t("Read by the limit on interest")
    : DEDUCTING.includes(kind) ? t("Deducted") : t("Added");

/* ================= Free zones ================= */

export const TAXED_STREAMS: CtStream[] = ["DOMESTIC_PE", "FOREIGN_PE", "PROPERTY", "INTELLECTUAL_PROPERTY"];

/** Where an amount belongs, as it is chosen. */
export const STREAM_LABELS: Record<CtStream, string> = {
  QUALIFYING: "Qualifying income (0%)",
  NON_QUALIFYING: "Not qualifying: counts in the de minimis test",
  DOMESTIC_PE: "Place of business in the UAE outside the free zones (9%)",
  FOREIGN_PE: "Place of business abroad (9%)",
  PROPERTY: "Property in a free zone (9%)",
  INTELLECTUAL_PROPERTY: "Intellectual property (9%)",
  SHARED: "Shared: split by a key",
};

/** The parts the income splits into: what isn't qualifying, but within the limit, is part of the income at 0%. */
export const PART_LABELS: Record<CtStream, string> = {
  QUALIFYING: "Income at 0%",
  NON_QUALIFYING: "Income at 0%",
  DOMESTIC_PE: "Place of business outside the free zones",
  FOREIGN_PE: "Place of business abroad",
  PROPERTY: "Property in a free zone",
  INTELLECTUAL_PROPERTY: "Intellectual property",
  SHARED: "Shared",
};

/** The shares of an adjustment or a cost: like the parts, or shared. */
export const COST_LABELS: Record<CtStream, string> = {
  ...STREAM_LABELS,
  QUALIFYING: "The income at 0%",
};

/** The same without the rate, inside a sentence. */
export const REVENUE_NAMES: Record<CtStream, string> = { ...PART_LABELS, QUALIFYING: "Qualifying income", NON_QUALIFYING: "Not qualifying" };
const nameOf = (revenue: boolean, stream: CtStream) => t(revenue ? REVENUE_NAMES[stream] : PART_LABELS[stream]);
export const moveText = (m: CtMove) => t("{what} out of {from}, into {to}", { what: t(m.revenue ? "Revenue" : "Costs"), from: nameOf(m.revenue, m.from), to: nameOf(m.revenue, m.to) });
/** How a cost is split, and what that rests on. */
export const keyText = (key: CtFreeZone["keys"][number]) =>
  `${TAXED_STREAMS.filter((s) => Number(key.percents[s])).map((s) => `${t(PART_LABELS[s])} ${percentText(Number(key.percents[s]))}`).join(" · ") || t("All of it to the income at 0%")} · ${key.basis}`;

export const INCOME_STREAMS: CtStream[] = ["QUALIFYING", "NON_QUALIFYING", ...TAXED_STREAMS];
export const COST_STREAMS: CtStream[] = ["SHARED", "QUALIFYING", ...TAXED_STREAMS];
export const MOVE_STREAMS: Record<"REVENUE" | "COSTS", CtStream[]> = { REVENUE: INCOME_STREAMS, COSTS: ["QUALIFYING", ...TAXED_STREAMS] };

export const CONDITION_LABELS: Record<string, string> = {
  SUBSTANCE: "Adequate substance: the core activities, assets, staff and spending are in the free zone, all period long",
  QUALIFYING_INCOME: "It has qualifying income",
  ARMS_LENGTH: "Prices with related parties as between independent companies, with transfer pricing documentation",
  DE_MINIMIS: "Revenue that isn't qualifying is within the de minimis limit",
  AUDITED: "Audited financial statements",
};

/** Why the company isn't a qualifying one. */
export const FAILED_LABELS: Record<string, string> = {
  SUBSTANCE: "it has no adequate substance in the free zone",
  QUALIFYING_INCOME: "it has no qualifying income",
  ARMS_LENGTH: "prices with related parties or their documentation aren't as they must be",
  DE_MINIMIS: "revenue that isn't qualifying is over the de minimis limit",
  AUDITED: "its financial statements aren't audited",
};

export const ZONE_STATUS_LABELS: Record<CtZoneStatus, string> = {
  QUALIFYING: "Qualifying Free Zone Person",
  LOST: "Not a Qualifying Free Zone Person",
  ELECTED_OUT: "Elected the usual rates",
  OUT: "Usual rates: still out",
};

export const partRate = (stream: CtStream) => (TAXED_STREAMS.includes(stream) ? "9%" : "0%");
/** A percentage without needless decimals, kept left to right. */
export const percentText = (value: number) => `\u2066${Number(value.toFixed(2))}%\u2069`;
export const shownParts = (zone: CtFreeZone) =>
  zone.parts.filter((p) => p.stream === "QUALIFYING" || [p.revenue, p.directCosts, p.sharedCosts, p.adjustments].some((v) => Math.abs(Number(v)) > 0.004));

/** What the company is in the period, and for how long. */
export const zoneSentence = (zone: CtFreeZone, date: (iso: string | null | undefined) => string) => {
  if (zone.status === "QUALIFYING") {
    return zone.after.electedNext
      ? t("A Qualifying Free Zone Person in this period: qualifying income at 0%, the rest at 9%. It elected the usual rates from the next one, for five periods.")
      : t("A Qualifying Free Zone Person in this period: qualifying income at 0%, the rest at 9% from the first dirham.");
  }
  if (zone.status === "LOST") {
    return t(zone.unassigned.length
      ? "Not known yet, because some income has no place. As it stands the company isn't a Qualifying Free Zone Person, in this period and the four after it: {why}."
      : "Not a Qualifying Free Zone Person in this period and the four after it: the usual rates apply, because {why}.",
    { why: zone.failed.map((f) => t(FAILED_LABELS[f] ?? f)).join("; ") });
  }
  if (zone.status === "ELECTED_OUT") return t("The company elected the usual rates: they apply in this period and the four after it.");
  return zone.since
    ? t("Out since the period that ended on {date}: the usual rates apply, and in {n} more periods after this one.", { date: date(zone.since), n: zone.after.periodsOut })
    : t("Out since before the first return here: the usual rates apply, and in {n} more periods after this one.", { n: zone.after.periodsOut });
};

export const periodText = (r: { periodStart: string; periodEnd: string }) => `${formatDate(r.periodStart)} – ${formatDate(r.periodEnd)}`;
/** The service's dates inside a sentence, in the company's format. */
export const withDates = (text: string) => text.replace(/\d{4}-\d{2}-\d{2}/g, (iso) => formatDate(iso));

/* ================= A return, row by row ================= */

export interface CtRow {
  key: string;
  kind: "line" | "heading" | "total" | "result" | "note";
  label: string;
  hint?: string;
  article?: string;
  amount: number | null;
  line?: CtLine;
  percent?: boolean;
}

const some = (v: number) => Math.abs(Number(v)) > 0.004;

/** The calculation in the law's order, from the profit in the books to the tax payable. */
export const returnRows = (r: CtReturn): CtRow[] => {
  const { result, accounting } = r;
  const rows: CtRow[] = [
    { key: "revenue", kind: "line", label: t("Income in the books"), amount: accounting.revenue },
    { key: "costs", kind: "line", label: t("Costs in the books"), hint: some(accounting.taxPosted ?? 0) ? t("with {amount} of Corporate Tax posted", { amount: formatAmount(accounting.taxPosted ?? 0) }) : undefined, amount: -accounting.costs },
    { key: "profit", kind: "total", label: t("Profit in the books"), amount: accounting.profit },
  ];
  if (some(accounting.other)) rows.push({ key: "other", kind: "line", label: accounting.otherNote || t("Other"), hint: t("Not in the books"), amount: accounting.other });
  rows.push({ key: "accounting", kind: "result", label: t("Accounting income"), article: "20(1)", amount: accounting.income });
  if (r.relief.applied) {
    rows.push(
      { key: "relief", kind: "line", label: t("Small Business Relief"), hint: t("Treated as having no taxable income"), article: "21", amount: -accounting.income },
      { key: "taxable", kind: "result", label: t("Taxable income"), amount: 0 },
      { key: "tax", kind: "result", label: t("Corporate Tax payable"), amount: 0 },
    );
    return [...rows, ...carried(r)];
  }
  const zone = r.freeZone;
  const sections: CtSection[] = ["UNREALISED", "EXEMPT", "RELIEFS", "DEDUCTIONS", "RELATED", "OTHER"];
  if (result.free && zone) return [...rows, ...qualifyingRows(r, zone, result.free, sections)];
  for (const section of sections) {
    const lines = r.lines.filter((l) => l.section === section);
    if (!lines.length) continue;
    rows.push({ key: `h-${section}`, kind: "heading", label: t(SECTION_LABELS[section]), amount: null });
    lines.forEach((line, i) => rows.push({ key: `${section}-${i}`, kind: "line", label: line.label, hint: t(KIND_LABELS[line.kind] ?? line.kind), article: line.article, amount: line.effect, line }));
  }
  const interest = result.interest;
  if (some(interest.disallowed) || some(interest.used)) {
    rows.push({ key: "h-interest", kind: "heading", label: t("Limit on interest"), amount: null });
    if (some(interest.disallowed)) rows.push({ key: "disallowed", kind: "line", label: t("Net interest above the limit"), article: "30(1)", amount: interest.disallowed });
    if (some(interest.used)) rows.push({ key: "used", kind: "line", label: t("Interest brought forward, deducted now"), article: "30(4)", amount: -interest.used });
  }
  rows.push({ key: "before", kind: "result", label: t("Taxable income before losses"), article: "20(2)", amount: result.incomeBeforeLosses });
  if (some(result.losses.used)) rows.push({ key: "losses", kind: "line", label: t("Tax losses brought forward"), hint: t("At most 75% of the income"), article: "37", amount: -result.losses.used });
  if (some(result.losses.created)) rows.push({ key: "loss", kind: "line", label: t("Tax loss carried forward"), article: "37", amount: result.losses.created });
  rows.push(
    { key: "taxable", kind: "result", label: t("Taxable income"), amount: result.taxableIncome },
    { key: "zero", kind: "line", label: t("Taxed at 0% (up to AED 375,000)"), article: "3(1)(a)", amount: result.atZero },
    { key: "nine", kind: "line", label: t("Taxed at 9%"), article: "3(1)(b)", amount: result.atNine },
    { key: "tax", kind: "total", label: t("Corporate Tax"), amount: result.tax },
  );
  rows.push(...creditRows(result));
  if (zone) {
    rows.push({ key: "h-zone", kind: "heading", label: t("Free zone"), amount: null },
      { key: "zone", kind: "note", label: t(ZONE_STATUS_LABELS[zone.status]), hint: zoneSentence(zone, formatDate), amount: null });
    if (zone.status === "LOST") rows.push({ key: "dm-non", kind: "note", label: t("Revenue that isn't qualifying"), amount: zone.deMinimis.nonQualifying },
      { key: "dm-limit", kind: "note", label: t("At most"), hint: t("The lower of 5% of the revenue and AED 5,000,000"), amount: zone.deMinimis.limit });
  }
  rows.push(...readRows(r));
  return [...rows, ...carried(r)];
};

/** A Qualifying Free Zone Person: the parts of its income, then the tax of those at 9%. */
const qualifyingRows = (r: CtReturn, zone: CtFreeZone, free: NonNullable<CtResult["free"]>, sections: CtSection[]): CtRow[] => {
  const { result } = r;
  const { interest, losses } = result;
  const rows: CtRow[] = [{ key: "h-zone", kind: "heading", label: t(ZONE_STATUS_LABELS[zone.status]), amount: null }];
  for (const part of shownParts(zone)) {
    const name = t(PART_LABELS[part.stream]);
    rows.push({ key: `h-${part.stream}`, kind: "heading", label: part.stream === "QUALIFYING" ? name : t("{part}: at 9%", { part: name }), amount: null });
    rows.push({ key: `r-${part.stream}`, kind: "line", label: t("Revenue"), amount: part.revenue,
      hint: part.stream === "QUALIFYING" && some(zone.revenue.NON_QUALIFYING ?? 0) ? t("with {amount} that isn't qualifying", { amount: formatAmount(zone.revenue.NON_QUALIFYING ?? 0) }) : undefined });
    if (some(part.directCosts)) rows.push({ key: `d-${part.stream}`, kind: "line", label: t("Own costs"), amount: -part.directCosts });
    if (some(part.sharedCosts)) rows.push({ key: `s-${part.stream}`, kind: "line", label: t("Its share of the shared costs"), amount: -part.sharedCosts });
    if (some(part.adjustments)) rows.push({ key: `a-${part.stream}`, kind: "line", label: t("Adjustments"), article: "20(2)", amount: part.adjustments });
    rows.push({ key: `i-${part.stream}`, kind: "total", label: t("Income of this part"), amount: part.income });
  }
  if (some(interest.disallowed) || some(interest.used)) {
    rows.push({ key: "h-interest", kind: "heading", label: t("Limit on interest"), amount: null });
    if (some(interest.disallowed)) rows.push({ key: "disallowed", kind: "line", label: t("Net interest above the limit"), article: "30(1)", amount: interest.disallowed });
    if (some(interest.used)) rows.push({ key: "used", kind: "line", label: t("Interest brought forward, deducted now"), article: "30(4)", amount: -interest.used });
  }
  rows.push({ key: "before", kind: "result", label: t("Income at 9% before losses"), article: "20(2)", amount: result.incomeBeforeLosses });
  if (some(losses.used)) rows.push({ key: "losses", kind: "line", label: t("Tax losses brought forward"), hint: t("At most 75% of the income"), article: "37", amount: -losses.used });
  if (some(free.ipLosses.used)) rows.push({ key: "ip-losses", kind: "line", label: t("Losses with intellectual property brought forward"), hint: t("At most 75% of its income"), article: "37", amount: -free.ipLosses.used });
  if (some(losses.created)) rows.push({ key: "loss", kind: "line", label: t("Tax loss carried forward"), article: "37", amount: losses.created });
  if (some(free.ipLosses.created)) rows.push({ key: "ip-loss", kind: "line", label: t("Loss with intellectual property carried forward"), article: "37", amount: free.ipLosses.created });
  rows.push(
    { key: "taxable", kind: "result", label: t("Taxable income at 9%"), article: "3(2)(b)", amount: result.taxableIncome },
    { key: "qualifying", kind: "line", label: t("Qualifying income, at 0%"), hint: Number(free.qualifyingIncome) < 0 ? t("A loss here can't be used") : undefined, article: "3(2)(a)", amount: free.qualifyingIncome },
    { key: "tax", kind: "total", label: t("Corporate Tax"), amount: result.tax },
  );
  rows.push(...creditRows(result));
  rows.push({ key: "h-deminimis", kind: "heading", label: t("De minimis test"), amount: null },
    { key: "dm-revenue", kind: "note", label: t("Revenue looked at"), amount: zone.deMinimis.revenue },
    { key: "dm-non", kind: "note", label: t("Of it not qualifying"), amount: zone.deMinimis.nonQualifying },
    { key: "dm-limit", kind: "note", label: t("At most"), hint: t("The lower of 5% of the revenue and AED 5,000,000"), amount: zone.deMinimis.limit });
  const adjustments = r.lines.filter((l) => sections.includes(l.section));
  if (adjustments.length) {
    rows.push({ key: "h-adjustments", kind: "heading", label: t("The adjustments in the parts"), amount: null });
    adjustments.forEach((line, i) => rows.push({ key: `adj-${i}`, kind: "note", label: line.label, hint: lineHint(line), article: line.article, amount: line.effect, line }));
  }
  if (zone.moves.length) {
    rows.push({ key: "h-moves", kind: "heading", label: t("Moved between the parts"), amount: null });
    zone.moves.forEach((m) => rows.push({ key: `move-${m.id}`, kind: "note", label: m.description, amount: m.amount, hint: moveText(m) }));
  }
  if (zone.keys.length) {
    rows.push({ key: "h-keys", kind: "heading", label: t("How shared costs are split"), amount: null });
    zone.keys.forEach((k) => rows.push({ key: `key-${k.id}`, kind: "note", label: k.account ?? t("All other shared costs"), amount: null, hint: keyText(k) }));
  }
  rows.push(...readRows(r));
  return [...rows, ...carried(r)];
};

const lineHint = (line: CtLine) => `${t(KIND_LABELS[line.kind] ?? line.kind)}${line.stream ? ` · ${t(PART_LABELS[line.stream])}` : ""}`;

/** From the tax to what is paid. */
const creditRows = (result: CtResult): CtRow[] => {
  const rows: CtRow[] = [];
  if (some(result.credits.withholding)) rows.push({ key: "withholding", kind: "line", label: t("Withholding tax credit"), article: "46", amount: -result.credits.withholding });
  if (some(result.credits.foreign)) rows.push({ key: "foreign", kind: "line", label: t("Foreign tax credit"), article: "47", amount: -result.credits.foreign });
  if (some(result.credits.other)) rows.push({ key: "credits", kind: "line", label: t("Other credits"), article: "44(3)", amount: -result.credits.other });
  rows.push({ key: "payable", kind: "result", label: t("Corporate Tax payable"), article: "48", amount: result.payable });
  if (some(result.credits.refundable)) rows.push({ key: "refundable", kind: "note", label: t("Withholding tax to be refunded"), article: "49", amount: result.credits.refundable });
  return rows;
};

/** What the limit on interest read. */
const readRows = (r: CtReturn): CtRow[] => {
  const { interest } = r.result;
  const interestLines = r.lines.filter((l) => l.section === "INTEREST");
  if (!interestLines.length && !some(interest.net) && !some(interest.broughtForward)) return [];
  return [
    { key: "h-read", kind: "heading", label: t("Read by the limit on interest"), amount: null },
    ...interestLines.map((line, i): CtRow => ({ key: `INTEREST-${i}`, kind: "note", label: line.label, hint: lineHint(line), article: line.article, amount: line.amount, line })),
    { key: "net", kind: "note", label: t("Net interest of the period"), hint: r.result.free ? t("In the parts at 9%") : undefined, amount: interest.net },
    { key: "ebitda", kind: "note", label: t("Adjusted EBITDA"), hint: r.result.free ? t("In the parts at 9%") : undefined, amount: interest.ebitda },
    { key: "cap", kind: "note", label: t("Most that can be deducted"), hint: t("The higher of {floor} and 30% of adjusted EBITDA", { floor: Number(interest.floor).toLocaleString("en-US", { maximumFractionDigits: 2 }) }), amount: interest.cap },
  ];
};

const carried = (r: CtReturn): CtRow[] => {
  const rows: CtRow[] = [];
  if (some(r.result.losses.carriedForward)) rows.push({ key: "carried-losses", kind: "note", label: t("Tax losses to the next period"), amount: r.result.losses.carriedForward });
  if (r.result.free && some(r.result.free.ipLosses.carriedForward)) rows.push({ key: "carried-ip", kind: "note", label: t("Losses with intellectual property to the next period"), amount: r.result.free.ipLosses.carriedForward });
  r.result.interest.carriedForward.forEach((c) =>
    rows.push({ key: `carried-${c.periodEnd}`, kind: "note", label: t("Interest to the next period, from {date}", { date: formatDate(c.periodEnd) }), amount: c.amount }));
  if (some(r.result.interest.expired)) rows.push({ key: "expired", kind: "note", label: t("Interest older than ten periods, lost"), amount: r.result.interest.expired });
  return rows.length ? [{ key: "h-carried", kind: "heading", label: t("Carried forward"), amount: null }, ...rows] : [];
};
