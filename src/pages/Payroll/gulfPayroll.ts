import { companyCurrency, formatMoney } from "../../company/format";
import { countryLabel } from "../../company/regional";
import { COUNTRY_OPTIONS } from "../../shared/utils/country-list";
import { t } from "../../i18n/i18n";

// The countries payroll can pay under (the service has a calculator for each)
export const PAYROLL_COUNTRIES = [
  { code: "IN", label: "India", currency: "INR" },
  { code: "AE", label: "United Arab Emirates", currency: "AED" },
  { code: "SA", label: "Saudi Arabia", currency: "SAR" },
  { code: "QA", label: "Qatar", currency: "QAR" },
  { code: "OM", label: "Oman", currency: "OMR" },
  { code: "BH", label: "Bahrain", currency: "BHD" },
  { code: "KW", label: "Kuwait", currency: "KWD" },
];

export const GCC_COUNTRIES = ["AE", "SA", "QA", "OM", "BH", "KW"];
export const isGcc = (country?: string | null) => !!country && GCC_COUNTRIES.includes(country.toUpperCase());

/** A new employee is paid under the company's country, going by its currency (India otherwise). */
export const defaultPayrollCountry = (): string =>
  PAYROLL_COUNTRIES.find((c) => c.currency === companyCurrency()?.toUpperCase())?.code ?? "IN";

/** The salary's country as the service has always stored it ("INDIA" for India, else the ISO code). */
export const salaryCountry = (code: string) => (code === "IN" ? "INDIA" : code);

// The Gulf details, kept in the employee's country data next to PAN and Aadhaar
export interface GulfDetails {
  nationality: string;
  emiratesId: string;
  mohrePersonId: string;
  iban: string;
  bankRoutingCode: string;
  pensionFund: string;
  nationalId: string;
  gosiNumber: string;
  pensionRegistrationDate: string;
  qatarId: string;
  qatarVisaId: string;
  bankShortName: string;
  companyHousing: string;
  nameArabic: string;
}

export const EMPTY_GULF: GulfDetails = {
  nationality: "",
  emiratesId: "",
  mohrePersonId: "",
  iban: "",
  bankRoutingCode: "",
  pensionFund: "",
  nationalId: "",
  gosiNumber: "",
  pensionRegistrationDate: "",
  qatarId: "",
  qatarVisaId: "",
  bankShortName: "",
  companyHousing: "",
  nameArabic: "",
};

// The banks' short names in Qatar's wage protection system, as its file specification lists them. Suggestions only:
// banks merge and are renamed
export const QATAR_BANKS: Record<string, string> = {
  ABQ: "Al Ahli Bank",
  ARB: "Arab Bank",
  BBQ: "Barwa Bank",
  BNP: "BNP Paribas",
  CBQ: "Commercial Bank of Qatar",
  DBQ: "Doha Bank",
  HSB: "HSBC Bank Middle East",
  IBQ: "International Bank of Qatar",
  IIB: "Qatar International Islamic Bank",
  KCB: "Al Khaliji Bank",
  MAR: "Masref Al Rayyan Bank",
  MSQ: "Mashreq Bank",
  QDB: "Qatar Development Bank",
  QIB: "Qatar Islamic Bank",
  QNB: "Qatar National Bank",
  SCB: "Standard Chartered Bank",
  UBL: "United Bank Ltd",
};

export const GULF_LABELS: Record<string, string> = {
  nationality: "Nationality",
  emiratesId: "Emirates ID",
  mohrePersonId: "MOHRE person ID",
  iban: "IBAN",
  bankRoutingCode: "Bank routing code (WPS)",
  pensionFund: "Pension fund",
  nationalId: "Saudi ID / Iqama",
  gosiNumber: "GOSI number",
  pensionRegistrationDate: "First registered with the pension fund",
  qatarId: "Qatar ID",
  qatarVisaId: "Visa number",
  bankShortName: "Bank short name (WPS)",
  companyHousing: "Company housing, worth a month",
  nameArabic: "Name in Arabic",
};

