// Settings → Data Import → Tally (INT-1, backlog 9.2.5): Tally's masters as lists for the usual checked imports, and the
// books as files an accountant imports into Tally.
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import * as XLSX from "xlsx";
import { Download, Upload } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import { hasPermission } from "../../access/access";
import { errorText } from "../../access/accessApi";
import { ToasterService } from "../../Services/ToasterService";
import { Known, TallyFile, TallyList, decodeTally, otherLedgers, parseTally, tallyLists } from "../../dataImport/tally";
import { CARD, CARD_TITLE, PRIMARY_BUTTON, SECONDARY_BUTTON, TOOL_BUTTON } from "../Payroll/hrmsUi";
import { ALERT_WARN, EMPTY, INTRO, NOTE, TABLE_BOX, TBODY, TD, TH, THEAD, saveBlob } from "./importUi";
import { language, t } from "../../i18n/i18n";

const AR: Record<string, string> = {
  "From Tally": "من Tally",
  "To Tally": "إلى Tally",
  "In Tally choose Export → Masters → All Masters, format XML, with closing balances as opening and (for bill-wise accounts) bills included. Choose the file here: it becomes ready lists, and each list goes through the usual check before anything is saved.":
    "في Tally اختر Export ← Masters ← All Masters بصيغة XML، مع الأرصدة الختامية كافتتاحية ومع الفواتير للحسابات المفصلة. اختر الملف هنا: يتحول إلى قوائم جاهزة، وتمر كل قائمة بالفحص المعتاد قبل حفظ أي شيء.",
  "Choose Tally file": "اختر ملف Tally",
  "This isn't a Tally XML export": "هذا ليس ملف XML من Tally",
  "The file has no ledgers or stock items: export All Masters": "لا حسابات ولا أصناف في الملف: صدّر All Masters",
  "Balances as of": "الأرصدة في تاريخ",
  "Customer type": "نوع العميل",
  "Category for other stock groups": "الفئة لمجموعات الأصناف الأخرى",
  "Warehouse for other godowns": "المستودع للمخازن الأخرى",
  "ledgers": "حسابات",
  "stock items": "أصناف",
  "List": "القائمة",
  "Rows": "الصفوف",
  "To look at": "للمراجعة",
  "Check": "فحص",
  "Work down the lists in order. Records already in MyTrade under the same name are left out, and their code is used.":
    "اتبع القوائم بالترتيب. تُستبعد السجلات الموجودة في MyTrade بالاسم نفسه ويُستخدم رمزها.",
  "Accounts": "الحسابات",
  "Choose the account of each Tally ledger. A ledger without one isn't imported; the difference stays in opening balance equity.":
    "اختر حساب كل دفتر في Tally. ما لا حساب له لا يُستورد، ويبقى الفرق في حقوق ملكية الأرصدة الافتتاحية.",
  "Tally ledger": "دفتر Tally",
  "Group": "المجموعة",
  "Balance": "الرصيد",
  "Account": "الحساب",
  "Not imported": "لا يُستورد",
  "units not known, taken as Pieces": "وحدات غير معروفة اعتُبرت «قطع»",
  "ledgers without an account": "دفاتر بلا حساب",
  "Bank or cash balance to enter on Bank Accounts": "رصيد بنك أو نقد يُدخل في «الحسابات البنكية»",
  "Below zero, not imported": "سالب ولا يُستورد",
  "An advance or a credit, not imported": "دفعة مقدمة أو رصيد دائن لا يُستورد",
  "First day": "اليوم الأول",
  "Last day": "اليوم الأخير",
  "With opening balances on the first day": "مع الأرصدة الافتتاحية في اليوم الأول",
  "1. Ledgers": "1. الحسابات",
  "2. Vouchers": "2. القيود",
  "Import the ledgers first, then the vouchers, in Tally: Import → Masters and Import → Transactions. Take opening balances once, on the first day of a financial year, and try both on a copy of the company first. Year-end closing entries are left out: Tally closes its years itself.":
    "استورد الحسابات أولًا ثم القيود في Tally: Import ← Masters ثم Import ← Transactions. خذ الأرصدة الافتتاحية مرة واحدة في أول يوم من السنة المالية، وجرّب الملفين على نسخة من الشركة أولًا. تُستبعد قيود إقفال السنة لأن Tally يقفل سنواته بنفسه.",
  "The file could not be made": "تعذّر إعداد الملف",
  "Download Excel": "تنزيل Excel",
  "Needs the permission": "يحتاج إلى الصلاحية",
};
const tx = (s: string) => (language() === "ar" && AR[s]) || t(s);

