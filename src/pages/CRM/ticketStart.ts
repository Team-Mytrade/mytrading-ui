import type { MessageRecord } from "../../messages/messagesApi";

// A service ticket made from an email or WhatsApp conversation (backlog 8.5.7, step 2): the conversation screens send
// it to CRM → Service tickets, whose New ticket starts filled in and follows that conversation. The customer's later
// messages there land on the ticket, and its answers go back the same way.

export interface TicketStart {
  record: MessageRecord;
  id: number;
  channel: "EMAIL" | "WHATSAPP";
  // The email conversation (its first mail's Message-ID) or the WhatsApp number
  sourceKey: string;
  subject: string;
  description: string;
}

export const TICKET_START = "ticketStart";

/** Where a conversation can become a ticket: a ticket is for a customer or a lead, so not from a deal. */
export const canMakeTicket = (record: MessageRecord) => record !== "DEAL";

/** The navigation state that opens New ticket filled in. */
export const ticketStartState = (start: TicketStart) => ({ [TICKET_START]: start });

export const ticketStartOf = (state: unknown): TicketStart | null => {
  const start = state && typeof state === "object" ? (state as Record<string, unknown>)[TICKET_START] : null;
  return start && typeof start === "object" && (start as TicketStart).sourceKey ? (start as TicketStart) : null;
};

/** What a WhatsApp number or an email conversation is called on a ticket. */
export const sourceLabel = (channel: string | null | undefined, sourceKey: string | null | undefined) =>
  !sourceKey ? null : channel === "WHATSAPP" || /^\+\d+$/.test(sourceKey) ? { kind: "WhatsApp", value: sourceKey } : { kind: "Email conversation", value: null };
