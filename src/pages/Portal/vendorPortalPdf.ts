// Vendor portal documents (PUR-1): a remittance advice for one payment, and a statement of account. Made in the browser
// from what the portal already shows, with the company band of the other documents.
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { createPdf } from "../../utils/pdfDocument";
import { companyAddressLines, loadCompany, loadCompanyLogo } from "../../company/companyApi";
import { formatAmount, formatDate, pdfText } from "../../company/format";
import { fitLogo } from "../../components/common/export";
import { brandShade } from "../../company/brand";

const BRAND = (): [number, number, number] => brandShade(600);
const HEAD = (): [number, number, number] => brandShade(700);
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [100, 116, 139];
const LINE: [number, number, number] = [226, 232, 240];

export interface RemittanceLine { billNumber: string | null; vendorReference: string | null; billDate: string | null; settled: number; taxDeducted: number | null; discount?: number | null }
export interface Remittance {
  key: string; reference: string | null; paymentDate: string; method: string | null; currency: string; settled: number; taxDeducted: number;
  sent: number; advance: number; chequeDate: string | null; chequeStatus: string | null; bills: RemittanceLine[]; discount?: number | null;
}
export interface StatementLine {
  date: string; type: "BILL" | "PAYMENT" | "ADVANCE" | "DEBIT_NOTE"; documentNumber: string | null; reference: string | null; description: string;
  billed: number; paid: number; balance: number;
}
export interface CurrencyStatement { currency: string; openingBalance: number; billed: number; paid: number; closingBalance: number; lines: StatementLine[] }
export interface Statement { vendorName: string | null; from: string; to: string; currencies: CurrencyStatement[] }

type Doc = jsPDF & { lastAutoTable?: { finalY: number } };

