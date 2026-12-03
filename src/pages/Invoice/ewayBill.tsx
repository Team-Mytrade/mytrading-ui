// India's e-way bills of an invoice or a delivery note (TAX-4, backlog 9.2.2): make one, change the vehicle, extend, cancel.
import React, { useEffect, useState } from "react";
import axios from "axios";
import { FloatingInput } from "../../components/inputfeild/FloatingInput";
import { ToasterService } from "../../Services/ToasterService";
import { useCompany } from "../../company/companyApi";
import { language, t } from "../../i18n/i18n";
import { INVOICE_API, apiError, dateLabel, money } from "./invoiceShared";

export const EWAY_API = `${INVOICE_API}/eway-bills`;

export interface EwayBill {
  id: number;
  sourceType: "INVOICE" | "CHALLAN";
  sourceId: number;
  documentNumber: string;
  documentDate?: string | null;
  customerName?: string | null;
  value?: number | null;
  status: string;
  state: string;
  ewayBillNo?: string | null;
  generatedAt?: string | null;
  validUntil?: string | null;
  mode?: string | null;
  vehicleNo?: string | null;
  transporterId?: string | null;
  transporterName?: string | null;
  transportDocNo?: string | null;
  transportDocDate?: string | null;
  distanceKm?: number | null;
  toPin?: number | null;
  toPlace?: string | null;
  cancelReason?: string | null;
  response?: string | null;
  canCancel: boolean;
  canExtend: boolean;
}

interface Prepared {
  number: string;
  value: number;
  overLimit: boolean;
  connected: boolean;
  toAddress?: string | null;
  toPlace?: string | null;
  toPin?: string | null;
  toState?: string | null;
  deliveryAddress?: string | null;
  vehicleNo?: string | null;
  transporterId?: string | null;
  transporterName?: string | null;
  problems: string[];
  others: string[];
}

export const EWAY_STATE: Record<string, string> = {
  VALID: "Valid",
  EXPIRING: "Expires soon",
  EXPIRED: "Expired",
  NO_VEHICLE: "Vehicle missing",
  ARRIVED: "Arrived",
  PENDING: "Waiting for the portal",
  REJECTED: "Rejected by the portal",
  CANCELLED: "Cancelled",
};

export const EWAY_TONE: Record<string, string> = {
  VALID: "text-emerald-700",
  EXPIRING: "text-amber-700",
  EXPIRED: "text-rose-700",
  NO_VEHICLE: "text-amber-700",
  ARRIVED: "text-slate-600",
  PENDING: "text-amber-700",
  REJECTED: "text-rose-700",
  CANCELLED: "text-slate-500",
};

const MODES: [string, string][] = [["1", "Road"], ["2", "Rail"], ["3", "Air"], ["4", "Ship"]];

