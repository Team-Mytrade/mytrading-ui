import DocumentEmailDialog from "../common/DocumentEmailDialog";
import { quotationText } from "../common/customerTexts";

const API_URL = "/v1/api/sales/quotations";

export interface EmailableQuotation {
  id: number;
  quoteNumber?: string;
  customerName?: string;
  email?: string;
  validUntil?: string;
}

interface Props {
  quotation: EmailableQuotation;
  // Customer address to start with (the quotation's own email first)
  defaultTo: string;
  // The customer's language, else the company's: the text starts in it
  language?: string | null;
  companyName: string;
  // Opened by moving a draft to Sent: the email marks it sent
  markSent: boolean;
  // The same PDF as the download
  getPdf: () => Promise<Blob>;
  onClose: () => void;
  onSent: (quotation: Record<string, unknown>) => void;
  // Mark as sent without an email (no address, or sent another way)
  onSendWithoutEmail?: () => void;
}

/** Emails a quotation's PDF to the customer and shows earlier sends. */
export default function QuotationEmailDialog({
  quotation, defaultTo, language, companyName, markSent, getPdf, onClose, onSent, onSendWithoutEmail,
}: Props) {
  const number = quotation.quoteNumber || `#${quotation.id}`;
  const start = quotationText([number], quotation.customerName, companyName, language);
  return (
    <DocumentEmailDialog
      documentLabel="Quotation"
      number={number}
      endpoint={`${API_URL}/${quotation.id}`}
      recipient="customer"
      defaultTo={defaultTo}
      defaultSubject={start.subject}
      defaultMessage={start.message}
      markSent={markSent}
      getPdf={getPdf}
      onClose={onClose}
      onSent={(response) => onSent((response.quotation as Record<string, unknown>) ?? {})}
      onSendWithoutEmail={onSendWithoutEmail}
    />
  );
}