/** A Gulf field as shown: the nationality by name, the pension fund by its full name, the rest as stored. */
export const gulfValueLabel = (key: string, value: string): string => {
  if (key === "nationality") return countryLabel(value, COUNTRY_OPTIONS.find((c) => c.code === value)?.label ?? value);
  if (key === "companyHousing") return formatMoney(Number(value), { currency: "QAR" });
  if (key === "pensionFund") return t(value === "ADPF" ? "Abu Dhabi Pension Fund (ADPF)" : "GPSSA (federal)");
  return value;
};

export const gulfFromCountryData = (data?: Record<string, unknown> | null): GulfDetails => {
  const gulf = { ...EMPTY_GULF };
  (Object.keys(gulf) as (keyof GulfDetails)[]).forEach((key) => {
    const value = data?.[key];
    if (value != null) gulf[key] = String(value);
  });
  return gulf;
};

/** The fields that apply to the payroll country (the others are left out, so a move doesn't keep stale IDs). */
export const gulfToCountryData = (country: string, gulf: GulfDetails): Record<string, string> => {
  if (!isGcc(country)) return {};
  const national = gulf.nationality === country;
  const data: Record<string, string> = { nationality: gulf.nationality, iban: gulf.iban.replace(/\s+/g, "").toUpperCase() };
  if (country === "AE") {
    data.emiratesId = gulf.emiratesId.replace(/[\s-]/g, "");
    data.mohrePersonId = gulf.mohrePersonId.replace(/\s/g, "");
    data.bankRoutingCode = gulf.bankRoutingCode.replace(/\s/g, "");
    if (national) data.pensionFund = gulf.pensionFund || "GPSSA";
  }
  if (country === "SA") {
    data.nationalId = gulf.nationalId.replace(/\D/g, "");
    data.gosiNumber = gulf.gosiNumber.replace(/\s/g, "");
  }
  if (country === "QA") {
    data.qatarId = gulf.qatarId.replace(/[\s-]/g, "");
    // The visa number stands in for the Qatar ID only until there is one
    if (!data.qatarId) data.qatarVisaId = gulf.qatarVisaId.replace(/[\s-]/g, "").toUpperCase();
    data.bankShortName = gulf.bankShortName.trim().toUpperCase();
    if (national) data.companyHousing = gulf.companyHousing.replace(/[\s,]/g, "");
  }
  if (national && (country === "AE" || country === "SA")) data.pensionRegistrationDate = gulf.pensionRegistrationDate;
  data.nameArabic = gulf.nameArabic.trim().replace(/\s+/g, " ");
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value));
};

/** ISO 13616 check digits: the rearranged IBAN, read as a number, leaves 1 when divided by 97. */
const ibanChecks = (iban: string) => {
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /\d/.test(char) ? char : String(char.charCodeAt(0) - 55);
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
};

