import { Link } from "react-router-dom";
import { CARD, CARD_TITLE } from "../pages/Payroll/hrmsUi";
import { moduleName } from "../pages/company/adoptionShared";
import { NOTE } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Adoption: the modules to start with next. Shows nothing while the check is off. */

interface View { on: boolean; group: "INDUSTRY" | "ALL" | "NONE"; used: number; modules: number; next: { module: string; percent: number | null; people: number }[] }

const START: Record<string, string> = {
  CRM: "/leads", PURCHASE: "/purchase-service/orders", SALES: "/sales-orders", INVOICE: "/invoices", INVENTORY: "/stock-level", HRM: "/employeeSalary", DELIVERY: "/delivery-runs", PRODUCT_CATALOGUE: "/common/products",
};

export default function NextFeature() {
  const view = useCheck<View>("/v1/api/user/adoption/next");
  if (!view?.on) return null;
  return (
    <section className={`${CARD} p-4`} data-smart-check="next-feature">
      <h2 className={CARD_TITLE}>{st("What to start with next")}</h2>
      {view.next.length === 0 ? <p className={NOTE}>{st("Every module you have was used in the last 4 weeks.")}</p> : (
        <ol className="mt-2 space-y-2">
          {view.next.map((n) => (
            <li key={n.module} className="text-sm text-slate-700 dark:text-gray-200">
              {START[n.module] ? <Link to={START[n.module]} className="font-semibold text-cyan-700 underline dark:text-cyan-400">{moduleName(n.module)}</Link> : <b>{moduleName(n.module)}</b>}
              <span className={`block ${NOTE}`}>
                {[n.percent !== null && (view.group === "INDUSTRY" ? st("used by about {p}% of companies in your industry", { p: n.percent }) : st("used by about {p}% of other companies", { p: n.percent })),
                  n.people === 0 ? st("nobody has the right to it yet: give it in Users & Roles") : st("people with the right to it: {n}", { n: n.people })].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ol>
      )}
      <p className={`mt-2 ${NOTE}`}>{st("Modules you have that nobody worked in for 4 weeks (used now: {n} of {all}). Of other companies only a rounded share is shown, never for fewer than 5.", { n: view.used, all: view.modules })}</p>
    </section>
  );
}
