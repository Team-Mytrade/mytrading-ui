import { formatMoney, formatNumber } from "../company/format";
import { FoldBox, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Price lists → Trade schemes: what each scheme of the last 180 days really did (smart check pos.promo-effect). */

type Status = "TOO_LITTLE" | "NO_LIFT" | "LIFT";
interface Effect {
  code: string; name: string; kind: string | null; from: string; to: string | null; running: boolean; days: number; beforeFrom: string; beforeDays: number;
  unitsBefore: number; unitsDuring: number; perDayBefore: number; perDayDuring: number; liftPercent: number | null; extraUnits: number; pulledForward: number;
  perDayAfter: number | null; currencyCode: string | null; pricePaid: number | null; extraValue: number | null; takenFromOthers: number; categories: string[];
  netGain: number | null; discountGiven: number; freeUnits: number; freeValue: number; givenAway: number | null; paidForItself: boolean | null; status: Status;
}
interface View { on: boolean; categoriesUnavailable: boolean; result: { today: string; schemes: Effect[] } | null }

const TH = "px-2 py-1.5 text-start text-xs font-semibold text-slate-500 dark:text-gray-400";
const CELL = "px-2 py-1.5 align-top text-xs";
const PLAIN = "text-slate-700 dark:text-gray-200";
const TD = `${CELL} ${PLAIN}`;
const NUM = `${TD} text-end tabular-nums`;

export default function PromoEffect() {
  const view = useCheck<View>("/v1/api/sales/schemes/effect");
  if (!view?.on || !view.result || view.result.schemes.length === 0) return null;
  const list = view.result.schemes;
  const money = (v: number | null, e: Effect) => v == null ? "—" : formatMoney(v, { currency: e.currencyCode || undefined });
  const lost = list.filter((e) => e.paidForItself === false).length;
  const summary = lost > 0 ? st("{n} of {all} schemes gave away more than they brought in", { n: lost, all: list.length })
    : st("{all} schemes measured", { all: list.length });
  const verdict = (e: Effect) => e.status === "TOO_LITTLE" ? st("Too little sold to tell")
    : e.status === "NO_LIFT" ? st("No real lift")
      : e.paidForItself === true ? st("Paid for itself") : e.paidForItself === false ? st("Gave away more than it brought in") : st("Lifted sales");
  const tone = (e: Effect) => e.paidForItself === false || e.status === "NO_LIFT" ? "text-rose-700 dark:text-rose-400"
    : e.paidForItself === true ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-gray-400";
  return (
    <div className="mt-4">
      <FoldBox name="promo-effect" title={st("Scheme effect")} summary={summary} warn={lost > 0}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs" data-promo-effect>
            <thead>
              <tr>
                <th className={TH}>{st("Scheme")}</th>
                <th className={`${TH} text-end`}>{st("A day before → during")}</th>
                <th className={`${TH} text-end`}>{st("Extra sales")}</th>
                <th className={`${TH} text-end`}>{st("Taken from others")}</th>
                <th className={`${TH} text-end`}>{st("Given away")}</th>
                <th className={TH}>{st("Verdict")}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((e) => (
                <tr key={e.code} className="border-t border-slate-100 dark:border-gray-800">
                  <td className={TD}>
                    <b><bdi>{e.code}</bdi></b> <span className="text-slate-500"><bdi>{e.name}</bdi></span>
                    <div className={NOTE}>
                      {e.running ? st("{from} on, {days} days so far", { from: e.from, days: e.days }) : st("{from} to {to}, {days} days", { from: e.from, to: e.to ?? "", days: e.days })}
                    </div>
                  </td>
                  <td className={NUM}>
                    {formatNumber(e.perDayBefore, 1)} → {formatNumber(e.perDayDuring, 1)}
                    <div className={NOTE}>{e.liftPercent == null ? "—" : `${e.liftPercent > 0 ? "+" : ""}${e.liftPercent}%`}</div>
                  </td>
                  <td className={NUM}>
                    {money(e.extraValue, e)}
                    <div className={NOTE}>
                      {st("{units} units", { units: formatNumber(e.extraUnits, 1) })}
                      {e.pulledForward > 0 && <> · {st("{units} bought early", { units: formatNumber(e.pulledForward, 1) })}</>}
                    </div>
                  </td>
                  <td className={NUM}>
                    {e.takenFromOthers > 0 ? money(e.takenFromOthers, e) : "—"}
                    {e.categories.length > 0 && <div className={NOTE}><bdi>{e.categories.join(", ")}</bdi></div>}
                  </td>
                  <td className={NUM}>
                    {e.givenAway == null ? st("Credit notes") : money(e.givenAway, e)}
                    {e.freeUnits > 0 && <div className={NOTE}>{st("{units} free", { units: formatNumber(e.freeUnits, 1) })}</div>}
                  </td>
                  <td className={`${CELL} font-medium ${tone(e)}`}>
                    {verdict(e)}
                    {e.netGain != null && e.status !== "TOO_LITTLE" && <div className={NOTE}>{st("Net gain {gain}", { gain: money(e.netGain, e) })}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {view.categoriesUnavailable && <p className={`${NOTE} mt-2`}>{st("The product catalogue couldn't be read, so nothing is taken from other products this time.")}</p>}
        <p className={`${NOTE} mt-2`}>
          {st("Paid units a day of the scheme's products, for its customers, during the scheme against the days just before it (as many as it ran, 28 to 90). Extra sales = the rise × its days, less any dip in the 14 days after it ended (sales bought early), × the price paid during. Taken from others: what the other products of the same categories lost a day, at their price before. Given away: the discount on its lines and free goods at the price paid; period rebates go by credit note and aren't counted here. Net of tax, in the scheme's currency. Under 5 units before or during is too little to tell; under 10% up is no real lift. Other things that changed at the same time (season, stock, prices) aren't taken out. It changes nothing.")}
        </p>
      </FoldBox>
    </div>
  );
}
