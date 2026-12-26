import { ReactNode } from "react";
import { formatDate } from "../company/format";
import { Box, useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** On a service ticket: the claim held against the serial, its sale, the warranty dates and earlier claims. Shows nothing while off. */

interface Finding { code: string; text: string | null; date: string | null; days: number | null }
interface View {
  on: boolean; claim: boolean; coverage: string | null; findings: Finding[]; hidden: number; sameProduct: number; unread: boolean;
  earlier: { id: number; ticketNumber: string; opened: string; category: string; status: string; resolution: string | null }[];
}

// A finding this version doesn't know yet is left out
const text = (f: Finding): string | null => {
  const vars = { name: f.text ?? "?", date: f.date ? formatDate(f.date) : "?", n: f.days ?? 0 };
  switch (f.code) {
    case "ENDED": return st("The warranty ended on {date}, {n} days before this ticket was opened.", vars);
    case "BEFORE_SALE": return st("This ticket is older than the sale: the serial was sold on {date}.", vars);
    case "OTHER_CUSTOMER": return st("The serial was sold to {name}, not to this customer.", vars);
    case "OTHER_PRODUCT": return f.text ? st("The serial belongs to another product: {name}.", vars) : st("The serial belongs to another product.");
    case "OTHER_INVOICE": return st("The serial was sold on invoice {name}, not on the one named here.", vars);
    case "NOT_SOLD": return st("Inventory has this unit in stock, and no invoice sold it.");
    case "RETURNED": return st("Inventory shows this unit as back in stock or returned.");
    case "UNKNOWN_SERIAL": return st("Neither inventory nor any invoice knows this serial. Check how it was typed.");
    default: return null;
  }
};

export default function WarrantyClaim({ ticketId }: { ticketId: number }) {
  const view = useCheck<View>(`/v1/api/crm/tickets/${ticketId}/warranty-check`);
  if (!view?.on || !view.claim) return null;
  const lines: ReactNode[] = view.findings.map(text).filter((l): l is string => l !== null);
  if (view.earlier.length > 0) {
    lines.push(
      <>{st("Earlier claims on this serial: {n}.", { n: view.earlier.length + view.hidden })}
        {view.earlier.map((c) => (
          <span key={c.id} className="block"><bdi className="font-medium">{c.ticketNumber}</bdi>, {formatDate(c.opened)}{c.resolution ? <>: <bdi>{c.resolution.length > 120 ? `${c.resolution.slice(0, 120)}…` : c.resolution}</bdi></> : ""}</span>
        ))}
        {view.hidden > 0 && <span className="block">{st("not listed: {n}", { n: view.hidden })}</span>}
      </>);
  } else if (view.hidden > 0) {
    lines.push(st("Earlier claims on this serial that you can't open: {n}.", { n: view.hidden }));
  }
  if (view.sameProduct > 0) lines.push(st("This customer's other claims on the same product in the year before: {n}.", { n: view.sameProduct }));
  const since = view.findings.find((f) => f.code === "ENDED_SINCE");
  const notes = [
    since?.date ? st("The warranty ended on {date}, but this ticket was opened in time.", { date: formatDate(since.date) }) : "",
    view.unread ? st("Some of it couldn't be read just now, so this check is not complete.") : "",
  ].filter(Boolean);
  if (lines.length === 0) {
    if (view.unread) return <Box name="warranty-claim" tone="note" title={st("Warranty claim check")} lines={notes} />;
    return <Box name="warranty-claim" tone="fine" title={st("Warranty claim check")}
      lines={[...notes, view.coverage === "UNKNOWN" ? st("Nothing speaks against it, but its warranty period is not known.") : st("Serial, sale and dates fit, and there is no earlier claim on it.")]} />;
  }
  return <Box name="warranty-claim" tone="warn" title={st("Check this claim first")} lines={[...lines, ...notes]} after={st("By fixed rules, from your own records. The decision is yours.")} />;
}
