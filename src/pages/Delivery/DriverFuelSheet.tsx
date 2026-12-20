import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { CameraIcon, CheckIcon, ImageIcon, XIcon } from "lucide-react";
import { Notice, PHONE_INPUT, PHONE_LABEL, PHONE_PLAIN, PHONE_PRIMARY, Sheet } from "../../components/phone/PhoneUi";
import { companyCurrency, formatDateTime, formatNumber } from "../../company/format";
import { t } from "../../i18n/i18n";
import { tp } from "./proofOfDelivery";
import { DRIVER_FUEL_API, DriverFuel, FuelEntry, doubts, fuelError, fuelForm, newReference, noAnswer, tf, typedNumber, unitLabel } from "./fuelShared";

/**
 * LEAD-17: a driver adds what they filled, at the pump. The time is now; a photo of the receipt is optional. What looks wrong
 * is kept and checked by the office. If no answer comes back, Send again can't save it twice (clientReference).
 */
export default function DriverFuelSheet({ vehicleId, beforeSend, onClose, onSaved }: {
  vehicleId: number;
  /** Sends the positions still on the phone, so the trip's kilometres are up to date. */
  beforeSend?: () => Promise<void>;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [info, setInfo] = useState<DriverFuel | null>(null);
  const [quantity, setQuantity] = useState("");
  const [amount, setAmount] = useState("");
  const [odometer, setOdometer] = useState("");
  const [fullTank, setFullTank] = useState(true);
  const [station, setStation] = useState("");
  const [receipt, setReceipt] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reference = useRef(newReference());
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  useEffect(() => {
    axios.get<DriverFuel>(DRIVER_FUEL_API, { params: { vehicleId }, quiet: true } as object)
      .then((r) => setInfo(r.data))
      .catch(() => setInfo(null));
  }, [vehicleId]);

  useEffect(() => {
    if (!photo) { setPreview(null); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const unit = unitLabel(info?.unit ?? "L");
  const last = info?.lastOdometerKm ?? null;
  const reading = typedNumber(odometer);
  const lower = last != null && reading != null && reading < last;

  const send = async () => {
    const q = typedNumber(quantity);
    const a = typedNumber(amount);
    if (q == null || !(q > 0)) return setError(tf("Enter how much was filled"));
    if (Number.isNaN(a)) return setError(tf("{field}: enter a number", { field: tf("Amount paid ({currency})", { currency: companyCurrency() }) }));
    if (reading != null && !Number.isInteger(reading)) return setError(tf("{field}: enter a number", { field: tf("Odometer (km)") }));
    setBusy(true);
    setError(null);
    try {
      await beforeSend?.();
      const form = await fuelForm({ vehicleId, quantity: q, amount: a, odometerKm: reading, fullTank, station, receiptNumber: receipt,
        clientReference: reference.current }, photo);
      const { data } = await axios.post<FuelEntry>(DRIVER_FUEL_API, form);
      const why = doubts(data);
      onSaved(why.length ? tf("Fuel saved. The office will check it: {why}", { why: why.join(" ") }) : tf("Fuel saved"));
    } catch (err) {
      setError(noAnswer(err) ? tf("Not sent. Check the connection and tap Send again: it is never saved twice.") : fuelError(err, tf("Could not save the fuel")));
    } finally {
      setBusy(false);
    }
  };

  const choose = (list: FileList | null) => {
    const file = Array.from(list ?? []).find((f) => f.type.startsWith("image/"));
    if (file) setPhoto(file);
  };

  return (
    <Sheet title={`${tf("Add fuel")}${info ? ` · ${info.vehiclePlate}` : ""}`} onClose={onClose}>
      <div className="space-y-3" data-testid="driver-fuel">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={PHONE_LABEL} htmlFor="fuel-quantity">{tf("How much ({unit})", { unit })} *</label>
            <input id="fuel-quantity" className={PHONE_INPUT} inputMode="decimal" dir="ltr" autoComplete="off" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <div>
            <label className={PHONE_LABEL} htmlFor="fuel-amount">{tf("Amount paid ({currency})", { currency: companyCurrency() })}</label>
            <input id="fuel-amount" className={PHONE_INPUT} inputMode="decimal" dir="ltr" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        </div>
        <div>
          <label className={PHONE_LABEL} htmlFor="fuel-odometer">{tf("Odometer (km)")}</label>
          <input id="fuel-odometer" className={PHONE_INPUT} inputMode="numeric" dir="ltr" autoComplete="off" value={odometer} onChange={(e) => setOdometer(e.target.value)} />
          {last != null && <p className="mt-1 text-xs text-slate-500 dark:text-gray-400">{tf("Last reading: {km} km", { km: formatNumber(last, 0) })}</p>}
        </div>
        {lower && <Notice tone="amber">{tf("This is lower than the last reading. Check it before you send.")}</Notice>}
        <label className="flex items-start gap-3 rounded-xl border border-slate-300 p-3 dark:border-gray-700">
          <input type="checkbox" className="mt-0.5 h-5 w-5" checked={fullTank} onChange={(e) => setFullTank(e.target.checked)} />
          <span>
            <span className="block text-sm font-semibold">{tf("Filled to the top")}</span>
            <span className="block text-xs text-slate-500 dark:text-gray-400">
              {tf("Real consumption is measured from one full tank to the next, so tick it when you fill up.")}
            </span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={PHONE_LABEL} htmlFor="fuel-station">{tf("Station")}</label>
            <input id="fuel-station" className={PHONE_INPUT} maxLength={120} value={station} onChange={(e) => setStation(e.target.value)} />
          </div>
          <div>
            <label className={PHONE_LABEL} htmlFor="fuel-receipt">{tf("Receipt number")}</label>
            <input id="fuel-receipt" className={PHONE_INPUT} maxLength={60} value={receipt} onChange={(e) => setReceipt(e.target.value)} />
          </div>
        </div>
        <div>
          <p className={PHONE_LABEL}>{tf("Photo of the receipt")}</p>
          {preview ? (
            <div className="relative inline-block">
              <img src={preview} alt={tf("Photo of the receipt")} className="h-24 rounded-lg object-cover" />
              <button type="button" onClick={() => setPhoto(null)} aria-label={t("Remove")}
                className="absolute -end-2 -top-2 rounded-full bg-slate-800 p-1 text-white">
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => camera.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-2.5 text-sm font-medium dark:border-gray-700">
                <CameraIcon className="h-4 w-4" /> {tp("Take photo")}
              </button>
              <button type="button" onClick={() => gallery.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-300 py-2.5 text-sm font-medium dark:border-gray-700">
                <ImageIcon className="h-4 w-4" /> {tp("Choose photo")}
              </button>
            </div>
          )}
          <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />
          <input ref={gallery} type="file" accept="image/*" className="hidden" onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />
        </div>
        {error && <Notice tone="red">{error}</Notice>}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" className={PHONE_PLAIN} onClick={onClose}>{t("Cancel")}</button>
          <button type="button" className={PHONE_PRIMARY} onClick={send} disabled={busy || !quantity.trim()}>{tf(busy ? "Sending…" : "Send")}</button>
        </div>
        {!!info?.entries.length && (
          <div className="border-t border-slate-200 pt-3 dark:border-gray-700">
            <p className={PHONE_LABEL}>{tf("Your last entries")}</p>
            <ul className="space-y-1 text-sm">
              {info.entries.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-2">
                  <span>{formatDateTime(e.filledAt)}</span>
                  <span className="flex items-center gap-1 font-semibold">
                    {formatNumber(e.quantity)} {unitLabel(e.unit)}
                    {e.toCheck ? <span className="text-xs font-medium text-amber-700 dark:text-amber-300">{tf("To check")}</span>
                      : <CheckIcon className="h-4 w-4 text-emerald-600" aria-hidden />}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}
