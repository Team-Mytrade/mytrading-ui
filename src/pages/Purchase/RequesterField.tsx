import { useEffect, useState } from "react";
import axios from "axios";
import SearchableSelect, { SearchableOption } from "../../components/inputfeild/SearchableSelect";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { t } from "../../i18n/i18n";

interface EmployeeRow {
  id: number;
  employeeCode?: string;
  firstName?: string;
  lastName?: string;
}

/** Who the requisition is for: an employee found by name or code; empty is the person signed in. */
export default function RequesterField({ value, onChange }: { value: unknown; onChange: (value: string) => void }) {
  const [options, setOptions] = useState<SearchableOption[]>([]);
  // Not everyone may read the employees: they type the ID, as before
  const [unreadable, setUnreadable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    axios.get<EmployeeRow[]>("/v1/api/common/employee/active", { quiet: true } as object)
      .then((r) => {
        if (cancelled) return;
        if (!Array.isArray(r.data)) return setUnreadable(true);
        setOptions(r.data.map((e) => {
          const code = e.employeeCode || `#${e.id}`;
          const name = [e.firstName, e.lastName].filter(Boolean).join(" ");
          return { value: e.id, label: name ? `${name} (${code})` : code, keywords: [code] };
        }));
      })
      .catch(() => !cancelled && setUnreadable(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const id = String(value ?? "");
  if (unreadable) {
    return (
      <FloatingInput label={t("Requester Employee ID (blank = you)")} type="number" min={1} step={1} value={id}
        onChange={(event) => onChange(event.target.value)} onWheel={(event) => event.currentTarget.blur()} />
    );
  }
  // Someone who has left, or the list still loading
  const known = !id || options.some((option) => String(option.value) === id);
  return (
    <SearchableSelect
      label="Requester"
      value={id}
      options={known ? options : [{ value: id, label: t("Employee {id}", { id }) }, ...options]}
      onChange={onChange}
      placeholder="Type a name or code"
      emptyOptionLabel={t("Myself")}
    />
  );
}
