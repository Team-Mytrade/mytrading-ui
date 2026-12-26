import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { st } from "./smartCheckWords";

/** At the till: what customers often buy with the items on the sale; one click adds it. Nothing without a connection or while the check is off. */

interface Item { productId: number; withProductId: number; sales: number; withSales: number; free: number | null }
interface Known { id: number; productName?: string | null; stockItem?: boolean | null }

const MOST = 3;

export default function BasketHints<P extends Known>({ productIds, warehouseId, products, onAdd }: {
  productIds: number[]; warehouseId: number | null | undefined; products: P[]; onAdd: (product: P) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const off = useRef(false);
  const asked = [...new Set(productIds)].sort((a, b) => a - b).slice(0, 50).join(",");

  useEffect(() => {
    if (!asked || off.current) {
      setItems([]);
      return undefined;
    }
    let live = true;
    // Not between two quick scans
    const timer = window.setTimeout(() => {
      axios.get<{ on: boolean; items: Item[] }>("/v1/api/sales/pos/basket", { params: { productIds: asked, warehouseId: warehouseId ?? undefined } })
        .then((r) => {
          if (!live) return;
          if (r.data?.on === false) off.current = true;
          setItems(Array.isArray(r.data?.items) ? r.data.items : []);
        })
        .catch(() => { if (live) setItems([]); });
    }, 500);
    return () => { live = false; window.clearTimeout(timer); };
  }, [asked, warehouseId]);

  const offered = items.filter((i) => !productIds.includes(i.productId)).map((i) => ({ i, product: products.find((p) => p.id === i.productId), beside: products.find((p) => p.id === i.withProductId) }))
    .filter((o) => o.product && (o.product.stockItem === false || o.i.free === null || Number(o.i.free) > 0)).slice(0, MOST);
  if (offered.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" data-smart-check="basket-hints">
      <span className="text-xs font-medium text-slate-500 dark:text-gray-400">{st("Often bought with these")}:</span>
      {offered.map(({ i, product, beside }) => (
        <button key={i.productId} type="button" onClick={() => onAdd(product as P)}
          title={st("on {n} of {all} sales with {item}", { n: i.sales, all: i.withSales, item: beside?.productName ?? "" })}
          className="rounded-full border border-cyan-300 px-3 py-1.5 text-xs font-medium text-cyan-800 hover:bg-cyan-50 dark:border-cyan-700 dark:text-cyan-300 dark:hover:bg-cyan-950/40">
          + <bdi>{product?.productName}</bdi>
        </button>
      ))}
    </div>
  );
}
