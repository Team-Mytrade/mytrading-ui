// A made-up quotation printed on a template (the designer's "Preview a document"): the same frame and layout the real
// documents use, with enough lines to run onto a second page, so the header, footer and content area can be checked.
import type { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { brandShade } from "../company/brand";
import type { CompanyProfile } from "../company/companyApi";
import { companyAddressLines } from "../company/companyApi";
import { openDocumentPdf } from "./documentPdf";
import type { Letterhead } from "./templateApi";
import { drawQuotationLetter, type LetterLine } from "./quotationLetter";

const INK: [number, number, number] = [15, 23, 42];
const LINE: [number, number, number] = [226, 232, 240];
const MUTED: [number, number, number] = [100, 116, 139];

const ITEMS = [
  "Steel pipe 2 inch, galvanised", "Copper cable 4 sq mm (100 m roll)", "PVC elbow 90 degree, 1 inch", "Ball valve 1/2 inch, brass",
  "Gate valve 2 inch", "Pipe clamp, heavy duty", "Thread seal tape", "Pressure gauge 0-10 bar", "Flexible hose 1 m",
  "Water meter 3/4 inch", "Check valve 1 inch", "Floor drain, stainless", "Mixer tap, chrome", "Angle valve 1/2 inch",
  "Pipe wrench 18 inch", "Silicone sealant, clear", "Expansion tank 24 L", "Booster pump 1 HP", "Float switch",
  "Junction box IP65", "LED panel 60x60, 40 W", "MCB 32 A, 2 pole", "Distribution board 12 way", "Earth rod 1.2 m",
  "Cable tray 300 mm (3 m)", "Conduit 25 mm (3 m)", "Wall socket 13 A, double", "Isolator switch 63 A",
];

const isoDay = (offset: number) => {
  const day = new Date();
  day.setDate(day.getDate() + offset);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
};

/** The sample in the template's letter layout: a short quotation with one long, detailed line. */
function sampleLetter(frame: Awaited<ReturnType<typeof openDocumentPdf>>, company: CompanyProfile | null) {
  const lines: LetterLine[] = ITEMS.slice(0, 8).map((name, i) => {
    const quantity = (i % 4) + 1;
    const rate = 120 + ((i * 37) % 900);
    return { name, quantity, unit: "Nos", rate, amount: quantity * rate };
  });
  lines[0] = {
    ...lines[0],
    name: "Distribution board 100 A TPN, 6 way, surface mounted, IP66",
    detail: "Sheet steel enclosure 600H x 500W x 200D\nIncoming: 1 x 100 A 3P isolator\nOutgoing: 4 x 32 A 3P MCB 10 kA, 4 x 20 A SP MCB 10 kA",
  };
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  const seller = company?.legalName || company?.companyName || "Your company";
  drawQuotationLetter(frame, {
    number: "QT-SAMPLE-0001",
    date: isoDay(0),
    validUntil: isoDay(15),
    currency: company?.currency || "AED",
    customer: { name: "Sample Customer Trading LLC", lines: ["Office 12, Business Bay", "Dubai, United Arab Emirates"], attention: "Procurement Department" },
    reference: "Your ref: RFQ-2291",
    subject: "Quotation for supply and installation of distribution boards",
    lines,
    totals: [],
    grandTotal: total,
    sections: [
      ["Terms & payment", "50% advance with the order, balance after completion of the work."],
      ["Notes", "Sample - not a real document. Any work beyond the description is charged separately."],
    ],
    values: { customer: "Sample Customer Trading LLC", contact: "", salesPerson: "Sales Manager", salesPersonEmail: company?.email || "", company: seller, phone: company?.phone || "", email: company?.email || "" },
  });
}

/** The sample as a PDF blob, on the given template (null: the standard look). */
export async function sampleDocumentPdf(letterhead: Letterhead | null, company: CompanyProfile | null): Promise<Blob> {
  const frame = await openDocumentPdf("QUOTATION", letterhead);
  if (letterhead?.design?.quotation.layout === "letter") {
    sampleLetter(frame, company);
    return frame.doc.output("blob");
  }
  const doc: jsPDF = frame.doc;
  const width = doc.internal.pageSize.getWidth();
  const margin = 14;
  const tableEnd = () => (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 0;
  const seller = company?.legalName || company?.companyName || "Your company";

  const header = () => {
    if (frame.letterhead) {
      frame.title("QUOTATION", ["No. QT-SAMPLE-0001", "Sample - not a real document"]);
      return;
    }
    doc.setFillColor(...brandShade(600));
    doc.rect(0, 0, width, 31, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("QUOTATION", margin, 14);
    doc.setFontSize(8.5);
    doc.text("No. QT-SAMPLE-0001", width - margin, 14, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.text("Sample - not a real document", width - margin, 19, { align: "right" });
  };

  const table = {
    theme: "grid" as const,
    styles: { font: "helvetica", fontSize: 7.7, cellPadding: 2.4, textColor: INK, lineColor: LINE, lineWidth: 0.15, valign: "middle" as const },
    headStyles: { fillColor: brandShade(700), textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
    alternateRowStyles: { fillColor: [248, 250, 252] as [number, number, number] },
    margin: { left: margin, right: margin, top: frame.top, bottom: frame.bottom },
  };

  header();
  autoTable(doc, { ...table, startY: frame.top + 2, tableWidth: 87, head: [["SELLER"]], body: [
    [seller], [companyAddressLines(company).join(", ") || "Registered address"], [company?.phone ? `Phone: ${company.phone}` : "Phone"],
  ] });
  const sellerEnd = tableEnd();
  autoTable(doc, { ...table, startY: frame.top + 2, margin: { ...table.margin, left: 109 }, tableWidth: 87, head: [["CUSTOMER"]], body: [
    ["Sample Customer Trading LLC"], ["Office 12, Business Bay"], ["Customer reference: RFQ-2291"],
  ] });
  let y = Math.max(sellerEnd, tableEnd()) + 5;

  let total = 0;
  const rows = ITEMS.map((name, i) => {
    const qty = (i % 7) + 1;
    const price = 12.5 + ((i * 37) % 180);
    total += qty * price;
    return [String(i + 1), name, String(qty), price.toFixed(2), (qty * price).toFixed(2)];
  });
  autoTable(doc, {
    ...table,
    startY: y,
    head: [["#", "ITEM", "QTY", "PRICE", "AMOUNT"]],
    body: rows,
    foot: [["", `${rows.length} item(s)`, "", "Total", total.toFixed(2)]],
    showFoot: "lastPage",
    footStyles: { fillColor: [241, 245, 249], textColor: INK, fontStyle: "bold" },
    columnStyles: { 0: { cellWidth: 10, halign: "center" }, 1: { cellWidth: 100 }, 2: { cellWidth: 18, halign: "right" }, 3: { cellWidth: 26, halign: "right" }, 4: { cellWidth: 28, halign: "right" } },
    didDrawPage: header,
  });
  y = tableEnd() + 6;
  if (y > doc.internal.pageSize.getHeight() - 40) {
    doc.addPage();
    header();
    y = frame.top + 3;
  }
  autoTable(doc, { ...table, startY: y, head: [["NOTES AND TERMS", ""]], body: [
    ["Validity", "This quotation is valid for 30 days."],
    ["Payment", "50% advance, balance on delivery."],
    ["Delivery", "Within 7 working days of the order."],
  ], columnStyles: { 0: { cellWidth: 36, fontStyle: "bold", textColor: [71, 85, 105] }, 1: { cellWidth: 146 } } });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...LINE);
    doc.line(margin, frame.footerRuleY, width - margin, frame.footerRuleY);
    doc.setTextColor(...MUTED);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text("System generated quotation", margin, frame.footerTextY);
    doc.text(`Page ${page} of ${pages}`, width - margin, frame.footerTextY, { align: "right" });
  }
  return doc.output("blob");
}