async function start(title: string, subtitle: string) {
  const [company, logo] = await Promise.all([loadCompany(), loadCompanyLogo()]);
  const doc = (await createPdf({ unit: "mm", format: "a4" })) as Doc;
  const width = doc.internal.pageSize.getWidth();
  const margin = 14;
  const t = (value: unknown) => pdfText(String(value ?? "").trim() || "-");
  const companyName = company?.legalName || company?.companyName || "My Trading";
  doc.setFillColor(...BRAND());
  doc.rect(0, 0, width, 31, "F");
  if (logo) {
    const size = fitLogo(logo, 38, 9);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, 7, 42, 12, 2, 2, "F");
    doc.addImage(logo.dataUrl, logo.format, margin + 2 + (38 - size.width) / 2, 8.5 + (9 - size.height) / 2, size.width, size.height);
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(t(companyName), margin, 18);
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(title, width - margin, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(t(subtitle), width - margin, 20, { align: "right" });
  doc.setTextColor(...INK);
  const table = {
    theme: "grid" as const,
    styles: { font: "helvetica", fontSize: 8, cellPadding: 2.2, textColor: INK, lineColor: LINE, lineWidth: 0.15, valign: "middle" as const },
    headStyles: { fillColor: HEAD(), textColor: [255, 255, 255] as [number, number, number], fontStyle: "bold" as const },
    margin: { left: margin, right: margin, top: 20, bottom: 18 },
  };
  const end = () => doc.lastAutoTable?.finalY || 0;
  const finish = () => {
    const height = doc.internal.pageSize.getHeight();
    for (let page = 1; page <= doc.getNumberOfPages(); page += 1) {
      doc.setPage(page);
      doc.setDrawColor(...LINE);
      doc.line(margin, height - 13, width - margin, height - 13);
      doc.setTextColor(...MUTED);
      doc.setFontSize(7.5);
      doc.text(t(`${companyName} · ${companyAddressLines(company).join(", ")}`), margin, height - 8);
      doc.text(`Page ${page} of ${doc.getNumberOfPages()}`, width - margin, height - 8, { align: "right" });
    }
    return doc.output("blob");
  };
  return { doc, t, table, end, finish, companyName };
}

const label = { fontStyle: "bold" as const, textColor: [71, 85, 105] as [number, number, number] };

/** One payment as the vendor receives it: the bills it settles, the tax kept back, and what was sent. */
export async function remittancePdf(r: Remittance, vendorName: string | null): Promise<Blob> {
  const { doc, t, table, end, finish, companyName } = await start("REMITTANCE ADVICE",
    `${r.reference ?? ""}  |  ${formatDate(r.paymentDate)}`);
  const money = (v: unknown) => formatAmount(v, r.currency);
  autoTable(doc, { ...table, startY: 39, head: [[{ content: "PAYMENT", colSpan: 4 }]], body: [
    ["Paid by", t(companyName), "Paid to", t(vendorName)],
    ["Reference", t(r.reference), "Date", t(formatDate(r.paymentDate))],
    ["Method", t(r.method), "Currency", t(r.currency)],
    ...(r.chequeDate ? [["Cheque date", t(formatDate(r.chequeDate)), "Cheque", t(r.chequeStatus)]] : []),
  ], columnStyles: { 0: { cellWidth: 30, ...label }, 1: { cellWidth: 61 }, 2: { cellWidth: 30, ...label }, 3: { cellWidth: 61 } } });
  const rows: (string | { content: string; styles?: object })[][] = r.bills.map((b) => [
    t(b.billNumber), t(b.vendorReference), t(formatDate(b.billDate)), money(b.settled), b.taxDeducted ? money(b.taxDeducted) : "",
  ]);
  if (Number(r.advance) > 0) rows.push(["Advance (not yet against a bill)", "", "", money(r.advance), ""]);
  autoTable(doc, { ...table, startY: end() + 5, head: [["OUR BILL", "YOUR INVOICE", "BILL DATE", "SETTLED", "TAX DEDUCTED"]], body: rows,
    columnStyles: { 3: { halign: "right" }, 4: { halign: "right" } } });
  const bold = (s: string) => ({ content: s, styles: { fontStyle: "bold" as const } });
  autoTable(doc, { ...table, startY: end() + 3, margin: { ...table.margin, left: 106 }, tableWidth: 90, body: [
    ["Total settled", money(Number(r.settled) + Number(r.advance))],
    ...(Number(r.taxDeducted) > 0 ? [["Tax deducted at source (TDS)", `- ${money(r.taxDeducted)}`]] : []),
    ...(Number(r.discount) > 0 ? [["Early-payment discount", `- ${money(r.discount)}`]] : []),
    [bold("Amount sent"), bold(money(r.sent))],
  ], columnStyles: { 0: { cellWidth: 50, ...label }, 1: { cellWidth: 40, halign: "right" } } });
  if (Number(r.taxDeducted) > 0) {
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(t("The tax deducted is paid to the government in your name; ask us for the certificate."), 14, end() + 6);
  }
  return finish();
}

/** What the company owes the vendor over a period, one table per currency, with the balance brought forward. */
export async function statementPdf(s: Statement): Promise<Blob> {
  const { doc, t, table, end, finish } = await start("STATEMENT OF ACCOUNT",
    `${s.vendorName ?? ""}  |  ${formatDate(s.from)} to ${formatDate(s.to)}`);
  let y = 39;
  if (s.currencies.length === 0) {
    autoTable(doc, { ...table, startY: y, body: [["Nothing in this period."]] });
  }
  for (const c of s.currencies) {
    const money = (v: unknown) => formatAmount(v, c.currency);
    const bold = (v: string) => ({ content: v, styles: { fontStyle: "bold" as const } });
    autoTable(doc, { ...table, startY: y, head: [["DATE", "DOCUMENT", "DETAILS", `BILLED (${c.currency})`, "PAID", "BALANCE"]], body: [
      [bold("Opening balance"), "", "", "", "", bold(money(c.openingBalance))],
      ...c.lines.map((l) => [t(formatDate(l.date)), t(l.documentNumber), t(l.description + (l.reference ? ` (${l.reference})` : "")),
        Number(l.billed) ? money(l.billed) : "", Number(l.paid) ? money(l.paid) : "", money(l.balance)]),
      [bold("Closing balance"), "", "", bold(money(c.billed)), bold(money(c.paid)), bold(money(c.closingBalance))],
    ], columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 28 }, 3: { halign: "right", cellWidth: 26 }, 4: { halign: "right", cellWidth: 26 },
      5: { halign: "right", cellWidth: 28 } } });
    y = end() + 6;
  }
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text(t("A positive balance is what we owe you. Please tell us of any difference within 15 days."), 14, end() + 6);
  return finish();
}

export function saveBlob(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = `${name.replace(/[^a-z0-9_-]+/gi, "-")}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}
