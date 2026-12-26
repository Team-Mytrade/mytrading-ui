// Which warehouse a sales short path takes the goods from: one the company chooses, or whichever single one has everything.
import { useEffect, useState } from "react";
import axios from "axios";
import { PATH_INPUT, Words } from "./ShortPathDialog";

export interface Warehouse { id: number; name: string }

export default function WarehouseChoice({ open, editable, saved, value, onChange, td }: {
  open: boolean; editable: boolean; value: string; onChange: (id: string) => void; td: Words;
  /** As saved, so it still shows to someone who can't read the warehouses. */
  saved: Warehouse | null;
}) {
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  useEffect(() => {
    if (open && editable) {
      axios.get<Warehouse[]>("/v1/api/inventory/warehouses").then((r) => setWarehouses(Array.isArray(r.data) ? r.data : [])).catch(() => setWarehouses([]));
    }
  }, [open, editable]);
  const options = saved && !warehouses.some((w) => w.id === saved.id) ? [saved, ...warehouses] : warehouses;
  return (
    <label className="w-full text-xs text-slate-600 sm:w-80">{td("Take the goods from")}
      <select className={PATH_INPUT} value={value} disabled={!editable} onChange={(e) => onChange(e.target.value)}>
        <option value="">{td("The one warehouse that has everything")}</option>
        {options.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
      </select>
    </label>
  );
}