/** Problems with the Gulf fields, by field name (the same checks the service makes). */
export const gulfErrors = (country: string, gulf: GulfDetails): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (!isGcc(country)) return errors;
  if (!gulf.nationality) errors.nationality = "Choose the nationality";
  const nameArabic = gulf.nameArabic.trim();
  if (nameArabic && (nameArabic.length > 150 || !/\p{Script=Arabic}/u.test(nameArabic))) {
    errors.nameArabic = "Enter the name in Arabic letters, up to 150 characters";
  }
  const iban = gulf.iban.replace(/\s+/g, "").toUpperCase();
  if (!iban) errors.iban = "Enter the IBAN the salary is paid to";
  else if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(iban)) errors.iban = "Enter the IBAN (2 letters, 2 check digits, then the account)";
  else if (country === "AE" && !/^AE\d{21}$/.test(iban)) errors.iban = "A UAE IBAN is AE followed by 21 digits";
  else if (country === "SA" && !/^SA\d{4}[A-Z0-9]{18}$/.test(iban)) errors.iban = "A Saudi IBAN is SA followed by 22 characters";
  else if (country === "QA" && !/^QA\d{2}[A-Z]{4}[A-Z0-9]{21}$/.test(iban)) errors.iban = "A Qatar IBAN is QA followed by 27 characters";
  else if (!ibanChecks(iban)) errors.iban = "The IBAN's check digits don't match; check it for a typing mistake";
  if (country === "AE") {
    const emiratesId = gulf.emiratesId.replace(/[\s-]/g, "");
    if (emiratesId && !/^784\d{12}$/.test(emiratesId)) errors.emiratesId = "An Emirates ID has 15 digits and starts with 784";
    if (gulf.mohrePersonId && !/^\d{14}$/.test(gulf.mohrePersonId.trim())) errors.mohrePersonId = "The MOHRE person ID (labour card) has 14 digits";
    if (gulf.bankRoutingCode && !/^\d{9}$/.test(gulf.bankRoutingCode.trim())) errors.bankRoutingCode = "The bank's WPS routing code has 9 digits";
  }
  if (country === "SA") {
    const id = gulf.nationalId.replace(/\D/g, "");
    if (id && !/^[12]\d{9}$/.test(id)) errors.nationalId = "A Saudi ID or Iqama number has 10 digits and starts with 1 or 2";
    else if (id && (gulf.nationality === "SA") !== id.startsWith("1")) {
      errors.nationalId = "Saudi citizens have an ID starting with 1, residents an Iqama starting with 2";
    }
    if (gulf.gosiNumber && !/^\d+$/.test(gulf.gosiNumber.trim())) errors.gosiNumber = "The GOSI number is digits only";
  }
  if (country === "QA") {
    if (gulf.qatarId.trim() && !/^\d{11}$/.test(gulf.qatarId.replace(/[\s-]/g, ""))) errors.qatarId = "A Qatar ID has 11 digits";
    if (gulf.qatarVisaId.trim() && !/^[A-Za-z0-9]{1,12}$/.test(gulf.qatarVisaId.replace(/[\s-]/g, ""))) {
      errors.qatarVisaId = "The visa number has up to 12 letters and digits";
    }
    if (gulf.bankShortName.trim() && !/^[A-Za-z0-9]{2,4}$/.test(gulf.bankShortName.trim())) {
      errors.bankShortName = "The bank's short name has 2 to 4 letters, e.g. QNB";
    }
    if (gulf.nationality === "QA" && gulf.companyHousing.trim() && !/^\d{1,7}(\.\d{1,2})?$/.test(gulf.companyHousing.replace(/[\s,]/g, ""))) {
      errors.companyHousing = "Enter what the housing is worth a month in QAR, e.g. 6000";
    }
  }
  return errors;
};

/** Who pays what, in a line, for the form and the employee page. */
export const contributionSummary = (country: string, nationality: string, pensionFund?: string): string => {
  if (!isGcc(country) || !nationality) return "";
  if (country === "AE" && nationality === "AE") {
    return pensionFund === "ADPF"
      ? "Abu Dhabi Pension Fund: 11% from pay, 15% paid by the company (on basic + housing)"
      : "GPSSA pension: 11% from pay, 15% paid by the company (12.5% under AED 20,000), on basic + housing";
  }
  if (country === "SA" && nationality === "SA") {
    return "GOSI: annuities 9% (rising for new entrants) and SANED 0.75% from pay; the company pays the same plus 2% hazards";
  }
  if (country === "SA") return "GOSI: nothing from pay; the company pays 2% occupational hazards";
  if (country === "QA" && nationality === "QA") {
    return "GRSIA pension: 7% from pay, 14% paid by the company, on basic + the earning named Social Allowance + housing, paid or provided (housing up to QAR 6,000, all of it up to QAR 100,000)";
  }
  if (country === nationality) return "National: social insurance at approximate rates";
  if (isGcc(nationality)) return "GCC national: their home country's pension through the GCC extension (approximate rates)";
  return country === "AE" || country === "QA" ? "No pension; end-of-service gratuity builds up instead" : "No social insurance for expatriates";
};
