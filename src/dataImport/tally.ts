// Tally's masters (INT-1, backlog 9.2.5): the XML Tally exports, turned into rows of the Data Import templates. Nothing is
// saved here: each list then goes through its own import's checks. In Tally a debit is below zero.

export interface TallyBill { name: string; date: string; days: number | null; amount: number }
export interface TallyLedger {
  name: string;
  /** The ledger's group, and the one of Tally's own groups it is under. */
  group: string;
  root: string;
  /** Debit above zero. */
  opening: number;
  bills: TallyBill[];
  gstin: string;
  pan: string;
  email: string;
  phone: string;
  address: string[];
  state: string;
  country: string;
  pincode: string;
  creditLimit: number;
  days: number | null;
}
export interface TallyStock { godown: string; batch: string; quantity: number; rate: number }
export interface TallyItem {
  name: string;
  alias: string;
  group: string;
  unit: string;
  hsn: string;
  gstRate: number | null;
  batches: boolean;
  stock: TallyStock[];
}
export interface TallyFile { ledgers: TallyLedger[]; items: TallyItem[] }

/** A record already in MyTrade. */
export interface Known { code: string; name: string }
export interface TallyOptions {
  asOf: string;
  customerType: string;
  category: string;
  warehouse: string;
  customers: Known[];
  vendors: Known[];
  products: Known[];
  categories: string[];
  warehouses: string[];
  /** Tally ledger name → account code. */
  accounts: Record<string, string>;
}
export type Row = Record<string, string | number>;
export interface TallyList { type: string; rows: Row[]; notes: string[] }

const UNITS: Record<string, string> = {
  nos: "Pieces", no: "Pieces", pcs: "Pieces", pc: "Pieces", piece: "Pieces", pieces: "Pieces", ea: "Pieces", each: "Pieces", unit: "Pieces", units: "Pieces", num: "Pieces",
  box: "Box", boxes: "Box", bx: "Box", pkt: "Pack", pack: "Pack", packet: "Pack", pkts: "Pack", pac: "Pack",
  kg: "Kilogram", kgs: "Kilogram", kilogram: "Kilogram", g: "Gram", gm: "Gram", gms: "Gram", gram: "Gram",
  l: "Litre", ltr: "Litre", ltrs: "Litre", litre: "Litre", liter: "Litre", ml: "Millilitre",
  m: "Meter", mtr: "Meter", mtrs: "Meter", meter: "Meter", metre: "Meter", cm: "Centimeter", mm: "Millimeter",
  doz: "Dozen", dozen: "Dozen", dz: "Dozen", bag: "Bag", bags: "Bag", roll: "Roll", rolls: "Roll", rol: "Roll",
};
const key = (text: string) => text.trim().replace(/\s+/g, " ").toLowerCase();
const round = (n: number) => Math.round(n * 100) / 100;

