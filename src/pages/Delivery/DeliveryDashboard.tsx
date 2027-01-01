import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Truck,
  Car,
  MapPin,
  CheckCircle,
  Receipt,
  TrendingUp,
  CalendarClock,
  Users,
  PackageCheck,
  ClipboardList,
} from "lucide-react";
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, Legend,
} from "recharts";
import PageMeta from "../../components/common/PageMeta";
import PageBreadcrumb from "../../components/common/PageBreadCrumb";
import {
  CHART_GRID, CHART_GRID_V, CHART_AXIS, CHART_LEGEND, CHART_HOVER, CHART_COLORS, ChartBox, DashboardLayout, EmptyState, KpiCard, ModuleTiles, Panel, TABLE_CELL,
  countOf, formatDate, formatNumber, getList, isoDate, parseDate, titleCase, useDashboardSources, weekStart, weeksBack,
} from "../Dashboard/dashboardKit";

import { cardPath, isActiveRecord, isVehicleInUse } from "../Dashboard/cardViews";
import { t } from "../../i18n/i18n";
import { ListPanel } from "../Dashboard/ListPanel";
// Live delivery overview built from the delivery service.

interface DeliveryOrder {
  id: number;
  deliveryOrderNumber?: string;
  deliveryDate?: string;
  customerName?: string;
  status?: string; // PENDING, CONFIRMED, IN_TRANSIT, PARTIAL, DELIVERED, RETURNED, CANCELLED
}

interface Vehicle {
  id: number;
  licensePlate?: string;
  /** Active, Inactive or Maintenance */
  status?: string;
  active?: boolean;
}

interface DeliveryRoute {
  id: number;
  name?: string;
  distanceKm?: number;
  active?: boolean;
}

interface Schedule {
  id: number;
  routeName?: string;
  vehiclePlate?: string;
  scheduledDate?: string;
  status?: string;
}

const DELIVERY = "/v1/api/delivery";
const SOURCES = {
  orders: () => getList<DeliveryOrder>(`${DELIVERY}/delivery-orders`),
  vehicles: () => getList<Vehicle>(`${DELIVERY}/vehicles`),
  routes: () => getList<DeliveryRoute>(`${DELIVERY}/routes`),
  schedules: () => getList<Schedule>(`${DELIVERY}/schedules`),
  transporters: () => countOf(`${DELIVERY}/transporters`),
  addresses: () => countOf(`${DELIVERY}/customer-addresses`),
  notes: () => countOf(`${DELIVERY}/delivery-notes`),
};
const LABELS: Record<keyof typeof SOURCES, string> = {
  orders: "delivery orders",
  vehicles: "vehicles",
  routes: "routes",
  schedules: "schedules",
  transporters: "transporters",
  addresses: "customer addresses",
  notes: "delivery notes",
};

const CLOSED = ["DELIVERED", "RETURNED", "CANCELLED"];
const statusOf = (order: DeliveryOrder) => String(order.status || "PENDING").toUpperCase();

const STATUS_STYLE: Record<string, string> = {
  DELIVERED: "bg-green-100 text-green-700",
  IN_TRANSIT: "bg-purple-100 text-purple-700",
  PARTIAL: "bg-amber-100 text-amber-700",
  CONFIRMED: "bg-blue-100 text-blue-700",
  PENDING: "bg-yellow-100 text-yellow-700",
  RETURNED: "bg-orange-100 text-orange-700",
  CANCELLED: "bg-red-100 text-red-700",
};

const DeliveryDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { loading, data, failed } = useDashboardSources(SOURCES, LABELS);

  const orders = (data.orders as DeliveryOrder[] | undefined) ?? [];
  const vehicles = data.vehicles as Vehicle[] | undefined;
  const routes = data.routes as DeliveryRoute[] | undefined;
  const schedules = (data.schedules as Schedule[] | undefined) ?? [];
  const today = isoDate(new Date());

  const pending = orders.filter((o) => !CLOSED.includes(statusOf(o)));
  const thisMonth = orders.filter((o) => String(o.deliveryDate ?? "").slice(0, 7) === today.slice(0, 7));

  const trend = useMemo(() => weeksBack(8).map(({ key, label }) => {
    const inWeek = orders.filter((o) => {
      const d = parseDate(o.deliveryDate);
      return d ? isoDate(weekStart(d)) === key : false;
    });
    return { week: label, deliveries: inWeek.length, delivered: inWeek.filter((o) => statusOf(o) === "DELIVERED").length };
  }), [orders]);

  const vehicleTrips = useMemo(() => {
    const byVehicle = new Map<string, number>();
    schedules.forEach((s) => {
      if (s.vehiclePlate) byVehicle.set(s.vehiclePlate, (byVehicle.get(s.vehiclePlate) ?? 0) + 1);
    });
    return [...byVehicle.entries()].map(([name, trips]) => ({ name, trips })).sort((a, b) => b.trips - a.trips).slice(0, 6);
  }, [schedules]);

  const topRoutes = useMemo(() => {
    const byRoute = new Map<string, { route: string; trips: number; upcoming: number }>();
    schedules.forEach((s) => {
      if (!s.routeName) return;
      const entry = byRoute.get(s.routeName) ?? { route: s.routeName, trips: 0, upcoming: 0 };
      entry.trips += 1;
      if (String(s.scheduledDate ?? "") >= today) entry.upcoming += 1;
      byRoute.set(s.routeName, entry);
    });
    return [...byRoute.values()].sort((a, b) => b.trips - a.trips).map((r) => ({
      ...r,
      distance: routes?.find((x) => x.name === r.route)?.distanceKm,
    }));
  }, [schedules, routes, today]);

  const recent = [...orders]
    .sort((a, b) => String(b.deliveryDate ?? "").localeCompare(String(a.deliveryDate ?? "")));

  const count = (key: "transporters" | "addresses" | "notes") => (typeof data[key] === "number" ? (data[key] as number) : null);
  const tiles = [
    { name: "Delivery Order", count: data.orders ? orders.length : null, icon: Truck, route: "/deliveryOrder", tone: "blue" as const },
    { name: "Delivery Status", count: data.orders ? pending.length : null, icon: CheckCircle, route: "/deliveryStatus", tone: "teal" as const },
    { name: "Transporter", count: count("transporters"), icon: Users, route: "/transporter", tone: "emerald" as const },
    { name: "Vehicle", count: vehicles ? vehicles.length : null, icon: Car, route: "/vehicle", tone: "orange" as const },
    { name: "Route", count: routes ? routes.length : null, icon: MapPin, route: "/route", tone: "purple" as const },
    { name: "Schedule", count: data.schedules ? schedules.length : null, icon: CalendarClock, route: "/schedule", tone: "indigo" as const },
    { name: "Customer Address", count: count("addresses"), icon: MapPin, route: "/customerAddress", tone: "pink" as const },
    { name: "Delivery Note", count: count("notes"), icon: Receipt, route: "/delivery-note", tone: "red" as const },
  ];

  return (
    <>
      <PageMeta title={t("Delivery Dashboard")} description="Delivery and distribution overview" />
      <PageBreadcrumb pageTitle="Delivery Dashboard" />

      <DashboardLayout
        failed={failed}
        links={<ModuleTiles tiles={tiles} loading={loading} />}
        kpis={
          <>
          <KpiCard label={t("Total Deliveries")} value={formatNumber(orders.length)} hint={t("{count} this month", { count: formatNumber(thisMonth.length) })} icon={Truck} tone="blue" loading={loading} to="/deliveryOrder" />
          <KpiCard label={t("Vehicles Active")} value={vehicles ? formatNumber(vehicles.filter(isVehicleInUse).length) : "—"} hint={vehicles ? t("{count} vehicles", { count: formatNumber(vehicles.length) }) : undefined} icon={Car} tone="emerald" loading={loading} to={cardPath("vehicles-active")} />
          <KpiCard label={t("Active Routes")} value={routes ? formatNumber(routes.filter(isActiveRecord).length) : "—"} hint={routes ? t("{count} routes", { count: formatNumber(routes.length) }) : undefined} icon={MapPin} tone="orange" loading={loading} to={cardPath("routes-active")} />
          <KpiCard label={t("Pending Deliveries")} value={formatNumber(pending.length)} hint={t("Not yet delivered, cancelled or failed")} icon={ClipboardList} tone="purple" loading={loading} to="/deliveryStatus" />
          </>
        }
      >
          <Panel title={t("Delivery Trend")} subtitle={t("Deliveries per week (last 8 weeks)")} icon={TrendingUp} iconClass="text-emerald-500">
            {orders.length === 0 ? (
              <EmptyState loading={loading}>{t("No delivery orders yet.")}</EmptyState>
            ) : (
              <ChartBox><ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend}>
                  <defs>
                    <linearGradient id="deliveryGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...CHART_GRID} />
                  <XAxis dataKey="week" {...CHART_AXIS} />
                  <YAxis {...CHART_AXIS} allowDecimals={false} />
                  <Tooltip {...CHART_HOVER} />
                  <Legend {...CHART_LEGEND} />
                  <Area type="monotone" dataKey="deliveries" name={t("Deliveries")} stroke="#06b6d4" strokeWidth={2} fill="url(#deliveryGradient)" />
                  <Area type="monotone" dataKey="delivered" name={t("Delivered")} stroke="#10b981" strokeWidth={2} fill="none" />
                </AreaChart>
              </ResponsiveContainer></ChartBox>
            )}
          </Panel>

          <Panel title={t("Vehicle Utilization")} subtitle={t("Scheduled trips per vehicle (top 6)")} icon={Car} iconClass="text-orange-500">
            {vehicleTrips.length === 0 ? (
              <EmptyState loading={loading}>{t("No vehicle schedules yet.")}</EmptyState>
            ) : (
              <ChartBox><ResponsiveContainer width="100%" height="100%">
                <BarChart data={vehicleTrips} layout="vertical" margin={{ left: 60 }}>
                  <CartesianGrid {...CHART_GRID_V} />
                  <XAxis type="number" {...CHART_AXIS} allowDecimals={false} />
                  <YAxis type="category" dataKey="name" {...CHART_AXIS} width={90} />
                  <Tooltip {...CHART_HOVER} formatter={(value) => [value, "Trips"]} />
                  <Bar dataKey="trips" radius={[0, 6, 6, 0]} maxBarSize={28}>
                    {vehicleTrips.map((v, index) => <Cell key={v.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer></ChartBox>
            )}
          </Panel>

          <ListPanel title={t("Top Routes")} subtitle={t("By scheduled trips")}
            rows={topRoutes} rowKey={(r) => r.route} empty={t(loading ? "Loading…" : "No route schedules yet.")}
            columns={[
              { label: "Route", cell: (r) => r.route, className: `${TABLE_CELL} font-medium text-gray-900 dark:text-white` },
              { label: "Trips", cell: (r) => r.trips },
              { label: "Upcoming", cell: (r) => r.upcoming },
              { label: "Distance", cell: (r) => (r.distance ? `${formatNumber(r.distance)} km` : "—") },
            ]} />

          <ListPanel title={t("Recent Deliveries")} subtitle={t("Latest delivery orders")} icon={PackageCheck}
            rows={recent} rowKey={(o) => o.id} onOpen={() => navigate("/deliveryOrder")} empty={t(loading ? "Loading…" : "No delivery orders yet.")}
            columns={[
              { label: "Delivery Order", cell: (o) => o.deliveryOrderNumber || `DO #${o.id}`, className: `${TABLE_CELL} font-medium text-gray-900 dark:text-white` },
              { label: "Customer", cell: (o) => o.customerName || "—" },
              { label: "Date", cell: (o) => formatDate(o.deliveryDate) },
              { label: "Status", text: (o) => titleCase(statusOf(o)), cell: (o) => (
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[statusOf(o)] ?? "bg-gray-100 text-gray-700"}`}>{titleCase(statusOf(o))}</span>
              ) },
            ]} />
      </DashboardLayout>
    </>
  );
};

export default DeliveryDashboard;
