import { FoldBox, Group, NOTE, Name } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Bins: products to move nearer to the start of the pick walk, and those picked together that lie far apart. */

interface Move { productId: number; product: string; times: number; quantity: number; fromBin: string; toBin: string; swapProductId: number | null; swapProduct: string | null; swapTimes: number }
interface Apart { product: string; bin: string; otherProduct: string; otherBin: string; times: number }
interface View { on: boolean; days: number; pickLists: number; moves: Move[]; apart: Apart[] }

const ltr = (s: string) => `\u2066${s}\u2069`;

export default function BinPlacement({ warehouseId }: { warehouseId: string }) {
  const view = useCheck<View>(warehouseId ? `/v1/api/inventory/bins/placement-advice?warehouseId=${warehouseId}` : null);
  if (!view?.on) return null;
  const found = view.moves.length + view.apart.length;
  return (
    <FoldBox name="bin-placement" title={st("Better places for what is picked often")}
      summary={found > 0 ? st("Suggestions: {n}", { n: found }) : view.pickLists === 0 ? st("No pick lists in the last {n} days", { n: view.days }) : st("Nothing to move, from {n} pick lists", { n: view.pickLists })}>
      <Group title={st("Move to a bin sooner on the pick walk")} items={view.moves.map((m) => ({ key: m.productId, node: (
        <><Name>{m.product}</Name>
          <p>{st("From {from} to {to}: {q} units, picked {n} times.", { from: ltr(m.fromBin), to: ltr(m.toBin), q: m.quantity, n: m.times })}{" "}
            {m.swapProductId === null ? st("That bin is empty.") : m.swapProduct ? st("Swap with {item}, picked {n} times.", { item: m.swapProduct, n: m.swapTimes }) : st("Swap with what is in it: it wasn't picked.")}</p></>) }))} />
      <Group title={st("Picked together, but far apart")} items={view.apart.map((a) => ({ key: `${a.product}|${a.otherProduct}`, node: (
        <><Name>{a.product}</Name> ({ltr(a.bin)}) + <Name>{a.otherProduct}</Name> ({ltr(a.otherBin)}) · {st("together on {n} pick lists", { n: a.times })}</>) }))} />
      <p className={`mt-2 ${NOTE}`}>
        {st("From the pick lists of the last {n} days. Bins are compared by their pick order, so keep that as the walk really goes. Weight, size and what may not lie side by side aren't known here: check before you move. Bulk and quarantine bins are left alone.", { n: view.days })}
      </p>
    </FoldBox>
  );
}