const AR: Record<string, string> = {
  Valid: "سارية",
  "Expires soon": "تنتهي قريبًا",
  Expired: "منتهية",
  Arrived: "وصلت",
  "Goods arrived": "وصلت البضاعة",
  "Vehicle missing": "المركبة ناقصة",
  "Waiting for the portal": "بانتظار البوابة",
  "Rejected by the portal": "رفضتها البوابة",
  Cancelled: "ملغاة",
  Road: "بري",
  Rail: "سكة حديد",
  Air: "جوي",
  Ship: "بحري",
  "E-way bill": "بوليصة الطريق الإلكترونية",
  "E-way bills": "بوالص الطريق الإلكترونية",
  "Make e-way bill": "إنشاء بوليصة الطريق",
  "Ask again": "اطلب مجددًا",
  "Valid until": "سارية حتى",
  "Connect the company on the India e-invoicing page first.": "اربط الشركة أولًا في صفحة الفوترة الإلكترونية (الهند).",
  "Goods worth": "قيمة البضاعة",
  "over ₹50,000: an e-way bill is needed": "أكثر من ‎₹50,000: يلزم إصدار بوليصة طريق",
  "up to ₹50,000: usually not needed": "حتى ‎₹50,000: لا تلزم عادةً",
  "The goods of this dispatch have an e-way bill already:": "لبضاعة هذا الإرسال بوليصة طريق بالفعل:",
  "Delivery order's address": "عنوان أمر التسليم",
  "Goes to: address": "الوجهة: العنوان",
  City: "المدينة",
  "PIN code": "الرمز البريدي (PIN)",
  State: "الولاية",
  "Distance (km)": "المسافة (كم)",
  "Remaining distance (km)": "المسافة المتبقية (كم)",
  "Travels by": "وسيلة النقل",
  "Vehicle number": "رقم المركبة",
  "Transporter's GSTIN / ID": "رقم GSTIN / معرّف الناقل",
  "Transporter's name": "اسم الناقل",
  "Transport document no.": "رقم مستند النقل",
  "Transport document date": "تاريخ مستند النقل",
  "Without a vehicle, the transporter adds it: enter the transporter's GSTIN or ID.": "من دون مركبة يضيفها الناقل: أدخل رقم GSTIN أو معرّف الناقل.",
  "The goods are now at": "البضاعة الآن في",
  Reason: "السبب",
  "Change vehicle": "تغيير المركبة",
  "Add vehicle": "إضافة المركبة",
  Extend: "تمديد",
  "Cancel bill": "إلغاء البوليصة",
  Save: "حفظ",
  Back: "رجوع",
  "Could not make the e-way bill": "تعذر إنشاء بوليصة الطريق",
  "Could not change the e-way bill": "تعذر تغيير بوليصة الطريق",
  "Could not load the e-way bills": "تعذر تحميل بوالص الطريق",
  "E-way bills of invoices and delivery challans, newest first. Goods over ₹50,000 travel with one; it is valid a day for every 200 km.":
    "بوالص الطريق للفواتير وإشعارات التسليم، الأحدث أولًا. تسافر البضاعة التي تزيد على ‎₹50,000 ببوليصة، وتسري يومًا لكل 200 كم.",
  "Needs attention": "تحتاج إلى متابعة",
  "In use": "قيد الاستخدام",
  All: "الكل",
  "Invoice": "الفاتورة",
  "Delivery challan": "إشعار التسليم",
  Document: "المستند",
  Customer: "العميل",
  Vehicle: "المركبة",
  Value: "القيمة",
  Status: "الحالة",
  "No e-way bills here.": "لا توجد بوالص طريق هنا.",
  "Expiry is India's time.": "وقت الانتهاء بتوقيت الهند.",
};
export const te = (text: string) => (language() === "ar" && AR[text]) || t(text);

/** India's time, as the portal gives it: shown as it is. */
export const ewayTime = (value?: string | null) => (value ? `${dateLabel(value.slice(0, 10))} ${value.slice(11, 16)}` : "—");

const LINK = "text-xs font-medium text-cyan-700 hover:underline disabled:opacity-50";
const SELECT = "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-cyan-500 dark:border-gray-700 dark:bg-[#222222] dark:text-white";

let statesOnce: Promise<Record<string, string>> | null = null;
const useStates = (on: boolean) => {
  const [states, setStates] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!on) return;
    let live = true;
    statesOnce ??= axios.get<Record<string, string>>(`${EWAY_API}/states`).then((res) => res.data ?? {}).catch(() => {
      statesOnce = null;
      return {};
    });
    statesOnce.then((all) => live && setStates(all));
    return () => {
      live = false;
    };
  }, [on]);
  return states;
};