const TITLES: Record<string, string> = {
  products: "Products", customers: "Customers", vendors: "Vendors", "opening-stock": "Opening stock", "open-invoices": "Open customer invoices",
  "open-bills": "Open vendor bills", "ledger-balances": "Ledger opening balances",
};
const CUSTOMER_TYPES = ["Wholesale", "Retail", "Distributor", "Corporate", "Government", "Non profit", "Other"];
// Rows per file (the imports' own limit)
const PART = 5000;
const FIELD = "h-9 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-800 dark:border-gray-700 dark:bg-[#222222] dark:text-white";
const KEPT = "tally-accounts";

interface Account { accountCode: string; accountName: string; allowTransactions?: boolean; isActive?: boolean }
interface Lists { customers: Known[]; vendors: Known[]; products: Known[]; categories: string[]; warehouses: string[]; accounts: Account[] }

type Any = Record<string, unknown>;
const rowsOf = (data: unknown): Any[] => (Array.isArray(data) ? data : Array.isArray((data as Any)?.content) ? ((data as Any).content as Any[]) : []) as Any[];
const get = (url: string) => axios.get(url, { skipSessionExpiredHandling: true } as object).then((r) => rowsOf(r.data)).catch(() => [] as Any[]);
const known = (rows: Any[], code: string, ...names: string[]): Known[] =>
  rows.map((r) => ({ code: String(r[code] ?? ""), name: String(names.map((n) => r[n]).find(Boolean) ?? "") })).filter((k) => k.code && k.name);
const loadLists = async (): Promise<Lists> => {
  const [customers, vendors, products, categories, warehouses, accounts] = await Promise.all([
    get("/v1/api/common/customers"), get("/v1/api/common/vendors"), get("/v1/api/common/products"), get("/v1/api/common/product-categories"),
    get("/v1/api/inventory/warehouses"), get("/v1/api/invoice/general-accounts"),
  ]);
  return {
    customers: known(customers, "customerCode", "customerName"), vendors: known(vendors, "vendorCode", "name", "vendorName"), products: known(products, "productCode", "productName"),
    categories: categories.filter((c) => c.active !== false).map((c) => String(c.categoryName ?? c.name ?? "")).filter(Boolean),
    warehouses: warehouses.filter((w) => w.active !== false && !w.vendorOwned).map((w) => String(w.name ?? w.code ?? "")).filter(Boolean),
    accounts: (accounts as unknown as Account[]).filter((a) => a.accountCode && a.allowTransactions !== false && a.isActive !== false),
  };
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const kept = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(KEPT) ?? "{}");
  } catch {
    return {};
  }
};