/** Tally writes UTF-16 or UTF-8, and control characters XML doesn't allow. */
export const decodeTally = (data: ArrayBuffer): string => {
  const head = new Uint8Array(data.slice(0, 4));
  const encoding = (head[0] === 0xff && head[1] === 0xfe) || (head[0] !== 0 && head[1] === 0) ? "utf-16le" : head[0] === 0xfe && head[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(data);
};

const child = (el: Element, tag: string) => Array.from(el.children).find((c) => c.tagName === tag);
const children = (el: Element, tag: string) => Array.from(el.children).filter((c) => c.tagName === tag);
const text = (el: Element | undefined, ...tags: string[]): string => {
  for (const tag of tags) {
    const found = el && child(el, tag)?.textContent?.trim();
    if (found) return found;
  }
  return "";
};
// "-1,250.50", "10 Nos", "100.00/Nos", "-$10 @ 83/$ = -830"
const number = (value: string): number => {
  const last = value.includes("=") ? value.slice(value.lastIndexOf("=") + 1) : value;
  const found = /-?\d[\d,]*(\.\d+)?|-?\.\d+/.exec(last.replace(/-\s*[^\d.\s-]+\s*(?=\d)/, "-"));
  return found ? Number(found[0].replace(/,/g, "")) : 0;
};
const days = (value: string): number | null => {
  const found = /(\d+)\s*(day|week|month)?/i.exec(value);
  if (!found) return null;
  const unit = (found[2] ?? "day").toLowerCase();
  return Number(found[1]) * (unit === "week" ? 7 : unit === "month" ? 30 : 1);
};
// 20260401, or 1-Apr-2026
const date = (value: string): string => {
  const plain = /^(\d{4})(\d{2})(\d{2})$/.exec(value);
  if (plain) return `${plain[1]}-${plain[2]}-${plain[3]}`;
  const named = /^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/.exec(value);
  if (!named) return "";
  const month = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(named[2].toLowerCase()) + 1;
  return month === 0 ? "" : `${named[3].length === 2 ? `20${named[3]}` : named[3]}-${String(month).padStart(2, "0")}-${named[1].padStart(2, "0")}`;
};

// Groups with a meaning here; the search for a ledger's stops at them (they are themselves under Current Assets and such)
const MONEY = ["bank accounts", "cash-in-hand", "bank od a/c", "bank occ a/c"];
const OWN_GROUPS = new Set(["sundry debtors", "sundry creditors", "stock-in-hand", ...MONEY]);

export const parseTally = (source: string): TallyFile => {
  const clean = source.replace(/^\uFEFF/, "").replace(/^<\?xml[^>]*\?>/, "")
    .replace(/&#(x[0-9a-f]+|\d+);/gi, (whole, code: string) => {
      const n = /^x/i.test(code) ? parseInt(code.slice(1), 16) : Number(code);
      return n < 32 && n !== 9 && n !== 10 && n !== 13 ? "" : whole;
    })
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    // Tally's own fields have a prefix it doesn't always declare
    .replace(/<(\/?)UDF:/g, "<$1UDF_");
  const doc = new DOMParser().parseFromString(clean, "text/xml");
  if (doc.querySelector("parsererror") || doc.documentElement.tagName !== "ENVELOPE") throw new Error("NOT_TALLY");
  const named = (el: Element) => (el.getAttribute("NAME") || text(el, "NAME")).trim();

  const parents = new Map<string, string>();
  for (const g of Array.from(doc.getElementsByTagName("GROUP"))) parents.set(key(named(g)), text(g, "PARENT"));
  const rootOf = (group: string) => {
    let at = group;
    for (let i = 0; i < 30 && !OWN_GROUPS.has(key(at)); i++) {
      const parent = parents.get(key(at));
      if (!parent || key(parent) === "primary" || key(parent) === key(at)) break;
      at = parent;
    }
    return at;
  };

  const ledgers = Array.from(doc.getElementsByTagName("LEDGER")).filter((el) => named(el)).map((el): TallyLedger => {
    const mailing = children(el, "LEDMAILINGDETAILS.LIST").pop();
    const registration = children(el, "LEDGSTREGDETAILS.LIST").pop();
    const group = text(el, "PARENT");
    const addressOf = (of?: Element) => (of && child(of, "ADDRESS.LIST") ? children(child(of, "ADDRESS.LIST") as Element, "ADDRESS").map((a) => a.textContent?.trim() ?? "").filter(Boolean) : []);
    const own = addressOf(el);
    return {
      name: named(el), group, root: rootOf(group), opening: round(-number(text(el, "OPENINGBALANCE"))),
      bills: children(el, "BILLALLOCATIONS.LIST").filter((b) => text(b, "NAME")).map((b) => ({
        name: text(b, "NAME"), date: date(text(b, "BILLDATE")), days: days(text(b, "BILLCREDITPERIOD")), amount: round(-number(text(b, "OPENINGBALANCE"))),
      })).filter((b) => b.amount !== 0),
      gstin: text(el, "PARTYGSTIN") || text(registration, "GSTIN"), pan: text(el, "INCOMETAXNUMBER"), email: text(el, "EMAIL"),
      phone: text(el, "LEDGERMOBILE", "LEDGERPHONE"), address: own.length ? own : addressOf(mailing),
      state: text(el, "LEDSTATENAME", "PRIORSTATENAME") || text(mailing, "STATE"), country: text(el, "COUNTRYOFRESIDENCE", "COUNTRYNAME") || text(mailing, "COUNTRY"),
      pincode: text(el, "PINCODE") || text(mailing, "PINCODE"), creditLimit: Math.abs(number(text(el, "CREDITLIMIT"))), days: days(text(el, "BILLCREDITPERIOD")),
    };
  });

  const items = Array.from(doc.getElementsByTagName("STOCKITEM")).filter((el) => named(el)).map((el): TallyItem => {
    const gst = children(el, "GSTDETAILS.LIST").pop();
    const hsn = children(el, "HSNDETAILS.LIST").pop();
    const rate = gst && Array.from(gst.getElementsByTagName("RATEDETAILS.LIST")).find((r) => /integrated/i.test(text(r, "GSTRATEDUTYHEAD")) || /^igst$/i.test(text(r, "GSTRATEDUTYHEAD")));
    const language = child(el, "LANGUAGENAME.LIST");
    const names = language && child(language, "NAME.LIST") ? children(child(language, "NAME.LIST") as Element, "NAME").map((n) => n.textContent?.trim() ?? "") : [];
    const unitRate = Math.abs(number(text(el, "OPENINGRATE")));
    const batches = children(el, "BATCHALLOCATIONS.LIST").map((b) => ({
      godown: text(b, "GODOWNNAME"), batch: /^primary batch$/i.test(text(b, "BATCHNAME")) ? "" : text(b, "BATCHNAME"), quantity: number(text(b, "OPENINGBALANCE")),
      rate: Math.abs(number(text(b, "OPENINGRATE"))) || unitRate,
    })).filter((b) => b.quantity !== 0);
    const whole = number(text(el, "OPENINGBALANCE"));
    const value = Math.abs(number(text(el, "OPENINGVALUE")));
    return {
      name: named(el), alias: names.find((n) => n && key(n) !== key(named(el))) ?? "", group: text(el, "PARENT"), unit: text(el, "BASEUNITS"),
      hsn: text(gst, "HSNCODE") || text(hsn, "HSNCODE"), gstRate: rate && text(rate, "GSTRATE") ? number(text(rate, "GSTRATE")) : null,
      batches: /^yes$/i.test(text(el, "ISBATCHWISEON")),
      stock: batches.length ? batches : whole !== 0 ? [{ godown: "", batch: "", quantity: whole, rate: unitRate || (value ? value / Math.abs(whole) : 0) }] : [],
    };
  });
  if (ledgers.length === 0 && items.length === 0) throw new Error("NO_MASTERS");
  return { ledgers, items };
};