type Fields = Record<string, string>;
const Field: React.FC<{ label: string; name: string; form: Fields; set: (form: Fields) => void; type?: "text" | "number" | "date" }> = ({ label, name, form, set, type = "text" }) => (
  <FloatingInput type={type} label={te(label)} value={form[name] ?? ""} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set({ ...form, [name]: e.target.value })} />
);
const Choice: React.FC<{ label: string; name: string; form: Fields; set: (form: Fields) => void; options: [string, string][]; empty?: boolean }> = ({ label, name, form, set, options, empty }) => (
  <label className="block text-sm">
    <span className="mb-1 block text-xs font-medium text-slate-600 dark:text-gray-300">{te(label)}</span>
    <select className={SELECT} value={form[name] ?? ""} onChange={(e) => set({ ...form, [name]: e.target.value })}>
      {empty && <option value="">—</option>}
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </label>
);
const modes = () => MODES.map(([value, text]) => [value, te(text)] as [string, string]);
// The codes from 96 up are outside India
const stateOptions = (states: Record<string, string>) => Object.entries(states).filter(([code]) => Number(code) < 96 || code === "97").sort((a, b) => a[0].localeCompare(b[0])).map(([code, name]) => [code, `${name} (${code})`] as [string, string]);

/** The vehicle by road; the transport document by rail, air or ship. */
const TransportFields: React.FC<{ form: Fields; set: (form: Fields) => void }> = ({ form, set }) => (
  <>
    <Choice label="Travels by" name="mode" form={form} set={set} options={modes()} />
    {(form.mode || "1") === "1" && <Field label="Vehicle number" name="vehicleNo" form={form} set={set} />}
    {(form.mode || "1") !== "1" && <Field label="Transport document no." name="transportDocNo" form={form} set={set} />}
    {(form.mode || "1") !== "1" && <Field label="Transport document date" name="transportDocDate" form={form} set={set} type="date" />}
  </>
);

const given = (form: Fields) => Object.fromEntries(Object.entries(form).map(([key, value]) => [key, value === "" ? null : value]));