const asFile = (list: TallyList, part: number): File => {
  const sheet = XLSX.utils.json_to_sheet(list.rows.slice(part * PART, (part + 1) * PART));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Data");
  const data = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  return new File([data], `tally-${list.type}${list.rows.length > PART ? `-${part + 1}` : ""}.xlsx`, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
};
const note = (list: TallyList, text: string) => {
  const [head, ...rest] = text.split(":");
  if (head === "UNITS") return `${rest[0]} ${tx("units not known, taken as Pieces")}`;
  if (head === "UNMATCHED") return `${rest[0]} ${tx("ledgers without an account")}`;
  if (head === "BANK") return `${tx("Bank or cash balance to enter on Bank Accounts")}: ${rest.join(":")}`;
  return `${tx(list.type === "opening-stock" ? "Below zero, not imported" : "An advance or a credit, not imported")}: ${text}`;
};

export default function TallyTransfer({ active, importing, onCheck }: { active: boolean; importing: boolean; onCheck: (type: string, file: File) => void }) {
  const { access } = useContext(AuthContext);
  const canExport = hasPermission(access, "INVOICE:EXPORT");
  const [file, setFile] = useState<TallyFile | null>(null);
  const [name, setName] = useState("");
  const [lists, setLists] = useState<Lists | null>(null);
  const [asOf, setAsOf] = useState(today);
  const [customerType, setCustomerType] = useState("Wholesale");
  const [category, setCategory] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [accounts, setAccounts] = useState<Record<string, string>>(kept);
  const [from, setFrom] = useState(() => `${today().slice(0, 8)}01`);
  const [to, setTo] = useState(today);
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // Again after each import: what it made has codes now
  useEffect(() => {
    if (active && file) loadLists().then(setLists);
  }, [active, file]);

  const pick = async (chosen?: File) => {
    if (!chosen) return;
    try {
      setFile(parseTally(decodeTally(await chosen.arrayBuffer())));
      setName(chosen.name);
    } catch (err) {
      ToasterService.error(tx((err as Error).message === "NO_MASTERS" ? "The file has no ledgers or stock items: export All Masters" : "This isn't a Tally XML export"));
    }
  };

  const others = useMemo(() => (file ? otherLedgers(file) : []), [file]);
  // Chosen before, else the account of the same name
  const matched = useMemo(() => {
    const byName = new Map((lists?.accounts ?? []).map((a) => [a.accountName?.trim().toLowerCase(), a.accountCode]));
    const codes = new Set((lists?.accounts ?? []).map((a) => a.accountCode));
    return Object.fromEntries(others.map((l) => {
      const chosen = accounts[l.name];
      return [l.name, chosen === undefined ? byName.get(l.name.trim().toLowerCase()) ?? "" : codes.has(chosen) ? chosen : ""];
    }));
  }, [others, lists, accounts]);
  const made = useMemo(() => (file && lists ? tallyLists(file, {
    ...lists, asOf, customerType, category: category || lists.categories[0] || "", warehouse: warehouse || lists.warehouses[0] || "", accounts: matched,
  }) : []), [file, lists, asOf, customerType, category, warehouse, matched]);

  const match = (ledger: string, code: string) => {
    const next = { ...accounts, [ledger]: code };
    setAccounts(next);
    try {
      localStorage.setItem(KEPT, JSON.stringify(next));
    } catch { /* kept for this visit only */ }
  };

  const download = async (kind: "masters" | "vouchers") => {
    try {
      setBusy(true);
      const res = await axios.get<Blob>(`/v1/api/invoice/tally/${kind}`, { params: { from, to, ...(kind === "masters" ? { opening } : {}) }, responseType: "blob" });
      saveBlob(res.data, `tally-${kind === "masters" ? "ledgers" : "vouchers"}-${from}-${to}.xml`);
    } catch (err) {
      const data = (err as { response?: { data?: unknown } }).response?.data;
      let said = "";
      if (data instanceof Blob) {
        try {
          said = String(JSON.parse(await data.text()).message ?? "").replace(/^\w+: /, "");
        } catch { /* not a message */ }
      }
      ToasterService.error(tx("The file could not be made"), said || errorText(err, "Please try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {importing && (
        <>
          <div className={INTRO}>{tx("In Tally choose Export → Masters → All Masters, format XML, with closing balances as opening and (for bill-wise accounts) bills included. Choose the file here: it becomes ready lists, and each list goes through the usual check before anything is saved.")}</div>
          <div className={`${CARD} space-y-4 p-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className={CARD_TITLE}>{tx("From Tally")}</h2>
                {file && <p className={NOTE}>{name} · {file.ledgers.length} {tx("ledgers")} · {file.items.length} {tx("stock items")}</p>}
              </div>
              <input ref={picker} type="file" accept=".xml" className="hidden" aria-label={tx("Choose Tally file")} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              <button type="button" className={PRIMARY_BUTTON} onClick={() => picker.current?.click()}><Upload className="h-4 w-4" /> {tx("Choose Tally file")}</button>
            </div>
            {file && !lists && <p className={EMPTY}>{t("Loading...")}</p>}
            {file && lists && (
              <>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <label className={NOTE}>{tx("Balances as of")}<input type="date" className={FIELD} value={asOf} max={today()} onChange={(e) => e.target.value && setAsOf(e.target.value)} /></label>
                  <label className={NOTE}>{tx("Customer type")}
                    <select className={FIELD} value={customerType} onChange={(e) => setCustomerType(e.target.value)}>{CUSTOMER_TYPES.map((c) => <option key={c} value={c}>{t(c)}</option>)}</select>
                  </label>
                  <label className={NOTE}>{tx("Category for other stock groups")}
                    <select className={FIELD} value={category || lists.categories[0] || ""} onChange={(e) => setCategory(e.target.value)}>{lists.categories.map((c) => <option key={c}>{c}</option>)}</select>
                  </label>
                  <label className={NOTE}>{tx("Warehouse for other godowns")}
                    <select className={FIELD} value={warehouse || lists.warehouses[0] || ""} onChange={(e) => setWarehouse(e.target.value)}>{lists.warehouses.map((w) => <option key={w}>{w}</option>)}</select>
                  </label>
                </div>
                <p className={NOTE}>{tx("Work down the lists in order. Records already in MyTrade under the same name are left out, and their code is used.")}</p>
                <div className={TABLE_BOX}>
                  <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                    <thead className={THEAD}><tr><th className={TH}>{tx("List")}</th><th className={TH}>{tx("Rows")}</th><th className={TH}>{tx("To look at")}</th><th className={TH} /></tr></thead>
                    <tbody className={TBODY}>
                      {made.map((list) => (
                        <tr key={list.type}>
                          <td className={`${TD} whitespace-nowrap font-medium`}>{t(TITLES[list.type])}</td>
                          <td className={TD}>{list.rows.length}</td>
                          <td className={TD}>
                            {list.notes.length > 0 && (
                              <details className={ALERT_WARN}>
                                <summary className="cursor-pointer">{list.notes.length === 1 ? note(list, list.notes[0]) : list.notes.length}</summary>
                                {list.notes.length > 1 && <ul className="mt-1 max-h-40 overflow-y-auto">{list.notes.map((n, i) => <li key={i}>{note(list, n)}</li>)}</ul>}
                              </details>
                            )}
                          </td>
                          <td className={`${TD} whitespace-nowrap text-end`}>
                            {Array.from({ length: Math.ceil(list.rows.length / PART) }, (_, part) => (
                              <span key={part} className="ms-2 inline-flex gap-2">
                                <button type="button" className={TOOL_BUTTON} aria-label={`${tx("Download Excel")}: ${t(TITLES[list.type])}`} onClick={() => { const f = asFile(list, part); saveBlob(f, f.name); }}>
                                  <Download className="h-3.5 w-3.5" /> Excel{list.rows.length > PART ? ` ${part + 1}` : ""}
                                </button>
                                <button type="button" className={TOOL_BUTTON} onClick={() => onCheck(list.type, asFile(list, part))}>{tx("Check")}</button>
                              </span>
                            ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {others.length > 0 && (
                  <div>
                    <h2 className={CARD_TITLE}>{tx("Accounts")}</h2>
                    <p className={`mb-2 ${NOTE}`}>{tx("Choose the account of each Tally ledger. A ledger without one isn't imported; the difference stays in opening balance equity.")}</p>
                    <div className={`${TABLE_BOX} max-h-[420px]`}>
                      <table className="min-w-full divide-y divide-slate-100 dark:divide-gray-800">
                        <thead className={`sticky top-0 ${THEAD}`}><tr><th className={TH}>{tx("Tally ledger")}</th><th className={TH}>{tx("Group")}</th><th className={TH}>{tx("Balance")}</th><th className={TH}>{tx("Account")}</th></tr></thead>
                        <tbody className={TBODY}>
                          {others.map((l) => (
                            <tr key={l.name}>
                              <td className={`${TD} font-medium`}>{l.name}</td>
                              <td className={TD}>{l.group}</td>
                              <td className={`${TD} whitespace-nowrap`}>{Math.abs(l.opening).toLocaleString()} {l.opening > 0 ? t("Debit") : t("Credit")}</td>
                              <td className={TD}>
                                <select className={FIELD} aria-label={`${tx("Account")}: ${l.name}`} value={matched[l.name] ?? ""} onChange={(e) => match(l.name, e.target.value)}>
                                  <option value="">{tx("Not imported")}</option>
                                  {lists.accounts.map((a) => <option key={a.accountCode} value={a.accountCode}>{a.accountCode} {a.accountName}</option>)}
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
      {canExport && (
        <div className={`${CARD} space-y-3 p-4`}>
          <h2 className={CARD_TITLE}>{tx("To Tally")}</h2>
          <p className={NOTE}>{tx("Import the ledgers first, then the vouchers, in Tally: Import → Masters and Import → Transactions. Take opening balances once, on the first day of a financial year, and try both on a copy of the company first. Year-end closing entries are left out: Tally closes its years itself.")}</p>
          <div className="flex flex-wrap items-end gap-3">
            <label className={NOTE}>{tx("First day")}<input type="date" className={FIELD} value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
            <label className={NOTE}>{tx("Last day")}<input type="date" className={FIELD} value={to} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
            <label className="flex h-9 items-center gap-2 text-sm text-slate-700 dark:text-gray-200">
              <input type="checkbox" checked={opening} onChange={(e) => setOpening(e.target.checked)} /> {tx("With opening balances on the first day")}
            </label>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => download("masters")}><Download className="h-4 w-4" /> {tx("1. Ledgers")}</button>
            <button type="button" className={SECONDARY_BUTTON} disabled={busy} onClick={() => download("vouchers")}><Download className="h-4 w-4" /> {tx("2. Vouchers")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
