import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { TruckIcon } from "@heroicons/react/24/outline";
import PageMeta from "../../../components/common/PageMeta";
import PageBreadcrumb from "../../../components/common/PageBreadCrumb";
import ReusableTable, { ColumnDef } from "../../../components/common/Table";
import { useLanguage } from "../../../i18n/i18n";
import { BarList, ExportButtons, FilterBar, Period, PeriodPicker, ReportColumn, TotalCard, initialPeriod, num, useSyncedParams } from "./reportKit";
import { Co2Row, basisShort, basisText, co2Label, co2Text, fuelText, fuelTypeText, kmText, tc, unitText, useCo2Report, withoutTripCount,
  withoutTripText } from "./fuelCo2Shared";
import LoadProblem from "../../../components/common/LoadProblem";

type GroupBy = "vehicles" | "drivers" | "routes" | "customers" | "months";

const GROUPS: { value: GroupBy; label: string; column: string; chart: string }[] = [
  { value: "vehicles", label: "By vehicle", column: "Vehicle", chart: "Most CO2 by vehicle" },
  { value: "drivers", label: "By driver", column: "Driver", chart: "Most CO2 by driver" },
  { value: "routes", label: "By route", column: "Route", chart: "Most CO2 by route" },
  { value: "customers", label: "By customer", column: "Customer", chart: "Most CO2 by customer" },
  { value: "months", label: "By month", column: "Month", chart: "CO2 by month" },
];

type Row = Co2Row & { id: string };

const MODULES = ["DELIVERY"];
const kg = (value?: number | null, digits = 2) => (value == null ? "—" : num(value).toLocaleString(undefined, { maximumFractionDigits: digits }));

/**
 * Fuel and CO2 (LEAD-17 step 2): each trip's GPS km × the vehicle's fuel use × the CO2 factor of its fuel, by vehicle,
 * driver, route, customer and month. A trip's total is shared over its deliveries. What can't be worked out is counted and
 * named, never guessed. An estimate: nothing here posts to finance.
 */
