import { useEffect, useState } from "react";
import axios from "axios";
import { formatMoney, formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";

interface RequisitionItem {
  id?: number;
  productCode?: string | null;
  productName?: string | null;
  quantity?: number | null;
  unitOfMeasure?: string | null;
  estimatedUnitCost?: number | null;
  remarks?: string | null;
}

/**
 * What a requisition asks for: product, quantity, and the estimated cost and remarks when any line has them.
 * compact, for a small popup: the unit cost goes under the quantity.
 */
export function RequisitionItemsTable({ items: value, compact = false }: { items: unknown; compact?: boolean }) {
  const items = Array.isArray(value) ? (value as RequisitionItem[]) : [];
  if (!items.length) return <p className="text-sm text-gray-500 dark:text-gray-400">{t("No items")}</p>;

  const cost = (item: RequisitionItem) => Number(item.estimatedUnitCost) || 0;
  const priced = items.some((item) => cost(item) > 0);
  const total = items.reduce((sum, item) => sum + cost(item) * (Number(item.quantity) || 0), 0);

  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-gray-200 dark:border-gray-700" data-requisition-items>
      <table className="w-full text-sm text-gray-800 dark:text-gray-100">
        <thead className="bg-gray-50 text-xs font-semibold text-gray-500 dark:bg-gray-800 dark:text-gray-400">
          <tr>
            <th className="px-3 py-2 text-start">{t("Product")}</th>
            <th className="px-3 py-2 text-end">{t("Quantity")}</th>
            {priced && !compact && <th className="px-3 py-2 text-end">{t("Estimated unit cost")}</th>}
            {priced && <th className="px-3 py-2 text-end">{t("Estimated total")}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
          {items.map((item, index) => (
            <tr key={item.id ?? index} className="align-top">
              <td className="px-3 py-2 text-start">
                <span className="block break-words font-medium">{item.productName || item.productCode || "--"}</span>
                {item.productName && item.productCode && <span className="block text-xs text-gray-500 dark:text-gray-400">{item.productCode}</span>}
                {item.remarks && <span className="block break-words text-xs text-gray-500 dark:text-gray-400">{item.remarks}</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-end">
                {formatNumber(item.quantity ?? 0)} {item.unitOfMeasure ? t(item.unitOfMeasure) : ""}
                {compact && cost(item) > 0 && <span className="block text-xs text-gray-500 dark:text-gray-400">× {formatMoney(cost(item))}</span>}
              </td>
              {priced && !compact && <td className="whitespace-nowrap px-3 py-2 text-end">{cost(item) > 0 ? formatMoney(cost(item)) : "--"}</td>}
              {priced && <td className="whitespace-nowrap px-3 py-2 text-end">{cost(item) > 0 ? formatMoney(cost(item) * (Number(item.quantity) || 0)) : "--"}</td>}
            </tr>
          ))}
        </tbody>
        {priced && items.length > 1 && (
          <tfoot className="border-t border-gray-200 font-semibold dark:border-gray-700">
            <tr>
              <td className="px-3 py-2 text-start" colSpan={compact ? 2 : 3}>{t("Total")}</td>
              <td className="whitespace-nowrap px-3 py-2 text-end">{formatMoney(total)}</td>
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** The requester's name; those who may not read the employees see the employee's ID. */
function RequesterName({ id }: { id: number }) {
  const [name, setName] = useState("");
  useEffect(() => {
    let cancelled = false;
    setName("");
    axios.get<{ id: number; firstName?: string; lastName?: string }[]>("/v1/api/common/employee/active", { quiet: true } as object)
      .then(({ data }) => {
        const found = Array.isArray(data) ? data.find((employee) => employee.id === id) : undefined;
        if (!cancelled && found) setName([found.firstName, found.lastName].filter(Boolean).join(" "));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [id]);
  return <>{name || t("Employee {id}", { id })}</>;
}

/** The requester and the items, in the requisition's details drawer. */
export default function RequisitionItems({ row: record }: { row: object }) {
  const row = record as { userId?: unknown; items?: unknown };
  const requester = Number(row.userId) || 0;
  const count = Array.isArray(row.items) ? row.items.length : 0;
  return (
    <section className="record-detail-dashboard__section">
      <div className="record-detail-dashboard__section-heading">
        <div>
          {requester > 0 && <p>{t("Requester")}: <RequesterName id={requester} /></p>}
          <h3>{t("Items")}</h3>
        </div>
        <span>{count}</span>
      </div>
      <RequisitionItemsTable items={row.items} />
    </section>
  );
}
