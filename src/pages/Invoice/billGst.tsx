// India's GST on a vendor bill (TAX-3, backlog 9.2.1): the tax by kind, and how the person says it is divided.
import React from "react";
import { language, t } from "../../i18n/i18n";
import { money } from "./invoiceShared";
import { FloatingSelect1 as FloatingSelect } from "../../components/inputfeild/FloatingInput";

export interface BillGst { cgst: number; sgst: number; igst: number }

const AR: Record<string, string> = {
  "GST on the bill": "GST على الفاتورة",
  "From the vendor's state": "من ولاية المورد",
  "CGST + SGST (same state)": "CGST + SGST (الولاية نفسها)",
  "IGST (another state or abroad)": "IGST (ولاية أخرى أو من الخارج)",
  "Not divided": "غير مقسّمة",
  "The vendor's state isn't known: add it to the vendor, or choose CGST + SGST or IGST with Edit": "ولاية المورد غير معروفة: أضفها إلى المورد، أو اختر CGST + SGST أو IGST من «تعديل»",
  "GST": "GST",
  "GST on the bill (input tax)": "GST على الفاتورة (ضريبة المدخلات)",
  "Reverse charge (the supplier has no GSTIN, or it is a service from abroad: you account for the GST)":
    "احتساب عكسي (المورد بلا رقم GSTIN، أو خدمة من الخارج: تحتسب أنت ضريبة GST)",
  "GST you account for (reverse charge)": "GST تحتسبها بنفسك (احتساب عكسي)",
};
export const billTg = (text: string) => (language() === "ar" && AR[text]) || t(text);

export const BillGstLine: React.FC<{ gst?: BillGst | null; currency?: string }> = ({ gst, currency }) => {
  if (!gst) {
    return (
      <span className="block text-xs text-amber-700" title={billTg("The vendor's state isn't known: add it to the vendor, or choose CGST + SGST or IGST with Edit")}>
        {billTg("Not divided")}
      </span>
    );
  }
  return (
    <span className="block text-xs text-slate-500">
      {Number(gst.igst) !== 0 ? "IGST" : (
        <>CGST {money(gst.cgst, currency)}<br />SGST {money(gst.sgst, currency)}</>
      )}
    </span>
  );
};

export const BillGstField: React.FC<{ value?: string | null; onChange: (value: string) => void }> = ({ value, onChange }) => (
  <FloatingSelect
    label={billTg("GST on the bill")}
    name="gstTreatment"
    value={value || "AUTO"}
    onChange={(e) => onChange(e.target.value === "AUTO" ? "" : e.target.value)}
    options={[
      { id: "AUTO", name: billTg("From the vendor's state") },
      { id: "INTRA", name: billTg("CGST + SGST (same state)") },
      { id: "INTER", name: billTg("IGST (another state or abroad)") },
    ]}
  />
);