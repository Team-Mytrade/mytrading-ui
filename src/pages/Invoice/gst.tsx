// India's GST on a sales invoice (TAX-3, backlog 9.2.1): where the supply takes place and the tax by kind. The service
// works it out; this only shows it and lets a draft's place of supply be changed.
import React from "react";
import { language, t } from "../../i18n/i18n";
import { money } from "./invoiceShared";

export interface GstSummary {
  placeOfSupply: string;
  placeOfSupplyName: string;
  interState: boolean;
  stateTax: "SGST" | "UTGST";
  cgst: number;
  sgst: number;
  igst: number;
  rows: { hsnCode: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number }[];
}

const STATES: [string, string][] = [
  ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"], ["05", "Uttarakhand"], ["06", "Haryana"],
  ["07", "Delhi"], ["08", "Rajasthan"], ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"], ["13", "Nagaland"],
  ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"],
  ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"], ["26", "Dadra and Nagar Haveli and Daman and Diu"],
  ["27", "Maharashtra"], ["29", "Karnataka"], ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"], ["34", "Puducherry"],
  ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"], ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other Territory"], ["96", "Other Country"],
];

const AR: Record<string, string> = {
  "Place of supply": "مكان التوريد",
  "From the addresses": "من العناوين",
  "Same state": "الولاية نفسها",
  "Another state": "ولاية أخرى",
  "HSN / SAC": "رمز HSN / SAC",
  "Rate": "النسبة",
  "Taxable value": "القيمة الخاضعة للضريبة",
  "The tax isn't divided into CGST, SGST or IGST: choose the place of supply with Edit, and check the state in Company Settings.":
    "لم تُقسَّم الضريبة إلى CGST وSGST أو IGST: اختر مكان التوريد من «تعديل»، وتحقق من الولاية في إعدادات الشركة.",
};
const tg = (text: string) => (language() === "ar" && AR[text]) || t(text);

/** The tax rows of the totals: CGST and SGST (UTGST), or IGST. */
export const GstTotals: React.FC<{ gst: GstSummary; currency?: string }> = ({ gst, currency }) => {
  const rows: [string, number][] = gst.interState ? [["IGST", gst.igst]] : [["CGST", gst.cgst], [gst.stateTax, gst.sgst]];
  return (
    <>
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between"><dt className="text-slate-500">{label}</dt><dd>{money(value, currency)}</dd></div>
      ))}
    </>
  );
};

/** The same on one line, for a credit note. */
export const GstLine: React.FC<{ gst: GstSummary; currency?: string }> = ({ gst, currency }) => (
  <span className="block text-xs text-slate-500">
    {gst.interState ? `IGST ${money(gst.igst, currency)}` : `CGST ${money(gst.cgst, currency)} · ${gst.stateTax} ${money(gst.sgst, currency)}`}
  </span>
);

export const GstPlace: React.FC<{ gst: GstSummary }> = ({ gst }) => (
  <div>
    <dt className="text-xs text-slate-500">{tg("Place of supply")}</dt>
    <dd className="font-medium text-slate-800">
      {gst.placeOfSupplyName} ({gst.placeOfSupply})
      <span className="block text-xs font-normal text-slate-500">{tg(gst.interState ? "Another state" : "Same state")}</span>
    </dd>
  </div>
);

export const GstNeedsState: React.FC = () => (
  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
    {tg("The tax isn't divided into CGST, SGST or IGST: choose the place of supply with Edit, and check the state in Company Settings.")}
  </p>
);

/** The tax by HSN / SAC code and rate, as the printed invoice has it. */
export const GstHsnTable: React.FC<{ gst: GstSummary; currency?: string }> = ({ gst, currency }) => (
  <div className="overflow-x-auto rounded-xl border border-slate-200">
    <table className="w-full min-w-[480px] text-sm">
      <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
        <tr>
          <th className="px-3 py-2 text-left">{tg("HSN / SAC")}</th>
          <th className="px-3 py-2 text-right">{tg("Rate")}</th>
          <th className="px-3 py-2 text-right">{tg("Taxable value")}</th>
          {gst.interState ? <th className="px-3 py-2 text-right">IGST</th> : (
            <>
              <th className="px-3 py-2 text-right">CGST</th>
              <th className="px-3 py-2 text-right">{gst.stateTax}</th>
            </>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {gst.rows.map((row) => (
          <tr key={`${row.hsnCode}|${row.rate}`}>
            <td className="px-3 py-2">{row.hsnCode || "—"}</td>
            <td className="px-3 py-2 text-right">{Number(row.rate)}%</td>
            <td className="px-3 py-2 text-right">{money(row.taxable, currency)}</td>
            {gst.interState ? <td className="px-3 py-2 text-right">{money(row.igst, currency)}</td> : (
              <>
                <td className="px-3 py-2 text-right">{money(row.cgst, currency)}</td>
                <td className="px-3 py-2 text-right">{money(row.sgst, currency)}</td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** A draft's place of supply: a state, or worked out from the addresses. */
export const PlaceOfSupplyField: React.FC<{ value: string; onChange: (code: string) => void }> = ({ value, onChange }) => (
  <label className="block text-sm font-medium text-slate-700">
    {tg("Place of supply")}
    <select value={value} onChange={(e) => onChange(e.target.value)}
      className="mt-1 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-normal text-slate-800 focus:border-cyan-500 focus:outline-none">
      <option value="">{tg("From the addresses")}</option>
      {STATES.map(([code, name]) => <option key={code} value={code}>{`${code} · ${name}`}</option>)}
    </select>
  </label>
);