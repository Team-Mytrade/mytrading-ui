import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { CheckCircleIcon, ShoppingCartIcon } from "@heroicons/react/24/outline";
import { AuthContext } from "../context/AuthContext";
import { hasPermission, pageDenied } from "../access/access";
import { formatMoney } from "../company/format";
import { t } from "../i18n/i18n";
import { ToasterService } from "../Services/ToasterService";
import { apiError } from "../utils/apiError";
import { crmDateTime } from "../pages/CRM/crmShared";
import { CHAT_ORDERS_API, ChatOrder, confirmationText, OrderForConfirmation } from "./messagesApi";

// Order from a message (8.5.9 steps 2–3): the sales orders made from this WhatsApp number or email thread, what
// became of each, and its confirmation written into the answer box (a person sends it)

const statusLabel = (s: string | null) => (s ? t(s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ")) : "");

interface Props {
  channel: "WHATSAPP" | "EMAIL";
  /** their numbers (WhatsApp) or the mail threads (email) of this conversation */
  keys: string[];
  /** whether a confirmation can be answered to this key now (WhatsApp: the number is open; email: a mailbox sends) */
  canConfirm?: (key: string) => boolean;
  /** the confirmation, put in the answer box for the person to check and send */
  onConfirm?: (order: ChatOrder, text: string) => void;
  /** changed after a confirmation went out: the list is read again */
  version?: number;
}

/** Shows nothing until an order was made from this conversation. */
export default function ChatOrders({ channel, keys, canConfirm, onConfirm, version = 0 }: Props) {
  const { access } = useContext(AuthContext);
  const allowed = hasPermission(access, "SALES:VIEW") && !pageDenied(access, "/sales-orders", "VIEW");
  const [orders, setOrders] = useState<ChatOrder[]>([]);
  const [writing, setWriting] = useState<number | null>(null);
  const wanted = Array.from(new Set(keys.filter(Boolean))).slice(0, 5).sort().join("\n");

  useEffect(() => {
    if (!allowed || !wanted) return undefined;
    let live = true;
    Promise.all(wanted.split("\n").map((key) => axios.get<ChatOrder[]>(CHAT_ORDERS_API, { params: { channel, key }, quiet: true } as object)
      .then((r) => (Array.isArray(r.data) ? r.data.map((o) => ({ ...o, key })) : [])).catch(() => [] as ChatOrder[])))
      .then((lists) => live && setOrders(lists.flat().sort((a, b) => b.id - a.id).slice(0, 10)));
    return () => {
      live = false;
    };
  }, [allowed, channel, wanted, version]);

  const write = async (o: ChatOrder) => {
    if (!onConfirm) return;
    setWriting(o.id);
    try {
      const { data } = await axios.get<OrderForConfirmation>(`/v1/api/sales/sales-orders/${o.id}`, { quiet: true } as object);
      onConfirm(o, confirmationText(data));
    } catch (err) {
      ToasterService.error(t("The order couldn't be read"), apiError(err, t("Please try again.")));
    } finally {
      setWriting(null);
    }
  };

  if (!allowed || orders.length === 0) return null;
  return (
    <div data-chat-orders className="mb-2 space-y-1 rounded-lg bg-cyan-50 px-2.5 py-1.5 text-xs text-cyan-900 dark:bg-cyan-950/30 dark:text-cyan-100">
      <div className="flex items-center gap-1.5 font-semibold"><ShoppingCartIcon className="h-3.5 w-3.5" />{t("Orders from this conversation")}</div>
      {orders.map((o) => (
        <div key={o.id} data-chat-order={o.orderNumber} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <Link to="/sales-orders" className="hover:underline">
            <span dir="ltr">{o.orderNumber}</span> · {statusLabel(o.status)}
            {o.grandTotal != null ? ` · ${formatMoney(o.grandTotal, { currency: o.currencyCode ?? undefined })}` : ""}
            {o.creditHold ? ` · ${t("On credit hold")}` : ""}
          </Link>
          {o.confirmedAt && (
            <span data-confirmed className="inline-flex items-center gap-0.5 text-emerald-700 dark:text-emerald-300">
              <CheckCircleIcon className="h-3.5 w-3.5" />{t("Confirmation sent {at}", { at: `⁨${crmDateTime(o.confirmedAt)}⁩` })}
            </span>
          )}
          {onConfirm && o.status !== "CANCELLED" && o.key && canConfirm?.(o.key) && (
            <button type="button" data-write-confirmation disabled={writing !== null} onClick={() => write(o)}
              className="font-semibold text-cyan-700 hover:underline disabled:opacity-50 dark:text-cyan-300">
              {t(o.confirmedAt ? "Write the confirmation again" : "Write the confirmation")}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