export const isCustomer = (l: TallyLedger) => key(l.root) === "sundry debtors";
export const isVendor = (l: TallyLedger) => key(l.root) === "sundry creditors";
/** Balances brought in elsewhere: bank accounts and cash boxes, and stock. */
export const isMoney = (l: TallyLedger) => MONEY.includes(key(l.root));
const isStock = (l: TallyLedger) => key(l.root) === "stock-in-hand";
/** The other ledgers with a balance, to be matched with accounts. */
export const otherLedgers = (file: TallyFile) =>
  file.ledgers.filter((l) => !isCustomer(l) && !isVendor(l) && !isMoney(l) && !isStock(l) && l.opening !== 0);

const terms = (n: number | null) => (n === null ? "" : n === 0 ? "IMMEDIATE" : `NET${[15, 30, 45, 60, 90].find((x) => n <= x) ?? 90}`);
const phone = (value: string) => {
  const one = value.split(/[,/;]/)[0].trim();
  return /^\d{7,15}$/.test(one.replace(/[^\d]/g, "")) && /^[+\d\s()-]+$/.test(one) ? one : "";
};
const email = (value: string) => {
  const one = value.split(/[,;\s]/)[0].trim();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(one) ? one : "";
};

// The code of each name: the one it already has, else its own (wanted) or the next free number
const coder = (known: Known[], prefix: string) => {
  const byName = new Map(known.map((k) => [key(k.name), k.code]));
  const used = new Set(known.map((k) => key(k.code)));
  let next = 1;
  return {
    known: (name: string) => byName.has(key(name)),
    code: (name: string, wanted = "") => {
      const had = byName.get(key(name));
      if (had) return had;
      let code = wanted.trim().slice(0, 50);
      if (!code || used.has(key(code))) do code = `${prefix}${String(next++).padStart(4, "0")}`; while (used.has(key(code)));
      used.add(key(code));
      byName.set(key(name), code);
      return code;
    },
  };
};

