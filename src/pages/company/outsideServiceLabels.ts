/** The services outside MyTrade a company can switch off (OutsideServiceSettings.Kind in user-service). */
export const OUTSIDE_SERVICE_LABELS: Record<string, string> = {
  SMS: "Text messages (SMS)",
  WHATSAPP: "WhatsApp messages",
  TEAM_CHAT: "Slack and Microsoft Teams",
  PUSH: "Phone and browser notifications",
  WEBHOOKS: "Webhooks to your own systems",
  PAYMENTS: "Online payment gateways",
  CARD_TERMINALS: "Card terminals at the till",
  BANK_FEEDS: "Live bank feeds",
  STORES: "Online stores and marketplaces",
  AD_LEADS: "Leads from ads and IndiaMART",
};
