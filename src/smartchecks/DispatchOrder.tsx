import { formatDate } from "../company/format";
import { FoldBox, Group, NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Sales orders: which confirmed order to dispatch first. Shows nothing while the check is off. */

interface Item { orderId: number; orderNumber: string; customerName: string | null; promised: string | null; due: "LATE" | "TODAY" | "SOON" | "LATER" | "NONE"; reserved: boolean; regular: boolean; lines: number }
interface View { on: boolean; total: number; late: number; preparing: number; items: Item[] }

const why = (i: Item) => {
  const date = i.promised ? formatDate(i.promised) : "";
  const due = i.due === "LATE" ? st("late: promised for {date}", { date }) : i.due === "TODAY" ? st("promised for today") : i.due === "NONE" ? st("no promised date") : st("promised for {date}", { date });
  return [due, !i.reserved && st("stock not reserved"), i.regular && st("regular customer"), st("lines to go: {n}", { n: i.lines })].filter(Boolean).join(" · ");
};

export default function DispatchOrder({ onOpen, version }: { onOpen: (orderId: number) => void; version?: string }) {
  const view = useCheck<View>(`/v1/api/sales/dispatch-priority${version ? `?v=${encodeURIComponent(version)}` : ""}`);
  if (!view?.on || (view.total === 0 && view.preparing === 0)) return null;
  return (
    <FoldBox name="dispatch-order" title={st("Dispatch first")} warn={view.late > 0}
      summary={[st("Orders to dispatch: {n}", { n: view.total }), view.late > 0 && st("late: {n}", { n: view.late })].filter(Boolean).join(" · ")}>
      <Group items={view.items.map((i, at) => ({ key: i.orderId, node: (
        <span className="flex gap-2">
          <span className="w-5 shrink-0 text-end font-semibold text-slate-500">{at + 1}</span>
          <span className="min-w-0">
            <button type="button" className="text-sm font-medium text-cyan-700 underline dark:text-cyan-400" onClick={() => onOpen(i.orderId)}><bdi dir="ltr">{i.orderNumber}</bdi></button>
            {i.customerName ? <> · <bdi>{i.customerName}</bdi></> : null}
            <span className="block">{why(i)}</span>
          </span>
        </span>) }))} />
      {view.total > view.items.length && <p className={`mt-2 ${NOTE}`}>{st("The first {n} are listed.", { n: view.items.length })}</p>}
      <p className={`mt-2 ${NOTE}`}>
        {st("Past their promised date first, then today, the next 3 days, later and no date. Within each: stock reserved first, then regular customers (12 orders or more in 12 months). Credit was checked when they were confirmed.")}
        {view.preparing > 0 ? ` ${st("Already on a draft dispatch, so not listed: {n}.", { n: view.preparing })}` : ""}
      </p>
    </FoldBox>
  );
}