/** Every list in the order it is imported. */
export const tallyLists = (file: TallyFile, o: TallyOptions): TallyList[] => {
  const list = (type: string): TallyList => ({ type, rows: [], notes: [] });
  const products = list("products"), customers = list("customers"), vendors = list("vendors"), stock = list("opening-stock");
  const invoices = list("open-invoices"), bills = list("open-bills"), balances = list("ledger-balances");

  const categories = new Map(o.categories.map((c) => [key(c), c]));
  const warehouses = new Map(o.warehouses.map((w) => [key(w), w]));
  const productCodes = coder(o.products, "TP-");
  let otherUnits = 0;
  for (const i of file.items) {
    const isKnown = productCodes.known(i.name);
    const code = productCodes.code(i.name, i.alias);
    if (!isKnown) {
      const unit = UNITS[key(i.unit).replace(/\.$/, "")];
      if (!unit) otherUnits++;
      products.rows.push({
        "Product code": code, "Product name": i.name, Category: categories.get(key(i.group)) ?? o.category, Unit: unit ?? "Pieces", Type: "Stock",
        "Standard cost": round(i.stock[0]?.rate ?? 0), "Tax code": i.gstRate === null ? "" : `GST${i.gstRate}`, "HS / SAC code": /^\d{4,12}$/.test(i.hsn.replace(/[.\s]/g, "")) ? i.hsn : "",
        "Batch tracking": i.batches ? "Yes" : "No",
      });
    }
    for (const s of i.stock) {
      if (s.quantity < 0) stock.notes.push(`${i.name}: ${s.quantity}`);
      else stock.rows.push({
        "Product code": code, Warehouse: warehouses.get(key(s.godown)) ?? o.warehouse, Quantity: s.quantity, "Unit cost": round(s.rate), "Batch number": i.batches ? s.batch : "",
        "As of date": o.asOf,
      });
    }
  }
  if (otherUnits) products.notes.push(`UNITS:${otherUnits}`);

  const customerCodes = coder(o.customers, "TC-"), vendorCodes = coder(o.vendors, "TV-");
  for (const l of file.ledgers) {
    const customer = isCustomer(l);
    if (!customer && !isVendor(l)) continue;
    const codes = customer ? customerCodes : vendorCodes;
    const isKnown = codes.known(l.name);
    const code = codes.code(l.name);
    if (!isKnown && customer) {
      customers.rows.push({
        "Customer code": code, "Customer name": l.name, "Customer type": o.customerType, "Tax number": l.gstin, Phone: phone(l.phone), Email: email(l.email),
        "Credit limit": l.creditLimit || "", "Payment terms": terms(l.days), "Address line 1": l.address[0] ?? "", "Address line 2": l.address.slice(1).join(", "),
        "State / emirate": l.state, Country: l.country, "Postal code / PO Box": l.pincode,
      });
    } else if (!isKnown) {
      vendors.rows.push({
        "Vendor code": code, "Vendor name": l.name, "Contact email": email(l.email), "Contact phone": phone(l.phone), "Tax number": l.gstin, "Other tax ID": l.pan,
        "Payment terms": terms(l.days), Address: l.address.join(", "), "State / emirate": l.state, "Postal code / PO Box": l.pincode, Country: l.country,
      });
    }
    // What is owed: bill by bill, and whatever the bills don't explain in one document
    const sign = customer ? 1 : -1;
    const target = customer ? invoices : bills;
    const add = (number: string, day: string, n: number | null, amount: number) => {
      const when = day && day <= o.asOf ? day : o.asOf;
      const due = n === null ? "" : new Date(Date.parse(`${when}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
      target.rows.push(customer
        ? { "Customer code": code, "Invoice number": number, "Invoice date": when, "Due date": due, "Amount due": amount }
        : { "Vendor code": code, "Bill number": number, "Bill date": when, "Due date": due, "Amount due": amount });
    };
    let explained = 0;
    for (const b of l.bills) {
      const owed = round(b.amount * sign);
      explained = round(explained + owed);
      if (owed < 0) target.notes.push(`${l.name} · ${b.name}: ${owed}`);
      else add(b.name, b.date, b.days ?? l.days, owed);
    }
    const rest = round(l.opening * sign - explained);
    if (rest < 0) target.notes.push(`${l.name}: ${rest}`);
    else if (rest > 0) add(`OB-${code}`, o.asOf, null, rest);
  }
  // An invoice number is one company's: the same bill name of two customers
  const seen = new Set<string>();
  for (const r of invoices.rows) {
    const number = String(r["Invoice number"]);
    if (seen.has(key(number))) r["Invoice number"] = `${number}-${r["Customer code"]}`;
    seen.add(key(String(r["Invoice number"])));
  }

  const sums = new Map<string, number>();
  let left = 0;
  for (const l of otherLedgers(file)) {
    const code = o.accounts[l.name];
    if (code) sums.set(code, round((sums.get(code) ?? 0) + l.opening));
    else left++;
  }
  sums.forEach((amount, code) => {
    if (amount !== 0) balances.rows.push({ "Account code": code, Debit: amount > 0 ? amount : "", Credit: amount < 0 ? -amount : "", "As of date": o.asOf, Narration: "Opening balance from Tally" });
  });
  if (left) balances.notes.push(`UNMATCHED:${left}`);
  const money = file.ledgers.filter((l) => isMoney(l) && l.opening !== 0);
  money.forEach((l) => balances.notes.push(`BANK:${l.name}: ${l.opening}`));
  return [products, customers, vendors, stock, invoices, bills, balances];
};
