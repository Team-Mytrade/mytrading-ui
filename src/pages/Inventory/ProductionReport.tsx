// What was made, sold as kits and used in a period (INV-4 step 3, backlog 9.3.7).
import React, { useEffect, useState } from "react";
import axios from "axios";
import ReusableTable, { ColumnDef } from "../../components/common/Table";
import LoadProblem from "../../components/common/LoadProblem";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { companyCurrency, formatMoney } from "../../company/format";
import { apiError } from "../../utils/apiError";
import { KitRow, PRODUCTION_API, ProductionReportData, ProductRow, UsedRow, ta } from "./assemblyShared";

const text = "text-sm text-slate-700 dark:text-gray-200";
const muted = "text-xs text-slate-500 dark:text-gray-400";
const right = { headerClassName: "text-right", className: "text-right" };
const money = (v: number | null | undefined) => (v == null ? "—" : formatMoney(v, { currency: companyCurrency() }));
const day = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const ProductionReport: React.FC = () => {
  const [from, setFrom] = useState(() => { const d = new Date(); return day(new Date(d.getFullYear(), d.getMonth(), 1)); });
  const [to, setTo] = useState(() => day(new Date()));
  const [report, setReport] = useState<ProductionReportData | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!from || !to) return;
    let stale = false;
    axios.get<ProductionReportData>(`${PRODUCTION_API}/report`, { params: { from, to } })
      .then((res) => { if (!stale && Array.isArray(res.data?.products)) { setReport(res.data); setError(""); } })
      .catch((err) => { if (!stale) setError(apiError(err, ta("Could not load"))); });
    return () => { stale = true; };
  }, [from, to, retry]);

  const name = (r: { productId: number; productName?: string | null }) => <span className={`${text} font-medium`}>{r.productName ?? r.productId}</span>;
  const number = (v: number) => <span className={text}>{v}</span>;
  const amount = (v: number | null | undefined) => <span className={text}>{money(v)}</span>;
  const one = (actual: number | null | undefined, recipe: number | null | undefined) =>
    <span className={actual != null && recipe != null && actual > recipe * 1.005 ? "text-sm font-semibold text-amber-700" : text}>{money(actual)}</span>;
  const products: ColumnDef<ProductRow>[] = [
    { key: "productName", label: ta("Product"), sortable: true, render: name },
    { key: "made", label: ta("Made"), ...right, render: (r) => number(r.made) },
    { key: "takenApart", label: ta("Taken apart"), ...right, render: (r) => number(r.takenApart) },
    { key: "scrapped", label: ta("Scrapped"), ...right, render: (r) => number(r.scrapped) },
    { key: "totalCost", label: ta("Total cost"), ...right, render: (r) => amount(r.totalCost) },
    { key: "unitCost", label: ta("Cost of one"), ...right, render: (r) => one(r.unitCost, r.recipeCost) },
    { key: "recipeCost", label: ta("By recipe today"), ...right, render: (r) => amount(r.recipeCost) },
    { key: "lossCost", label: ta("Scrap and write-offs"), ...right, render: (r) => amount(r.lossCost) },
  ];
  const kits: ColumnDef<KitRow>[] = [
    { key: "productName", label: ta("Kit"), sortable: true, render: name },
    { key: "sold", label: ta("Sold"), ...right, render: (r) => number(r.sold) },
    { key: "returned", label: ta("Returned"), ...right, render: (r) => number(r.returned) },
    { key: "cost", label: ta("Total cost"), ...right, render: (r) => amount(r.cost) },
    { key: "unitCost", label: ta("Cost of one"), ...right, render: (r) => one(r.unitCost, r.recipeCost) },
    { key: "recipeCost", label: ta("By recipe today"), ...right, render: (r) => amount(r.recipeCost) },
  ];
  const used: ColumnDef<UsedRow>[] = [
    { key: "productName", label: ta("Component"), sortable: true, render: name },
    { key: "used", label: ta("Used"), ...right, render: (r) => number(r.used) },
    { key: "cost", label: ta("Total cost"), ...right, render: (r) => amount(r.cost) },
  ];
  const empty = <p className="py-6 text-center text-sm text-gray-500">{ta("Nothing in this period.")}</p>;
  const heading = (label: string) => <h3 className="text-sm font-semibold text-slate-700 dark:text-gray-200">{ta(label)}</h3>;

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44"><FloatingInput label={ta("From")} name="reportFrom" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
        <div className="w-44"><FloatingInput label={ta("To")} name="reportTo" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        {report && <p className={muted}>{ta("In production")}: <span className="font-semibold">{money(report.inProduction)}</span></p>}
      </div>
      {error && !report && <LoadProblem message={error} onRetry={() => setRetry((n) => n + 1)} size="page" card />}
      {error && report && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {report && (
        <>
          {heading("Made and taken apart")}
          <ReusableTable key="made" data={report.products} columns={products} pageSize={10} emptyState={empty} />
          {report.kits.length > 0 && (
            <>
              {heading("Sold as kits")}
              <ReusableTable key="kits" data={report.kits} columns={kits} pageSize={10} emptyState={empty} />
            </>
          )}
          {heading("Components used")}
          <ReusableTable key="used" data={report.components} columns={used} pageSize={10} emptyState={empty} />
          <p className={muted}>{ta("Postings undone aren't counted. By recipe today: from the lowest level up, at today's average costs.")}</p>
        </>
      )}
    </>
  );
};

export default ProductionReport;
