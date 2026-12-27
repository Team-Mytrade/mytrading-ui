import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { X } from "lucide-react";
import { AuthContext } from "../context/AuthContext";
import { type AccessInfo, canAccessPath, getSelectedTenant, hasModule, hasPermission, pageDenied } from "../access/access";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { todayIso } from "../company/format";
import { type ApprovalCard, type ApprovalQueue, approvalQueues } from "../pages/Approvals/approvalQueues";
import Decision from "../pages/Approvals/Decision";
import { listOf } from "../pages/Dashboard/dashboardKit";
import type { Read } from "./readOnce";
import { st } from "./smartCheckWords";
import {
  billsByVendor, cashShort, lateOrders, lateShipments, leading, myTasks, owedByCustomer, rank, stockOuts,
  type TodayItem, type TodayKind,
} from "./todayRank";

type Row = Record<string, unknown>;
interface Source { label: string; load: () => Promise<TodayItem[]> }
interface Loaded { items: TodayItem[]; cards: Record<string, { queue: ApprovalQueue; card: ApprovalCard }>; failed: string[] }

const MOST = 50;
const KINDS: Record<TodayKind, { label: string; tone: string }> = {
  approval: { label: "Approval", tone: "bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300" },
  order: { label: "Late order", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  owed: { label: "To collect", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  bill: { label: "To pay", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  cash: { label: "Cash", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  stock: { label: "Out of stock", tone: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300" },
  shipment: { label: "Late shipment", tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" },
  task: { label: "Task", tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" },
};

// The work itself must be this person's to do: the module, the right to act, and the page
const may = (access: AccessInfo, module: string, action: string, page: string) =>
  hasModule(access, module) && hasPermission(access, `${module}:${action}`) && canAccessPath(access, page) && !pageDenied(access, page, action);

const sourcesFor = (access: AccessInfo, read: Read): Source[] => {
  const today = todayIso();
  const list = async (url: string) => listOf<Row>(await read(url));
  const reorders = may(access, "PURCHASE", "CREATE", "/purchase-service/reorder");
  const all: (Source | false)[] = [
    may(access, "SALES", "UPDATE", "/sales-orders")
      && { label: "Late orders", load: async () => lateOrders(await list("/v1/api/sales/sales-orders"), today) },
    may(access, "INVOICE", "UPDATE", "/collections") && {
      label: "Overdue invoices",
      load: async () => owedByCustomer(listOf<Row>((await read("/v1/api/invoice/reports/finance") as Row | null)?.overdueInvoices), today),
    },
    may(access, "INVOICE", "CREATE", "/accountsPayable")
      && { label: "Bills to pay", load: async () => billsByVendor(await list("/v1/api/invoice/accounts-payable"), today) },
    may(access, "INVOICE", "APPROVE", "/cashFlowForecast") && {
      label: "Cash-flow forecast",
      load: async () => {
        const watch = await read("/v1/api/invoice/cash-flow/watch") as { minimumBalance?: number | null } | null;
        return cashShort(await read(`/v1/api/invoice/cash-flow/forecast?weeks=4&minimumBalance=${Number(watch?.minimumBalance) || 0}`) as Row | null, today);
      },
    },
    (may(access, "INVENTORY", "UPDATE", "/stock-level") || (reorders && hasModule(access, "INVENTORY") && hasPermission(access, "INVENTORY:VIEW"))) && {
      label: "Stock",
      load: async () => {
        const [levels, products] = await Promise.all([list("/v1/api/inventory/stock-levels"), list("/v1/api/common/products")]);
        return stockOuts(levels, products, reorders);
      },
    },
    may(access, "PURCHASE", "UPDATE", "/purchase-service/shipments")
      && { label: "Inbound shipments", load: async () => lateShipments(await list("/v1/api/purchase/shipments"), today) },
    may(access, "CRM", "UPDATE", "/activities") && {
      label: "Tasks",
      load: async () => myTasks(listOf<Row>((await read("/v1/api/crm/my-day") as { tasks?: { rows?: unknown } } | null)?.tasks?.rows), today),
    },
  ];
  return all.filter((s): s is Source => !!s);
};

const gather = async (access: AccessInfo, userId: string, read: Read): Promise<Loaded> => {
  const cards: Loaded["cards"] = {};
  const approvals = approvalQueues(access, userId, async (url) => listOf(await read(url))).map((queue): Source => ({
    label: queue.label,
    load: async () => (await queue.load()).filter((c) => !c.mine).map((card): TodayItem => {
      const id = `approval:${queue.key}:${card.id}`;
      cards[id] = { queue, card };
      // A held order keeps a customer waiting; the rest keep a colleague or a vendor waiting
      return {
        id, kind: "approval", title: card.title, who: card.who, amount: card.amount, daysLate: 0, score: queue.key === "credit" ? 65 : 55,
        why: { text: queue.label }, route: queue.page, action: "Decide",
      };
    }),
  }));
  const sources = [...approvals, ...sourcesFor(access, read)];
  const settled = await Promise.allSettled(sources.map((s) => s.load()));
  return {
    items: rank(settled.flatMap((r) => (r.status === "fulfilled" ? r.value : []))), cards,
    failed: sources.filter((_, i) => settled[i].status === "rejected").map((s) => s.label),
  };
};

// "Not today": kept on this device for the person and company, until tomorrow
const hiddenKey = (userId: string) => `cc-today-hidden:${getSelectedTenant() ?? ""}:${userId}`;
const readHidden = (key: string): string[] => {
  try {
    const kept = JSON.parse(localStorage.getItem(key) || "null") as { day?: string; ids?: string[] } | null;
    return kept?.day === todayIso() && Array.isArray(kept.ids) ? kept.ids : [];
  } catch { return []; }
};

/**
 * Smart check "assistant.attention": one ranked list of what waits for this person across the modules, each with the
 * step to take. Rules only (todayRank.ts); shown inside "Needs your attention" on the home page.
 */
export default function TodayList({ read, onChanged }: { read: Read; onChanged: () => void }) {
  const navigate = useNavigate();
  const { access, user } = useContext(AuthContext);
  const userId = String(user?.userId || user?.id || "");
  const key = hiddenKey(userId);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [hidden, setHidden] = useState(() => readHidden(key));
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void gather(access, userId, read).then((found) => { if (current) setLoaded(found); });
    return () => { current = false; };
  }, [access, userId, read]);

  const hide = useCallback((ids: string[]) => {
    setHidden(ids);
    try { localStorage.setItem(key, JSON.stringify({ day: todayIso(), ids })); } catch { /* hidden until the page is left */ }
  }, [key]);

  const waiting = useMemo(() => (loaded?.items ?? []).filter((i) => !hidden.includes(i.id)), [loaded, hidden]);
  if (!loaded) return <p className="mt-3 text-xs text-slate-500">{st("Checking…")}</p>;

  const done = async (item: TodayItem) => {
    if (saving) return;
    setSaving(item.id);
    try {
      await axios.put(`/v1/api/crm/activities/${item.taskId}/done?done=true`, null, { quiet: true } as object);
      ToasterService.success(`${item.title}: ${st("Done")}`);
      onChanged();
    } catch (error) {
      ToasterService.error(st("Could not save"), apiError(error, st("Please try again.")));
    } finally {
      setSaving(null);
    }
  };
  const act = (item: TodayItem) => {
    if (loaded.cards[item.id]) setOpen(item.id);
    else if (item.taskId) void done(item);
    else navigate(item.route);
  };

  const shown = all ? waiting.slice(0, MOST) : leading(waiting);
  const chosen = open ? loaded.cards[open] : undefined;
  const away = loaded.items.length - waiting.length;

  return (
    <div className="mt-3" data-today-list>
      <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{st("What needs me today")}</h3>
      {waiting.length === 0 && loaded.failed.length === 0 && (
        <p className="mt-1 text-xs text-slate-500">{st(away ? "Nothing else is urgent today." : "Nothing is urgent today.")}</p>
      )}
      <ol className={`mt-1 divide-y divide-slate-200/70 dark:divide-gray-800 ${all ? "max-h-72 overflow-y-auto" : ""}`}>
        {shown.map((item) => (
          <li key={item.id} className="flex items-center gap-2 py-0.5" data-today-item={item.id}>
            <span className={`w-20 flex-none truncate sm:w-24 rounded-md px-1.5 py-0.5 text-center text-[11px] font-semibold ${KINDS[item.kind].tone}`}>{st(KINDS[item.kind].label)}</span>
            <button type="button" onClick={() => (loaded.cards[item.id] ? setOpen(item.id) : navigate(item.route))} className="min-w-0 flex-1 text-start sm:flex sm:items-baseline sm:gap-2">
              <span className="block truncate text-xs font-semibold text-slate-800 hover:underline dark:text-gray-100 sm:max-w-[60%] sm:flex-none">
                {item.kind === "cash" ? st(item.title) : item.title}{item.who ? ` · ${item.who}` : ""}
              </span>
              <span className="block truncate text-[11px] text-slate-500 dark:text-gray-400">{item.amount && <span className="font-semibold text-slate-700 dark:text-gray-200 sm:hidden">{item.amount} · </span>}{st(item.why.text, item.why.vars)}</span>
            </button>
            {item.amount && <span className="hidden flex-none text-xs font-semibold tabular-nums sm:inline text-slate-700 dark:text-gray-200">{item.amount}</span>}
            <button type="button" disabled={saving === item.id} onClick={() => act(item)}
              className="flex-none rounded-lg border border-cyan-600 px-2 py-0.5 text-[11px] font-semibold text-cyan-700 hover:bg-cyan-50 disabled:opacity-50 dark:text-cyan-300 dark:hover:bg-cyan-950/40">
              {st(saving === item.id ? "Saving…" : item.action)}
            </button>
            <button type="button" onClick={() => hide([...hidden, item.id])} title={st("Not today")} aria-label={`${st("Not today")}: ${item.title}`}
              className="flex-none rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-gray-800">
              <X size={13} />
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
        {waiting.length > leading(waiting).length && (
          <button type="button" onClick={() => setAll(!all)} className="font-semibold text-cyan-700 hover:underline dark:text-cyan-400">
            {all ? st("Show less") : st("Show all {count}", { count: waiting.length })}
          </button>
        )}
        {all && waiting.length > MOST && <span className="text-slate-500">{st("The first {count} are listed.", { count: MOST })}</span>}
        {away > 0 && (
          <button type="button" onClick={() => hide([])} className="text-slate-500 hover:underline">{st("Bring back {count} put off until tomorrow", { count: away })}</button>
        )}
        {loaded.failed.length > 0 && (
          <span className="text-amber-700 dark:text-amber-400">{st("Couldn't be read, so something may be missing")}: {loaded.failed.map((f) => st(f)).join(", ")}</span>
        )}
      </div>
      {chosen && (
        <Decision key={open} queue={chosen.queue} card={chosen.card} onClose={() => setOpen(null)} onDone={() => { setOpen(null); onChanged(); }} />
      )}
    </div>
  );
}
