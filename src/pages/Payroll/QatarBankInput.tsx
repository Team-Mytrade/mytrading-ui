import { QATAR_BANKS } from "./gulfPayroll";

interface Props {
  id: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
  disabled?: boolean;
}

/** A bank's short name in Qatar's wage protection system: the known ones are suggested, others can be typed. */
export default function QatarBankInput({ id, value, onChange, className, disabled }: Props) {
  return (
    <>
      <input id={id} value={value} disabled={disabled} dir="ltr" list={`${id}-list`} maxLength={4} placeholder="QNB" autoComplete="off"
        onChange={(e) => onChange(e.target.value.toUpperCase())} className={className} />
      <datalist id={`${id}-list`}>
        {Object.entries(QATAR_BANKS).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </datalist>
    </>
  );
}