/** One bill with what can be done with it. */
export const EwayBillLine: React.FC<{ bill: EwayBill; canEdit: boolean; onChange: (bill: EwayBill) => void; onAgain?: () => void }> = ({ bill, canEdit, onChange, onAgain }) => {
  const [step, setStep] = useState<"vehicle" | "extend" | "cancel" | null>(null);
  const [form, setForm] = useState<Fields>({});
  const [busy, setBusy] = useState(false);
  const states = useStates(step === "vehicle" || step === "extend");
  const inUse = bill.status === "GENERATED";

  const open = (next: "vehicle" | "extend" | "cancel") => {
    setForm(next === "cancel" ? {} : { mode: bill.mode ?? "1", vehicleNo: next === "extend" ? bill.vehicleNo ?? "" : "", transportDocNo: next === "extend" ? bill.transportDocNo ?? "" : "", transportDocDate: next === "extend" ? bill.transportDocDate ?? "" : "" });
    setStep(next);
  };
  const arrived = async () => {
    setBusy(true);
    try {
      onChange((await axios.post<EwayBill>(`${EWAY_API}/${bill.id}/arrived`)).data);
    } catch (err) {
      ToasterService.error(apiError(err, te("Could not change the e-way bill")));
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<EwayBill>(`${EWAY_API}/${bill.id}/${step}`, given(form));
      setStep(null);
      onChange(data);
      ToasterService.success(te(EWAY_STATE[data.state] ?? data.state));
    } catch (err) {
      ToasterService.error(apiError(err, te("Could not change the e-way bill")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="text-slate-700 dark:text-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <span dir="ltr" className="font-medium">{bill.ewayBillNo ?? bill.documentNumber}</span> · <span className={`font-medium ${EWAY_TONE[bill.state] ?? ""}`}>{te(EWAY_STATE[bill.state] ?? bill.state)}</span>
        </span>
        {canEdit && !step && (
          <span className="flex flex-wrap items-center gap-3">
            {onAgain && (bill.status === "PENDING" || bill.status === "REJECTED") && <button type="button" className={LINK} onClick={onAgain}>{te("Ask again")}</button>}
            {inUse && bill.state !== "EXPIRED" && bill.state !== "ARRIVED" && <button type="button" className={LINK} onClick={() => open("vehicle")}>{te(bill.state === "NO_VEHICLE" ? "Add vehicle" : "Change vehicle")}</button>}
            {bill.canExtend && <button type="button" className={LINK} onClick={() => open("extend")}>{te("Extend")}</button>}
            {inUse && bill.state !== "ARRIVED" && <button type="button" className={LINK} disabled={busy} onClick={arrived}>{te("Goods arrived")}</button>}
            {(bill.canCancel || bill.status === "PENDING" || bill.status === "REJECTED") && <button type="button" className={`${LINK} !text-rose-700`} onClick={() => open("cancel")}>{te("Cancel bill")}</button>}
          </span>
        )}
      </div>
      {inUse && (
        <p className="text-xs text-slate-500">
          {bill.validUntil && <>{te("Valid until")} <span dir="ltr">{ewayTime(bill.validUntil)}</span> · </>}
          <span dir="ltr">{[bill.vehicleNo ?? bill.transportDocNo ?? bill.transporterName, bill.distanceKm ? `${bill.distanceKm} km` : "", bill.toPlace].filter(Boolean).join(" · ")}</span>
        </p>
      )}
      {bill.status === "CANCELLED" && bill.cancelReason && <p className="text-xs text-slate-500">{bill.cancelReason}</p>}
      {bill.response && bill.status !== "CANCELLED" && <p className={`whitespace-pre-line text-xs ${bill.status === "REJECTED" ? "text-rose-700" : "text-amber-700"}`}>{bill.response}</p>}
      {step && (
        <div className="mt-2 space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            {step !== "cancel" && <TransportFields form={form} set={setForm} />}
            {step !== "cancel" && <Field label="The goods are now at" name="place" form={form} set={setForm} />}
            {step === "extend" && <Field label="PIN code" name="pin" form={form} set={setForm} />}
            {step !== "cancel" && <Choice label="State" name="state" form={form} set={setForm} options={stateOptions(states)} empty />}
            {step === "extend" && <Field label="Remaining distance (km)" name="remainingKm" form={form} set={setForm} type="number" />}
            <Field label="Reason" name="reason" form={form} set={setForm} />
          </div>
          <span className="flex gap-3">
            <button type="button" className={LINK} disabled={busy} onClick={save}>{te(step === "cancel" ? "Cancel bill" : step === "extend" ? "Extend" : "Save")}</button>
            <button type="button" className={LINK} disabled={busy} onClick={() => setStep(null)}>{te("Back")}</button>
          </span>
        </div>
      )}
    </div>
  );
};

interface Props {
  /** One of the two. */
  invoiceId?: number;
  deliveryNoteId?: number;
  /** The document can get one: an issued invoice, a note that isn't cancelled. */
  open: boolean;
  canEdit: boolean;
  className?: string;
}

export const EwayBillPanel: React.FC<Props> = ({ invoiceId, deliveryNoteId, open, canEdit, className }) => {
  const { company } = useCompany();
  const india = company?.taxRegime === "GST";
  const [bills, setBills] = useState<EwayBill[]>([]);
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [form, setForm] = useState<Fields>({});
  const [busy, setBusy] = useState(false);
  const states = useStates(prepared !== null);

  useEffect(() => {
    setBills([]);
    setPrepared(null);
    if (!india) return;
    let live = true;
    axios.get<EwayBill[]>(EWAY_API, { params: { invoiceId, deliveryNoteId } }).then((res) => live && setBills(Array.isArray(res.data) ? res.data : [])).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [india, invoiceId, deliveryNoteId]);

  const keep = (bill: EwayBill) => setBills((list) => [...list.filter((b) => b.id !== bill.id), bill].sort((a, b) => a.id - b.id));

  const prepare = async () => {
    setBusy(true);
    try {
      const { data } = await axios.get<Prepared>(`${EWAY_API}/prepare`, { params: { invoiceId, deliveryNoteId } });
      setPrepared(data);
      setForm({
        toAddress: data.toAddress ?? "", toPlace: data.toPlace ?? "", toPin: data.toPin ?? "", toState: data.toState ?? "", mode: "1",
        vehicleNo: data.vehicleNo ?? "", transporterId: data.transporterId ?? "", transporterName: data.transporterName ?? "", distanceKm: "",
        transportDocNo: "", transportDocDate: "",
      });
    } catch (err) {
      ToasterService.error(apiError(err, te("Could not make the e-way bill")));
    } finally {
      setBusy(false);
    }
  };

  const make = async () => {
    setBusy(true);
    try {
      const { data } = await axios.post<EwayBill>(EWAY_API, given(form), { params: { invoiceId, deliveryNoteId } });
      keep(data);
      if (data.status === "GENERATED") {
        setPrepared(null);
        ToasterService.success(`${te("E-way bill")} ${data.ewayBillNo ?? ""}`);
      } else {
        ToasterService.error(te(EWAY_STATE[data.state] ?? data.state));
      }
    } catch (err) {
      ToasterService.error(apiError(err, te("Could not make the e-way bill")));
    } finally {
      setBusy(false);
    }
  };

  const active = bills.some((b) => b.status !== "CANCELLED");
  if (!india || (bills.length === 0 && !(open && canEdit))) return null;

  return (
    <div className={className}>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{te("E-way bill")}</div>
      {bills.length > 0 && (
        <ul className="mt-1 space-y-2 text-sm">
          {bills.map((bill) => <li key={bill.id}><EwayBillLine bill={bill} canEdit={canEdit} onChange={keep} onAgain={prepared || !open ? undefined : prepare} /></li>)}
        </ul>
      )}
      {open && canEdit && !active && !prepared && <button type="button" className={`mt-1 ${LINK}`} disabled={busy} onClick={prepare}>{te("Make e-way bill")}</button>}
      {prepared && (
        <div className="mt-2 space-y-2 text-sm">
          <p className="text-xs text-slate-600 dark:text-gray-300">
            {te("Goods worth")} <span dir="ltr">{money(prepared.value, "INR")}</span>, {te(prepared.overLimit ? "over ₹50,000: an e-way bill is needed" : "up to ₹50,000: usually not needed")}
          </p>
          {prepared.others.length > 0 && <p className="text-xs text-amber-700">{te("The goods of this dispatch have an e-way bill already:")} <span dir="ltr">{prepared.others.join(", ")}</span></p>}
          {!prepared.connected && <p className="text-xs text-amber-700">{te("Connect the company on the India e-invoicing page first.")}</p>}
          {prepared.problems.length > 0 && (
            <ul className="list-disc ps-4 text-xs text-amber-700">{prepared.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
          )}
          {prepared.deliveryAddress && <p className="text-xs text-slate-500">{te("Delivery order's address")}: {prepared.deliveryAddress}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Goes to: address" name="toAddress" form={form} set={setForm} />
            <Field label="City" name="toPlace" form={form} set={setForm} />
            <Field label="PIN code" name="toPin" form={form} set={setForm} />
            <Choice label="State" name="toState" form={form} set={setForm} options={stateOptions(states)} empty />
            <Field label="Distance (km)" name="distanceKm" form={form} set={setForm} type="number" />
            <TransportFields form={form} set={setForm} />
            <Field label="Transporter's GSTIN / ID" name="transporterId" form={form} set={setForm} />
            <Field label="Transporter's name" name="transporterName" form={form} set={setForm} />
          </div>
          <p className="text-xs text-slate-500">{te("Without a vehicle, the transporter adds it: enter the transporter's GSTIN or ID.")}</p>
          <span className="flex gap-3">
            <button type="button" className={LINK} disabled={busy || !prepared.connected || prepared.problems.length > 0} onClick={make}>{te("Make e-way bill")}</button>
            <button type="button" className={LINK} disabled={busy} onClick={() => setPrepared(null)}>{te("Back")}</button>
          </span>
        </div>
      )}
    </div>
  );
};
