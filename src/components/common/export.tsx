import { useMemo, useState } from "react";
import { ArrowDownTrayIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { jsPDF } from "jspdf";
import { createPdf } from "../../utils/pdfDocument";
import autoTable, { RowInput, UserOptions } from "jspdf-autotable";
import { ToasterService } from "../../Services/ToasterService";
import { FloatingDateRangePicker } from "../inputfeild/FloatingInput";
import { todayIso } from "../../utils/localDate";
import { publicAsset } from "../../utils/assets";
import { usePermissions } from "../../access/usePermissions";
import { loadCompany, loadCompanyLogo } from "../../company/companyApi";
import { brandShade } from "../../company/brand";
import { formatDate, formatDateTime, pdfText } from "../../company/format";

type Primitive = string | number | boolean | null | undefined | Date;
type ExportRangePreset = "all" | "1m" | "3m" | "6m" | "custom";

export type PdfExportColumn<T extends object> = {
  key?: keyof T | string;
  header: string;
  accessor?: (row: T, index: number) => Primitive;
  align?: "left" | "center" | "right";
  width?: number;
};

export type PdfExportMeta = {
  label: string;
  value: Primitive;
};

export type ListingPdfOptions<T extends object> = {
  title: string;
  data: T[];
  columns?: PdfExportColumn<T>[];
  fileName?: string;
  subtitle?: string;
  companyName?: string;
  generatedBy?: string;
  logoSrc?: string;
  reportLabel?: string;
  metadata?: PdfExportMeta[];
  orientation?: "portrait" | "landscape";
  includeSerialNumber?: boolean;
  serialNumberLabel?: string
  emptyMessage?: string;
  /** Opens the print dialog for the same PDF instead of downloading it (report print view, 8.2). */
  print?: boolean;
  /** Returns the PDF as a Blob instead of downloading it (to share it as a file). */
  asBlob?: boolean;
  /** Small print with narrow cells, for tables of many columns (P&L trend). */
  compact?: boolean;
};

// Prints a PDF from a hidden frame, so no pop-up window is needed
const printPdf = (doc: jsPDF) => {
  const url = String(doc.output("bloburl"));
  const frame = document.createElement("iframe");
  frame.style.position = "fixed";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.src = url;
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    window.setTimeout(() => {
      frame.remove();
      URL.revokeObjectURL(url);
    }, 60_000);
  };
  document.body.appendChild(frame);
};

export type ListingPdfExportButtonProps<T extends object> = Omit<
  ListingPdfOptions<T>,
  "data" | "metadata"
> & {
  data: T[];
  disabled?: boolean;
  buttonLabel?: string;
  buttonClassName?: string;
  metadata?: PdfExportMeta[] | ((rows: T[], rangeLabel: string) => PdfExportMeta[]);
  dateAccessor?: (row: T) => Primitive;
};

const BRAND = {
  // The company's colour (brand.ts), read when each PDF is drawn
  get primary() { return brandShade(600); },
  get primaryDark() { return brandShade(700); },
  ink: [15, 23, 42] as [number, number, number],
  muted: [100, 116, 139] as [number, number, number],
  border: [226, 232, 240] as [number, number, number],
  surface: [248, 250, 252] as [number, number, number],
};

// A number with an optional currency before or after it: "Rs. 25,000.00", "AED -1,234.5", "1.234,50 €", "12"
const AMOUNT_TEXT = /^(?:[A-Z]{3}\s?|Rs\.\s?|[$€£¥₹]\s?)?-?[\d.,\s]*\d(?:\s?(?:[A-Z]{3}|[$€£¥₹]))?$|^-+$/;

const toTitle = (value: string) =>
  value
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (char) => char.toUpperCase());

const formatValue = (value: Primitive): string => {
  if (value == null || value === "") return "-";
  if (value instanceof Date) return formatDate(value);
  if (typeof value === "boolean") return value ? "Active" : "Inactive";
  return String(value);
};

const fileSafe = (value: string) =>
  value
    .trim()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "");

const toDateInputValue = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getPastDate = (months: number) => {
  const date = new Date();
  date.setMonth(date.getMonth() - months);
  return date;
};

