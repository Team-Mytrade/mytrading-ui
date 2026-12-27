import React, { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { PieChart } from "lucide-react";
import { language, t } from "../../i18n/i18n";
import { formatMoney } from "../../company/format";
import { Modal } from "../../components/ui/modal";

// Spend analysis (smart check purchase.spend-analysis): the server sends figures, the wording is here so it reads in Arabic.

interface SpendOrder { id: number; number: string; date: string; total: number }
interface Split { vendorId: number; vendorName: string; createdBy: string | null; limitKind: "OWN" | "SECOND"; limit: number; total: number; orders: SpendOrder[] }
interface VendorPrice { vendorId: number; vendorName: string; price: number; quantity: number; amount: number }
interface PriceSpread { productId: number; productCode: string | null; productName: string; bestVendor: string; bestPrice: number; spreadPercent: number; saving: number; vendors: VendorPrice[] }
interface OffContract { orderId: number; poNumber: string; date: string; vendorName: string; productName: string; paid: number; contractPrice: number; contractId: number; contractNumber: string; contractVendor: string; extra: number }
interface VendorSpend { vendorId: number; vendorName: string; amount: number; share: number; orders: number }
export interface SpendAnalysis {
  on: boolean; from: string | null; to: string | null; totalSpend: number | null; minimum: number | null; ownLimit: number | null; secondLimit: number | null;
  splits: Split[]; prices: PriceSpread[]; offContract: OffContract[]; vendors: VendorSpend[]; leftOut: number;
}

const API = "/v1/api/purchase/purchase-orders/spend-analysis";

const AR: Record<string, string> = {
  "Spend analysis": "تحليل الإنفاق",
  "Purchase orders from {from} to {to}: {total} in all.": "أوامر الشراء من {from} إلى {to}: {total} إجمالًا.",
  "Orders that look split": "أوامر تبدو مقسّمة",
  "{count} orders to {vendor} by {buyer} within a week, each under the {limit} limit, together {total}.":
    "أوامر عددها {count} إلى {vendor} من {buyer} خلال أسبوع، كل منها تحت حد {limit}، ومجموعها {total}.",
  "own-approval": "الموافقة الذاتية",
  "second-approval": "الموافقة الثانية",
  "one buyer": "مشترٍ واحد",
  "No orders look split to stay under an approval limit.": "لا توجد أوامر تبدو مقسّمة للبقاء تحت حد الموافقة.",
  "Set approval limits to look for split orders.": "اضبط حدود الموافقة للبحث عن الأوامر المقسّمة.",
  "Same item, prices far apart": "الصنف نفسه بأسعار متباعدة",
  "{item}: best {price} a unit from {vendor}; prices {spread}% apart. All at the best price would have saved {saving}.":
    "{item}: أفضل سعر {price} للوحدة من {vendor}؛ والأسعار متباعدة بنسبة {spread}%. لو اشتُري كله بأفضل سعر لوُفّر {saving}.",
  "No item was bought from several vendors at prices far apart.": "لم يُشترَ أي صنف من عدة موردين بأسعار متباعدة.",
  "Bought off a rate contract": "مشتريات خارج عقد الأسعار",
  "{order}: {item} from {vendor} at {paid} a unit; contract {contract} with {contractVendor} says {price}. {extra} more.":
    "{order}: {item} من {vendor} بسعر {paid} للوحدة؛ والعقد {contract} مع {contractVendor} ينص على {price}. أكثر بمقدار {extra}.",
  "Nothing bought above an approved rate contract.": "لا مشتريات فوق عقد أسعار معتمد.",
  "Largest vendors": "أكبر الموردين",
  "{share}% · {count} orders": "{share}% · الأوامر: {count}",
  "{count} orders in a currency with no exchange rate are not counted.": "أوامر عددها {count} بعملة ليس لها سعر صرف لا تُحتسب.",
  "Last 90 days, drafts and cancelled orders left out, in the company's currency at each order's rate. Prices are per base unit before tax and discount. Savings under {min} are left out. Fixed rules; nothing is sent to an AI.":
    "آخر 90 يومًا، دون المسودات والأوامر الملغاة، بعملة الشركة بسعر صرف كل أمر. الأسعار لكل وحدة أساسية قبل الضريبة والخصم. يُستبعد التوفير الأقل من {min}. قواعد ثابتة؛ لا يُرسل شيء إلى ذكاء اصطناعي.",
};

/** Like t(), with the spend analysis's own Arabic first. */
export const sa = (text: string, vars?: Record<string, string | number>): string => {
  const own = language() === "ar" ? AR[text] : undefined;
  if (!own) return t(text, vars);
  return vars ? own.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : own;
};

const money = (v: number | null | undefined) => formatMoney(Number(v ?? 0));
const orderLink = (id: number, number: string) => `/purchase-service/orders?purchaseOrderId=${id}&poNumber=${encodeURIComponent(number)}`;

export const findingCount = (a: SpendAnalysis | null) => (a?.on ? a.splits.length + a.prices.length + a.offContract.length : 0);

/** The analysis; null while loading, when it couldn't be read, or when the check is off (the button is then hidden). */
export const useSpendAnalysis = (): SpendAnalysis | null => {
  const [analysis, setAnalysis] = useState<SpendAnalysis | null>(null);
  useEffect(() => {
    axios.get<SpendAnalysis>(API).then((r) => setAnalysis(r.data?.on ? r.data : null)).catch(() => setAnalysis(null));
  }, []);
  return analysis;
};

const H3 = "mb-1.5 text-sm font-semibold text-slate-800 dark:text-gray-100";
const NONE = "text-sm text-emerald-700";

export const SpendAnalysisDialog: React.FC<{ analysis: SpendAnalysis; open: boolean; onClose: () => void }> = ({ analysis: a, open, onClose }) => (
  <Modal isOpen={open} onClose={onClose} className="m-4 max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6">
    <div className="space-y-5" data-testid="spend-analysis">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white"><PieChart className="h-5 w-5 text-cyan-600" /> {sa("Spend analysis")}</h2>
        <p className="text-sm text-slate-500">{sa("Purchase orders from {from} to {to}: {total} in all.", { from: a.from ?? "", to: a.to ?? "", total: money(a.totalSpend) })}</p>
      </div>

      <section>
        <h3 className={H3}>{sa("Orders that look split")}</h3>
        {a.ownLimit == null && a.secondLimit == null ? <p className="text-sm text-slate-500">{sa("Set approval limits to look for split orders.")}</p>
          : a.splits.length === 0 ? <p className={NONE}>{sa("No orders look split to stay under an approval limit.")}</p> : (
            <ul className="space-y-2">
              {a.splits.map((s) => (
                <li key={s.orders[0].id} className="rounded-lg border border-rose-100 bg-rose-50/50 px-3 py-2 text-sm dark:border-gray-800 dark:bg-[#2a2222]">
                  <p>{sa("{count} orders to {vendor} by {buyer} within a week, each under the {limit} limit, together {total}.", {
                    count: s.orders.length, vendor: s.vendorName, buyer: s.createdBy ?? sa("one buyer"),
                    limit: `${sa(s.limitKind === "OWN" ? "own-approval" : "second-approval")} ${money(s.limit)}`, total: money(s.total),
                  })}</p>
                  <p className="mt-1 flex flex-wrap gap-3 text-xs">
                    {s.orders.map((o) => (
                      <span key={o.id}><Link className="font-medium text-cyan-700 hover:underline" to={orderLink(o.id, o.number)} onClick={onClose}>{o.number}</Link> {o.date} · {money(o.total)}</span>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          )}
      </section>

      <section>
        <h3 className={H3}>{sa("Same item, prices far apart")}</h3>
        {a.prices.length === 0 ? <p className={NONE}>{sa("No item was bought from several vendors at prices far apart.")}</p> : (
          <ul className="space-y-2">
            {a.prices.map((p) => (
              <li key={p.productId} className="rounded-lg border border-amber-100 bg-amber-50/50 px-3 py-2 text-sm dark:border-gray-800 dark:bg-[#2a2622]">
                <p>{sa("{item}: best {price} a unit from {vendor}; prices {spread}% apart. All at the best price would have saved {saving}.", {
                  item: p.productCode ? `${p.productCode} · ${p.productName}` : p.productName, price: money(p.bestPrice), vendor: p.bestVendor,
                  spread: p.spreadPercent, saving: money(p.saving),
                })}</p>
                <p className="mt-1 flex flex-wrap gap-3 text-xs text-slate-600 dark:text-gray-300">
                  {p.vendors.map((v) => <span key={v.vendorId}>{v.vendorName}: {money(v.price)} × {v.quantity}</span>)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className={H3}>{sa("Bought off a rate contract")}</h3>
        {a.offContract.length === 0 ? <p className={NONE}>{sa("Nothing bought above an approved rate contract.")}</p> : (
          <ul className="space-y-1.5 text-sm">
            {a.offContract.map((o, i) => (
              <li key={`${o.orderId}-${i}`}>
                <Link className="font-medium text-cyan-700 hover:underline" to={orderLink(o.orderId, o.poNumber)} onClick={onClose}>{o.poNumber}</Link>{" "}
                {sa("{order}: {item} from {vendor} at {paid} a unit; contract {contract} with {contractVendor} says {price}. {extra} more.", {
                  order: o.date, item: o.productName, vendor: o.vendorName, paid: money(o.paid), contract: o.contractNumber,
                  contractVendor: o.contractVendor, price: money(o.contractPrice), extra: money(o.extra),
                })}
              </li>
            ))}
          </ul>
        )}
      </section>

      {a.vendors.length > 0 && (
        <section>
          <h3 className={H3}>{sa("Largest vendors")}</h3>
          <ul className="space-y-1 text-sm">
            {a.vendors.map((v) => (
              <li key={v.vendorId} className="flex items-center gap-3">
                <span className="w-40 truncate">{v.vendorName}</span>
                <span className="h-2 flex-1 rounded bg-slate-100 dark:bg-gray-800"><span className="block h-2 rounded bg-cyan-500" style={{ width: `${Math.min(100, Number(v.share))}%` }} /></span>
                <span className="w-28 text-end font-medium">{money(v.amount)}</span>
                <span className="w-32 text-end text-xs text-slate-500">{sa("{share}% · {count} orders", { share: v.share, count: v.orders })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {a.leftOut > 0 && <p className="text-xs text-amber-700">{sa("{count} orders in a currency with no exchange rate are not counted.", { count: a.leftOut })}</p>}
      <p className="text-xs text-slate-500">
        {sa("Last 90 days, drafts and cancelled orders left out, in the company's currency at each order's rate. Prices are per base unit before tax and discount. Savings under {min} are left out. Fixed rules; nothing is sent to an AI.", { min: money(a.minimum) })}
      </p>
    </div>
  </Modal>
);