const FuelCo2: React.FC = () => {
  useLanguage();
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<Period>(() => initialPeriod(params));
  const [groupBy, setGroupBy] = useState<GroupBy>(() => GROUPS.find((g) => g.value === params.get("groupBy"))?.value ?? "vehicles");
  const { report, loading, error, reload } = useCo2Report(period);
  useSyncedParams(setParams, { from: period.from, to: period.to, groupBy });

  const group = GROUPS.find((g) => g.value === groupBy) ?? GROUPS[0];
  const byVehicle = groupBy === "vehicles";
  const rows: Row[] = useMemo(() => (report?.[groupBy] ?? []).map((r) => ({ ...r, id: r.key })), [report, groupBy]);
  const s = report?.summary;

  const columns: ColumnDef<Row>[] = [
    {
      key: "label",
      label: tc(group.column),
      sortable: true,
      sortValueGetter: (r) => co2Label(r.label),
      render: (r) => (
        <span className="text-sm font-semibold text-slate-900">
          {co2Label(r.label)}
          {byVehicle && r.fuelType && <span className="block text-xs font-normal text-slate-500">{fuelTypeText(r.fuelType)}</span>}
        </span>
      ),
    },
    { key: "trips", label: tc("Trips"), sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className="text-sm">{r.trips}</span> },
    { key: "km", label: tc("Distance"), sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className="text-sm">{kmText(r.km)}</span> },
    { key: "fuel", label: tc("Fuel used"), headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => Object.values(r.fuel ?? {}).reduce((a, b) => a + num(b), 0),
      sortable: true, render: (r) => <span className="text-sm">{fuelText(r.fuel)}</span> },
    ...(byVehicle
      ? ([
          {
            key: "per100Km",
            label: tc("Use / 100 km"),
            sortable: true,
            minWidth: 170,
            headerClassName: "text-right",
            className: "text-right",
            sortValueGetter: (r) => num(r.per100Km),
            render: (r) => (
              <span className="block text-sm" title={basisText(r.basis)}>
                {r.per100Km == null ? "—" : `${kg(r.per100Km)} ${unitText(r.fuelType === "CNG" ? "KG" : r.fuelType === "ELECTRIC" ? "KWH" : "L")}`}
                <span className={`block text-xs ${r.basis === "REAL" ? "text-slate-500" : "text-amber-700"}`}>{basisShort(r.basis)}</span>
              </span>
            ),
          },
        ] as ColumnDef<Row>[])
      : []),
    { key: "kgCo2", label: tc("CO2"), sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => (r.kgCo2 == null ? -1 : num(r.kgCo2)),
      render: (r) => <span className="text-sm font-semibold">{co2Text(r.kgCo2)}</span> },
    { key: "deliveries", label: tc("Deliveries"), sortable: true, headerClassName: "text-right", className: "text-right", render: (r) => <span className="text-sm">{r.deliveries}</span> },
    { key: "kgPerDelivery", label: tc("kg CO2 / delivery"), sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => num(r.kgPerDelivery),
      render: (r) => <span className="text-sm">{kg(r.kgPerDelivery)}</span> },
    { key: "kgPerKm", label: tc("kg CO2 / km"), sortable: true, headerClassName: "text-right", className: "text-right", sortValueGetter: (r) => num(r.kgPerKm),
      render: (r) => <span className="text-sm">{kg(r.kgPerKm, 3)}</span> },
  ];

  const exportColumns: ReportColumn<Row>[] = [
    { label: tc(group.column), value: (r) => co2Label(r.label) },
    ...(byVehicle ? ([{ label: tc("Fuel type"), value: (r) => fuelTypeText(r.fuelType) }] as ReportColumn<Row>[]) : []),
    { label: tc("Trips"), value: (r) => r.trips, format: "number" },
    { label: tc("Km"), value: (r) => num(r.km), format: "number" },
    { label: `${tc("Fuel")} (${unitText("L")})`, value: (r) => (r.fuel?.L == null ? "" : num(r.fuel.L)), format: "number" },
    { label: `${tc("Fuel")} (${unitText("KG")})`, value: (r) => (r.fuel?.KG == null ? "" : num(r.fuel.KG)), format: "number" },
    { label: `${tc("Fuel")} (${unitText("KWH")})`, value: (r) => (r.fuel?.KWH == null ? "" : num(r.fuel.KWH)), format: "number" },
    ...(byVehicle
      ? ([
          { label: tc("Use / 100 km"), value: (r) => (r.per100Km == null ? "" : num(r.per100Km)), format: "number" },
          { label: tc("Worked out from"), value: (r) => basisText(r.basis) },
        ] as ReportColumn<Row>[])
      : []),
    { label: tc("CO2 (kg)"), value: (r) => (r.kgCo2 == null ? "" : num(r.kgCo2)), format: "number" },
    { label: tc("Deliveries"), value: (r) => r.deliveries, format: "number" },
    { label: tc("kg CO2 / delivery"), value: (r) => (r.kgPerDelivery == null ? "" : num(r.kgPerDelivery)), format: "number" },
    { label: tc("kg CO2 / km"), value: (r) => (r.kgPerKm == null ? "" : num(r.kgPerKm)), format: "number" },
  ];
  const totalsRow: Row | undefined = s
    ? { id: "totals", key: "totals", label: tc("Total"), trips: s.trips, km: s.km, fuel: s.fuel, kgCo2: s.kgCo2, deliveries: s.deliveries,
        kgPerDelivery: s.kgPerDelivery, kgPerKm: s.kgPerKm }
    : undefined;

  const chart = useMemo(() => {
    const withCo2 = rows.filter((r) => r.kgCo2 != null && num(r.kgCo2) > 0);
    const shown = groupBy === "months" ? withCo2 : withCo2.slice(0, 10);
    return shown.map((r) => ({ key: r.key, label: co2Label(r.label), value: num(r.kgCo2), display: co2Text(r.kgCo2) }));
  }, [rows, groupBy]);

  return (
    <>
      <PageMeta title={tc("Fuel and CO2")} description="Fuel and CO2 per vehicle, driver, route, customer and month" />
      <PageBreadcrumb pageTitle={tc("Fuel and CO2")} />

      <div className="w-full max-w-none space-y-4 py-4">
        <FilterBar
          actions={<ExportButtons modules={MODULES} disabled={loading || rows.length === 0}
            report={{ title: tc("Fuel and CO2"), period, columns: exportColumns, rows, totals: totalsRow, compact: true,
              details: [{ label: tc("By"), value: tc(group.label) }] }} />}
        >
          <PeriodPicker value={period} onChange={setPeriod} />
        </FilterBar>

        <div className="flex flex-wrap gap-2" role="tablist">
          {GROUPS.map((g) => (
            <button key={g.value} type="button" role="tab" aria-selected={g.value === groupBy} onClick={() => setGroupBy(g.value)}
              className={`filter-button rounded-full px-4 py-1.5 text-sm font-medium ${g.value === groupBy ? "bg-cyan-600 text-white" : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
              {tc(g.label)}
            </button>
          ))}
          <Link to="/reports/co2-statement" className="ms-auto self-center text-sm font-medium text-cyan-700 hover:underline">{tc("Yearly CO2 statement")}</Link>
        </div>

        {error ? <LoadProblem message={error} onRetry={reload} size="page" card /> : (
        <>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <TotalCard label={tc("CO2")} tone="cyan" value={co2Text(s?.kgCo2 ?? 0)}
            hint={s ? tc("{n} of {m} trips", { n: s.countedTrips, m: s.trips }) : undefined} />
          <TotalCard label={tc("Distance")} value={kmText(s?.km ?? 0)} hint={s ? `${tc("Trips")}: ${s.trips}` : undefined} />
          <TotalCard label={tc("Fuel used")} tone="green" value={fuelText(s?.fuel)} />
          <TotalCard label={tc("CO2 / delivery")} value={s?.kgPerDelivery == null ? "—" : co2Text(s.kgPerDelivery)}
            hint={s?.kgPerKm == null ? undefined : `${kg(s.kgPerKm, 3)} ${tc("kg CO2 / km")}`} />
        </div>

        {(report?.notCounted.length ?? 0) > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-medium">{tc("These trips are left out of the CO2 and are never guessed:")}</p>
            <ul className="mt-1 list-disc ps-5">
              {report!.notCounted.map((n) => (
                <li key={n.reason}>
                  {basisText(n.reason)}: {tc("{n} trip(s), {km}", { n: n.trips, km: kmText(n.km) })}
                  {n.vehicles.length > 0 && <span className="text-amber-800"> ({n.vehicles.join(", ")})</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {withoutTripCount(report?.withoutTrip) > 0 && (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
            {tc("{n} deliveries have no recorded trip, so no CO2 here: {list}", { n: withoutTripCount(report?.withoutTrip), list: withoutTripText(report!.withoutTrip) })}
          </p>
        )}

        <BarList title={tc(group.chart)} rows={chart} empty={loading ? tc("Loading…") : tc("Nothing in this period")} />

        <ReusableTable
          data={rows}
          columns={columns}
          pageSize={25}
          loading={loading}
          defaultSortKey={groupBy === "months" ? "label" : "kgCo2"}
          defaultSortOrder={groupBy === "months" ? "asc" : "desc"}
          emptyState={
            <div className="flex flex-col items-center justify-center py-8">
              <TruckIcon className="mb-3 h-12 w-12 text-gray-400" />
              <p className="text-sm text-gray-500">{tc("Nothing in this period")}</p>
            </div>
          }
        />

        {report && report.factors.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold text-slate-800">{tc("CO2 factors used")}</h2>
            <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-slate-700 md:grid-cols-2">
              {report.factors.map((f) => (
                <li key={f.fuelType}>
                  <span className="font-medium">{fuelTypeText(f.fuelType)}</span>:{" "}
                  {f.kgPerUnit == null ? <span className="text-amber-700">{tc("No factor")}</span>
                    : tc("{kg} kg CO2 per {unit}", { kg: kg(f.kgPerUnit, 4), unit: unitText(f.unit) })}
                  <span className="block text-xs text-slate-500">{f.kgPerUnit == null ? "" : `${tc(f.own ? "Company's own" : "Built in")}${f.source ? ` · ${f.own ? f.source : tc(f.source)}` : ""}${f.year ? ` (${f.year})` : ""}`}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-slate-500">
              <Link to="/fuel" className="text-cyan-700 hover:underline">{tc("Change them on the Fuel page.")}</Link>
            </p>
          </section>
        )}

        <p className="text-xs text-slate-500">
          {tc("Estimates: the GPS km of each trip × the vehicle's fuel use per 100 km × the CO2 factor of its fuel. Burning the fuel only (tank to wheel). Trips driven with Driver Mode only: deliveries by transporters, or without a trip, are not included.")}{" "}
          {tc("A trip's total is shared over its run's deliveries by the km to each stop; without a run, or without map pins, equally over the deliveries made while it was on the road.")}
        </p>
        </>
        )}
      </div>
    </>
  );
};

export default FuelCo2;