const inferDateValue = <T extends object>(row: T): Date | null => {
  const record = row as Record<string, unknown>;
  const keys = [
    "createdAt",
    "createdDate",
    "updatedAt",
    "modifiedAt",
    "date",
    "orderDate",
    "quotationDate",
    "targetDate",
    "period",
    "scheduledDate",
    "refundDate",
    "returnDate",
    "requestedDate",
    "timestamp",
  ];

  for (const key of keys) {
    const value = record[key];
    if (!value) continue;
    const date = new Date(String(value));
    if (!Number.isNaN(date.getTime())) return date;
  }

  return null;
};

const normalizeExportDate = (value: Primitive) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date;
};

const getAutoColumns = <T extends object>(
  data: T[]
): PdfExportColumn<T>[] => {
  const firstRow = (data[0] ?? {}) as Record<string, unknown>;
  return Object.keys(firstRow)
    .filter((key) => !["actions", "password", "token"].includes(key.toLowerCase()))
    .map((key) => ({
      key,
      header: toTitle(key),
    }));
};

const getColumnValue = <T extends object>(
  row: T,
  column: PdfExportColumn<T>,
  index: number
) => {
  if (column.accessor) return column.accessor(row, index);
  if (!column.key) return "";
  return (row as Record<string, unknown>)[String(column.key)] as Primitive;
};

const getStoredUserName = () => {
  if (typeof window === "undefined") return "My Trading";

  try {
    const user = JSON.parse(window.localStorage.getItem("user") || "null");
    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim();
    return user?.fullName || fullName || user?.name || user?.username || "My Trading";
  } catch {
    return "My Trading";
  }
};

const getFilterSummary = (metadata?: PdfExportMeta[]) => {
  if (!metadata?.length) return "";

  const rangeItem = metadata.find((item) => item.label.toLowerCase() === "range");
  const otherItems = metadata.filter((item) => item.label.toLowerCase() !== "range");
  const rangeValue = rangeItem ? formatValue(rangeItem.value) : "";
  const rangeText =
    !rangeValue || rangeValue.toLowerCase() === "all records"
      ? "Date range: No range added, all report"
      : rangeValue.includes(" to ")
        ? `Date range: From ${rangeValue.split(" to ")[0]} to ${rangeValue.split(" to ")[1]}`
        : `Date range: ${rangeValue}`;
  const otherText = otherItems
    .map((item) => `${item.label}: ${formatValue(item.value)}`)
    .join(" | ");

  return [rangeText, otherText].filter(Boolean).join(" | ");
};

