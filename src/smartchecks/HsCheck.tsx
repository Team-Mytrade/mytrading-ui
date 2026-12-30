import { ReactNode } from "react";
import { formatDate, formatMoney, formatNumber } from "../company/format";
import { FoldBox, Group, Name, NOTE, WARN } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

interface Finding {
  purchaseOrderLineItemId: number; productCode: string | null; productName: string | null; problem: "NO_CODE" | "SHORT" | "OTHER_CODE" | "RATE";
  code: string | null; from: "SAME_PRODUCT" | "LIKE_PRODUCTS" | "TARIFF" | null; hint: string | null; times: number; outOf: number;
  entryNumber: string | null; entryDate: string | null; rateNow: number | null; rate: number | null; rateFrom: "TARIFF" | "ENTRY" | "DEFAULT" | "TYPED" | null;
  setRate: number | null; extra: number | null;
}
interface View { on: boolean; entries: number; lines: number; findings: Finding[] }
type Typed = Record<number, { hsCode: string; dutyRate: string }>;

const ltr = (v: string) => `\u2066${v}\u2069`;
const pc = (v: number | null) => ltr(`${formatNumber(v ?? 0, 3)}%`);

/**
 * Smart check trade.hs-duty on a draft customs declaration: HS codes and duty rates against the company's own posted
 * entries and tariff. `use` types a suggestion into the draft; saving the draft works the duty out. `version` changes after a save.
 */
export default function HsCheck({ declarationId, version, typed, use }: {
  declarationId: number; version: number; typed: Typed; use: (lineId: number, patch: { hsCode?: string; dutyRate?: string }) => void;
}) {
  const view = useCheck<View>(`/v1/api/purchase/customs/declarations/${declarationId}/hs-check?v=${version}`);
  if (!view?.on) return null;
  const { findings } = view;

  const problem = (f: Finding) => {
    switch (f.problem) {
      case "NO_CODE": return st("No HS code");
      case "SHORT": return st("The HS code has fewer than 6 digits");
      case "OTHER_CODE": return st("Declared under another HS code last time");
      default: return st("Customs took another duty rate last time");
    }
  };
  const entry = (f: Finding) => (f.entryNumber ? st("entry {number}, {date}", { number: ltr(f.entryNumber), date: formatDate(f.entryDate) }) : "");
  const why = (f: Finding): ReactNode => {
    if (f.problem === "RATE") return <>{st("{rate} was charged on", { rate: pc(f.rate) })} {entry(f)}</>;
    if (f.from === "SAME_PRODUCT") return <>{st("As this product was declared")}: {entry(f)}</>;
    if (f.from === "LIKE_PRODUCTS") return <>{st("{n} of {all} products named like it have it", { n: f.times, all: f.outOf })}, {st("such as")} <bdi>{f.hint}</bdi></>;
    return <>{st("From your HS tariff")}: <bdi>{f.hint}</bdi></>;
  };
  const rate = (f: Finding) => {
    if (f.rate == null || f.rateFrom === "TYPED" || f.problem === "RATE") return null;
    const from = f.rateFrom === "TARIFF" ? st("from your HS tariff") : f.rateFrom === "ENTRY" ? st("as on the last entry with this code") : st("your default rate");
    return <>{st("Duty")} {pc(f.rate)}, {from}</>;
  };
  const taken = (f: Finding) => {
    const now = typed[f.purchaseOrderLineItemId];
    return !!now && now.hsCode.replace(/[\s.-]/g, "") === f.code && (f.setRate == null || (now.dutyRate.trim() !== "" && Number(now.dutyRate) === Number(f.setRate)));
  };

  return (
    <FoldBox name="hs-duty" title={st("HS codes and duty")} warn={findings.length > 0}
      summary={findings.length ? st("To look at: {n} of {all} products", { n: findings.length, all: view.lines })
        : st("Nothing to look at, by your last {n} posted entries and your HS tariff", { n: view.entries })}>
      <Group items={findings.map((f) => ({
        key: f.purchaseOrderLineItemId,
        node: (
          <div className="flex flex-wrap items-start justify-between gap-2" data-hs-line={f.productCode ?? ""}>
            <div className="min-w-0 space-y-0.5">
              <div><Name>{`${f.productCode ?? ""} ${f.productName ?? ""}`.trim() || "—"}</Name> · <span className={WARN}>{problem(f)}</span></div>
              {f.code ? (
                <>
                  {f.problem !== "RATE" && <div>{st("HS code")} <b>{ltr(f.code)}</b> · {why(f)}</div>}
                  {f.problem === "RATE" ? <div>{why(f)}</div> : rate(f) && <div>{rate(f)}</div>}
                  {!!f.extra && <div>{st(f.extra > 0 ? "The duty would be {amount} more" : "The duty would be {amount} less", { amount: ltr(formatMoney(Math.abs(f.extra))) })}</div>}
                </>
              ) : <div>{st("Nothing in your posted entries or HS tariff is like it. Ask your customs broker.")}</div>}
            </div>
            {f.code && (taken(f) ? <span className={NOTE}>{st("Typed in: work it out again")}</span> : (
              <button type="button" className="shrink-0 text-xs font-medium text-cyan-700 underline dark:text-cyan-400"
                onClick={() => use(f.purchaseOrderLineItemId, { ...(f.problem === "RATE" ? {} : { hsCode: f.code! }), ...(f.setRate == null ? {} : { dutyRate: String(f.setRate) }) })}>
                {st(f.problem === "RATE" ? "Use this rate" : "Use this code")}
              </button>
            ))}
          </div>
        ),
      }))} />
      <p className={`mt-2 ${NOTE}`}>
        {st("From your own posted entries of the last 3 years ({n}) and your HS tariff, not an official tariff. The HS code decides the duty, so confirm it with your customs broker.", { n: view.entries })}
      </p>
    </FoldBox>
  );
}
