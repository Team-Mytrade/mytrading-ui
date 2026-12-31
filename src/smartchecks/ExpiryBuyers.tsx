import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { hasPermission, pageDenied } from "../access/access";
import { formatNumber } from "../company/format";
import { NOTE, WARN } from "./FoldBox";
import { st } from "./smartCheckWords";

/** Near Expiry: who might buy a batch that won't sell in time (smart check inventory.expiry-actions). Asked only when opened, with the right to read sales orders. */

interface Buyer {
  customerId: number; code: string | null; name: string | null; kind: "DUE" | "STOPPED" | "LATER" | "SOME"; total: number; times: number; daysAgo: number;
  quantity: number | null; unitCode: string | null; everyDays: number | null; dueIn: number | null; onHold: boolean;
}
interface View { on: boolean; bought: number; tooShort: number; closed: number; more: number; customersRead: boolean; buyers: Buyer[] }

const n = (v: number | null) => `\u2066${formatNumber(v ?? 0, 3)}\u2069`;

function Why({ b }: { b: Buyer }) {
  if (b.kind === "SOME") return <>{st("bought on {t} days in the last year, {q} units in all, last {d} days ago", { t: b.times, q: n(b.total), d: b.daysAgo })}</>;
  const takes = b.unitCode ? `${n(b.quantity)} ${b.unitCode}` : st("{q} units", { q: n(b.quantity) });
  const usual = st("usually takes {q} every {e} days", { q: takes, e: b.everyDays ?? 0 });
  if (b.kind === "STOPPED") return <>{st("took {q} every {e} days, then stopped {d} days ago", { q: takes, e: b.everyDays ?? 0, d: b.daysAgo })}</>;
  return <>{usual}, {b.dueIn ? st("due again in about {d} days", { d: b.dueIn }) : st("due now")}</>;
}

export default function ExpiryBuyers({ productId, daysLeft }: { productId: number; daysLeft: number }) {
  const { access } = useContext(AuthContext);
  const allowed = (hasPermission(access, "SALES:VIEW") || hasPermission(access, "SALES:ADMIN")) && !pageDenied(access, "/sales-orders", "VIEW");
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    setView(null);
    setFailed(false);
    axios.get<View>("/v1/api/sales/sales-orders/expiry-buyers", { params: { productId, daysLeft } })
      .then((r) => { if (current) setView(r.data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [open, productId, daysLeft]);

  if (!allowed) return null;
  return (
    <div className="mt-1" data-expiry-buyers={productId}>
      <button type="button" className="font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? st("Hide who might buy") : st("Who might buy")}
      </button>
      {open && failed && <p className={WARN} role="alert">{st("The customers couldn't be looked up. Close this and try again.")}</p>}
      {open && !view && !failed && <p className={NOTE} role="status">{st("Looking through past orders…")}</p>}
      {open && view?.on && (
        <div className="mt-1 space-y-1">
          {view.buyers.length > 0 ? (
            <ul className="space-y-1">
              {view.buyers.map((b) => (
                <li key={b.customerId} data-buyer={b.kind}>
                  <Link to={`/crm-view/customers/${b.customerId}`} className="font-medium text-cyan-700 hover:underline dark:text-cyan-400"><bdi>{b.name || b.code || `#${b.customerId}`}</bdi></Link>{" "}
                  <Why b={b} />
                  {b.onHold && <> · <span className={WARN}>{st("on credit hold")}</span></>}
                </li>
              ))}
            </ul>
          ) : <p>{view.bought ? st("None of the customers who bought it can take this batch.") : st("No customer bought it in the last year.")}</p>}
          <p className={NOTE}>
            {view.more > 0 && <>{st("{n} more customers bought it.", { n: view.more })} </>}
            {view.tooShort > 0 && <>{st("Left out, they need more shelf life: {n}.", { n: view.tooShort })} </>}
            {view.closed > 0 && <>{st("Left out, inactive or blocked: {n}.", { n: view.closed })} </>}
            {view.customersRead
              ? view.buyers.length > 0 && st("The regular customers' usual orders are already in the sales pace, so offer them more, or earlier.")
              : st("The customers' own records couldn't be read, so check their status and the shelf life they need.")}
          </p>
        </div>
      )}
    </div>
  );
}