/** Loads a public branding image for reuse in all PDF exports. */
export const loadImageAsDataUrl = (src: string) => {
  if (typeof window === "undefined") return Promise.resolve<string | null>(null);

  return new Promise<string | null>((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext("2d");

      if (!context) {
        resolve(null);
        return;
      }

      context.drawImage(image, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
};

type PdfLogo = { dataUrl: string; format: "PNG" | "JPEG" | "WEBP"; width?: number; height?: number };

/**
 * Header branding: a logo passed by the caller, else the company's own logo, else the company name,
 * else (company details unavailable) the app logo.
 */
const resolveBranding = async (companyName?: string, logoSrc?: string) => {
  const company = await loadCompany();
  const name = companyName ?? company?.companyName ?? "My Trading";
  if (logoSrc) {
    const dataUrl = await loadImageAsDataUrl(logoSrc);
    return { name, logo: dataUrl ? ({ dataUrl, format: "PNG" } as PdfLogo) : null };
  }
  const companyLogo = await loadCompanyLogo();
  if (companyLogo) return { name, logo: companyLogo as PdfLogo };
  if (company) return { name, logo: null };
  const appLogo = await loadImageAsDataUrl(publicAsset("images/logo/logo.png"));
  return { name, logo: appLogo ? ({ dataUrl: appLogo, format: "PNG" } as PdfLogo) : null };
};

/** Size of a logo drawn inside a box, keeping its proportions (the app logo fills the box). */
export const fitLogo = (logo: { width?: number; height?: number }, boxWidth: number, boxHeight: number) => {
  if (!logo.width || !logo.height) return { width: boxWidth, height: boxHeight };
  const scale = Math.min(boxWidth / logo.width, boxHeight / logo.height);
  return { width: logo.width * scale, height: logo.height * scale };
};

const drawHeader = <T extends object>(
  doc: jsPDF,
  options: Required<Pick<ListingPdfOptions<T>, "title" | "companyName" | "reportLabel">> &
    Pick<ListingPdfOptions<T>, "subtitle" | "metadata">,
  pageWidth: number,
  logo?: PdfLogo | null
) => {
  // Taller header band for breathing room
  doc.setFillColor(...BRAND.primary);
  doc.rect(0, 0, pageWidth, 20, "F");

  // Subtle accent strip under the band for depth
  doc.setFillColor(...BRAND.primaryDark);
  doc.rect(0, 20, pageWidth, 1, "F");

  if (logo) {
    const size = fitLogo(logo, 36, 9);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(14, 4, 40, 12, 2, 2, "F");
    doc.addImage(logo.dataUrl, logo.format, 16 + (36 - size.width) / 2, 5.5 + (9 - size.height) / 2, size.width, size.height);
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(options.companyName, 14, 13);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.text(options.reportLabel.toUpperCase(), pageWidth - 14, 13, { align: "right" });

  // Title block
  doc.setTextColor(...BRAND.ink);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text(options.title, 14, 32);

  if (options.subtitle) {
    doc.setTextColor(...BRAND.muted);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(options.subtitle, 14, 38.5);
  }

  // e.g. "Generated 13/10/2026, 05:45 PM" in the company's date and time style
  const generated = `Generated ${formatDateTime(new Date())}`;
  doc.setTextColor(...BRAND.muted);
  doc.setFontSize(8);
  doc.text(generated, pageWidth - 14, 32, { align: "right" });

  // Metadata shown as a light chip/banner row instead of plain text
  const filterSummary = getFilterSummary(options.metadata);
  if (filterSummary) {
    const y = options.subtitle ? 45 : 40;
    doc.setFillColor(...BRAND.surface);
    doc.roundedRect(14, y - 4.5, pageWidth - 28, 8, 1.5, 1.5, "F");
    doc.setTextColor(...BRAND.muted);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(filterSummary, 18, y, { maxWidth: pageWidth - 36 });
  }
};

const drawFooter = (
  doc: jsPDF,
  pageWidth: number,
  pageHeight: number,
  generatedBy: string
) => {
  const pageCount = doc.getNumberOfPages();

  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);

    // Light footer band instead of a bare line
    doc.setFillColor(...BRAND.surface);
    doc.rect(0, pageHeight - 14, pageWidth, 14, "F");
    doc.setDrawColor(...BRAND.border);
    doc.setLineWidth(0.2);
    doc.line(0, pageHeight - 14, pageWidth, pageHeight - 14);

    doc.setTextColor(...BRAND.muted);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(`Generated by ${generatedBy}`, 14, pageHeight - 6);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - 14, pageHeight - 6, {
      align: "right",
    });
  }
};

export async function exportListingPdf<T extends object>({
  title,
  data,
  columns,
  fileName,
  subtitle,
  companyName,
  generatedBy = getStoredUserName(),
  logoSrc,
  reportLabel = "Listing Export",
  metadata = [],
  orientation = "landscape",
  includeSerialNumber = true,
   serialNumberLabel = "Sl No", 
  emptyMessage = "No records available",
  print = false,
  asBlob = false,
  compact = false,
}: ListingPdfOptions<T>): Promise<Blob | void> {
  const doc = await createPdf({ orientation, unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const exportColumns = columns?.length ? columns : getAutoColumns(data);

  const head = [
    [
      ...(includeSerialNumber ? [serialNumberLabel] : []),
      ...exportColumns.map((column) => column.header),
    ],
  ];

  const body: RowInput[] =
    data.length > 0
      ? data.map((row, index) => [
          ...(includeSerialNumber ? [String(index + 1)] : []),
          // See pdfText
          ...exportColumns.map((column) => pdfText(formatValue(getColumnValue(row, column, index)))),
        ])
      : [[emptyMessage]];

  const startY = metadata.length ? (subtitle ? 56 : 52) : subtitle ? 46 : 42;

  return resolveBranding(companyName, logoSrc).then((branding) => {
    drawHeader(
      doc,
      { title, subtitle, companyName: branding.name, reportLabel, metadata },
      pageWidth,
      branding.logo
    );

    const columnStyles: UserOptions["columnStyles"] = {};
    // Amount and number columns ("Rs. 25,000.00", "AED 1,234.50", "1.234,50 €") line up on the right.
    const isAmountColumn = (column: PdfExportColumn<T>) =>
      data.length > 0 &&
      data.every((row, rowIndex) => AMOUNT_TEXT.test(pdfText(formatValue(getColumnValue(row, column, rowIndex)))));
    exportColumns.forEach((column, index) => {
      columnStyles[(includeSerialNumber ? index + 1 : index).toString()] = {
        halign: column.align ?? (isAmountColumn(column) ? "right" : "left"),
        cellWidth: column.width,
      };
    });

    if (includeSerialNumber) {
      columnStyles["0"] = { halign: "center", cellWidth: 10 };
    }

    autoTable(doc, {
  head,
  body,
  startY,
  margin: { left: 14, right: 14, top: startY, bottom: 22 },   // ← add top: startY
  styles: {
    font: "helvetica",
    fontSize: compact ? 6.2 : 8.3,
    cellPadding: compact ? { top: 1.2, right: 1, bottom: 1.2, left: 1 } : { top: 3, right: 3, bottom: 3, left: 3 },
    overflow: "linebreak",
    valign: "middle",
    lineColor: BRAND.border,
    lineWidth: 0.15,
    textColor: BRAND.ink,
  },
  headStyles: {
    fillColor: BRAND.primaryDark,
    textColor: [255, 255, 255],
    fontStyle: "bold",
    halign: "left",
    fontSize: compact ? 6.2 : 8.5,
    cellPadding: compact ? { top: 1.5, right: 1, bottom: 1.5, left: 1 } : { top: 3.5, right: 3, bottom: 3.5, left: 3 },
  },
  alternateRowStyles: {
    fillColor: BRAND.surface,
  },
  columnStyles,
  didDrawPage: () => {
    drawHeader(
      doc,
      { title, subtitle, companyName: branding.name, reportLabel, metadata },
      pageWidth,
      branding.logo
    );
  },
});

    drawFooter(doc, pageWidth, pageHeight, generatedBy);

    if (asBlob) return doc.output("blob") as Blob;
    if (print) printPdf(doc);
    else doc.save(`${fileSafe(fileName || title)}_${todayIso()}.pdf`);
  });
}

export function ListingPdfExportButton<T extends object>({
  title,
  data,
  columns,
  fileName,
  subtitle,
  companyName,
  generatedBy,
  logoSrc,
  reportLabel = "Listing Export",
  metadata = [],
  orientation = "landscape",
  includeSerialNumber = true,
    serialNumberLabel, 
  emptyMessage = "No records available",
  disabled = false,
  buttonLabel = "PDF",
  buttonClassName = "",
  dateAccessor,
}: ListingPdfExportButtonProps<T>) {
  const { canExport } = usePermissions();
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportPreset, setExportPreset] = useState<ExportRangePreset>("all");
  const [exportFromDate, setExportFromDate] = useState<Date | null>(null);
  const [exportToDate, setExportToDate] = useState<Date | null>(new Date());

  const getRowDate = (row: T) =>
    dateAccessor ? normalizeExportDate(dateAccessor(row)) : inferDateValue(row);

  const hasDateColumn = useMemo(
    () => data.some((row) => getRowDate(row)),
    [data, dateAccessor]
  );

  const exportRows = useMemo(() => {
    if (exportPreset === "all") return data;
    if (!exportFromDate || !exportToDate || !hasDateColumn) return [];

    const from = new Date(exportFromDate);
    from.setHours(0, 0, 0, 0);
    const to = new Date(exportToDate);
    to.setHours(23, 59, 59, 999);

    return data.filter((row) => {
      const rowDate = getRowDate(row);
      return rowDate ? rowDate >= from && rowDate <= to : false;
    });
  }, [data, exportFromDate, exportPreset, exportToDate, hasDateColumn, dateAccessor]);

  const handlePresetChange = (preset: ExportRangePreset) => {
    setExportPreset(preset);
    setExportToDate(new Date());

    if (preset === "all") {
      setExportFromDate(null);
      return;
    }

    if (preset === "custom") {
      setExportFromDate((current) => current || getPastDate(1));
      return;
    }

    const months = preset === "1m" ? 1 : preset === "3m" ? 3 : 6;
    setExportFromDate(getPastDate(months));
  };

  const handleOpen = () => {
    handlePresetChange("all");
    setShowExportModal(true);
  };

  const handleDownload = () => {
    if (exportPreset !== "all" && (!exportFromDate || !exportToDate)) {
      ToasterService.error("Date range required", "Select both from and to dates.");
      return;
    }

    if (
      exportPreset !== "all" &&
      exportFromDate &&
      exportToDate &&
      exportFromDate > exportToDate
    ) {
      ToasterService.error("Invalid date range", "From date cannot be after To date.");
      return;
    }

    const rangeLabel =
      exportPreset === "all"
        ? "All records"
        : `${toDateInputValue(exportFromDate as Date)} to ${toDateInputValue(exportToDate as Date)}${
            hasDateColumn ? "" : " (no date column found)"
          }`;
    const resolvedMetadata =
      typeof metadata === "function"
        ? metadata(exportRows, rangeLabel)
        : [
            { label: "Total", value: exportRows.length },
            { label: "Range", value: rangeLabel },
            ...metadata,
          ];

    exportListingPdf<T>({
      title,
      data: exportRows,
      columns,
      fileName,
      subtitle,
      companyName,
      generatedBy,
      logoSrc,
      reportLabel,
      metadata: resolvedMetadata,
      orientation,
      includeSerialNumber,
      serialNumberLabel,
      emptyMessage,
    });
    setShowExportModal(false);
  };

  // Exporting needs the page module's EXPORT permission
  if (!canExport) return null;

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        disabled={disabled || data.length === 0}
        className={`my-[3px] flex h-10 items-center justify-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-sm font-medium text-cyan-700 transition hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50 ${buttonClassName}`}
        title={`Export ${title} as PDF`}
      >
        <ArrowDownTrayIcon className="h-4 w-4" />
        <span>{buttonLabel}</span>
      </button>

      {showExportModal && (
        <div data-overlay data-overlay-dim className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div data-overlay-panel className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div data-overlay-header className="flex items-start justify-between border-b border-gray-100 p-5">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Export {title} PDF</h3>
                <p className="mt-1 text-xs text-gray-500">
                  Choose a statement-style period before downloading.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="rounded-lg p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"
                aria-label="Close export options"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "All", value: "all" },
                  { label: "1 Month", value: "1m" },
                  { label: "3 Months", value: "3m" },
                  { label: "6 Months", value: "6m" },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handlePresetChange(option.value as ExportRangePreset)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                      exportPreset === option.value
                        ? "border-cyan-500 bg-cyan-50 text-cyan-700"
                        : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => handlePresetChange("custom")}
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm font-medium transition ${
                  exportPreset === "custom"
                    ? "border-cyan-500 bg-cyan-50 text-cyan-700"
                    : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                Custom date range
              </button>

              {exportPreset !== "all" && (
                <FloatingDateRangePicker
                  label="Date Range"
                  startDate={exportFromDate}
                  endDate={exportToDate}
                  onChange={([startDate, endDate]) => {
                    setExportPreset("custom");
                    setExportFromDate(startDate);
                    setExportToDate(endDate);
                  }}
                  maxDate={new Date()}
                  monthsShown={1}
                  closeOnSelect
                  helperText="Select the start and end date for this PDF export."
                  className="mb-0"
                />
              )}

              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
                PDF will include {exportRows.length}{" "}
                {exportPreset === "all" ? "total" : "date range"} matching records.
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 p-5">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700"
              >
                Download PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default exportListingPdf;
