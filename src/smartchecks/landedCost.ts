import { st } from "./smartCheckWords";

// Smart check trade.landed-estimate on a tender's pricing: which of its costs already have freight and duty in them.

/** unitCost: in the tender's currency, freight and duty included; null with a problem or without an exchange rate. without: charges that aren't known. */
export interface Landed { unitCost: number | null; percent: number | null; mode: string | null; incoterm: string | null; shipment: string | null; without: string[]; problem: string | null }
export interface LandedOption { unitCost: number | null; landed?: Landed | null }
export interface Choice<T> { option: T; landed: boolean; cost: number | null }

const KIND: Record<string, string> = { FREIGHT: "Freight", INSURANCE: "Insurance", CLEARING: "Clearing and handling" };

/** The cost in the store, freight at least included; null when it isn't known. */
export const inStore = (o: LandedOption) => (o.landed && !o.landed.problem && !o.landed.without.includes("FREIGHT") ? o.landed.unitCost : null);

/** A price from abroad whose freight and duty aren't known: it looks cheaper than it is. */
export const halfKnown = (o: LandedOption) => !!o.landed && inStore(o) == null;

/** False when the vendor pays it all: the price is the cost. */
const dearer = (o: LandedOption) => (o.landed?.percent ?? 0) > 0;

/** What a person can choose: a price from abroad twice, as it costs in the store and as it was paid or quoted. */
export const choicesOf = <T extends LandedOption>(options: T[]): Choice<T>[] => options.flatMap((option) => {
  const cost = inStore(option);
  const plain = { option, landed: false, cost: option.unitCost };
  return cost != null && dearer(option) ? [{ option, landed: true, cost }, plain] : [plain];
});

/** The lowest by what each costs in the store; one that is only half known counts when there is nothing else. */
export const lowestOf = <T extends LandedOption>(options: T[]): Choice<T> | null => {
  const each = options.map((option) => choicesOf([option])[0]).filter((c) => c.cost != null);
  const sure = each.filter((c) => !halfKnown(c.option));
  return (sure.length ? sure : each).reduce<Choice<T> | null>((a, b) => (a && (a.cost as number) <= (b.cost as number) ? a : b), null);
};

/** Beside a choice in the list, and in the note kept with the cost. */
export const landedLabel = (c: Choice<LandedOption>) => {
  if (!c.landed) return c.option.landed && (halfKnown(c.option) || dearer(c.option)) ? st("without freight and duty") : null;
  const without = c.option.landed?.without ?? [];
  return without.length ? st("in your store, without: {missing}", { missing: without.map((k) => st(KIND[k] ?? k)).join(st(", ")) }) : st("in your store, with freight and duty");
};
