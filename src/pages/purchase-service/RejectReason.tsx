// Why goods were rejected on a receipt line: one of the return reasons and, if wanted, more about it.
// Kept as one text in English ("Damaged: wet boxes"), which the rule for rejected goods reads (RejectedGoodsService.reason).
import { rejectedWords as td } from "./RejectedReturns";

const REASONS = ["Damaged", "Defective", "Wrong item", "Excess quantity", "Quality issue", "Other"];

const split = (value: string): [string, string] => {
  const reason = REASONS.find((r) => value === r || value.startsWith(`${r}: `));
  return reason ? [reason, value.slice(reason.length + 2)] : value ? ["Other", value] : ["", ""];
};

export default function RejectReason({ value, onChange, className, labelClassName }: {
  value: string | null | undefined; onChange: (value: string) => void; className?: string; labelClassName?: string;
}) {
  const [reason, more] = split(value ?? "");
  return (
    <>
      <label className={labelClassName}>
        {td("Why rejected")}
        <select value={reason} className={className} onChange={(e) => onChange(e.target.value && more ? `${e.target.value}: ${more}` : e.target.value)}>
          <option value="">{td("Choose…")}</option>
          {REASONS.map((r) => <option key={r} value={r}>{td(r)}</option>)}
        </select>
      </label>
      {reason && (
        <label className={labelClassName}>
          {td("More about it (optional)")}
          <input value={more} maxLength={200} className={className} onChange={(e) => onChange(e.target.value ? `${reason}: ${e.target.value}` : reason)} />
        </label>
      )}
    </>
  );
}
