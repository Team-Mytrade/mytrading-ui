import type { PurchaseResourceConfig } from "../resource/types";
import { PURCHASE } from "./shared";

export const termsConfig: PurchaseResourceConfig = {
  title: "Terms and Conditions",
  record: { name: "title" },
  formSubtitle: "Terms that can be attached to a purchase order.",
  description: "Maintain the terms and conditions used on purchase orders.",
  endpoint: `${PURCHASE}/terms`,
  allowInlineActiveToggle: true,
  columns: [
    { key: "title", label: "Title" },
    { key: "content", label: "Content" },
    { key: "active", label: "Status" },
  ],
  fields: [
    { name: "title", label: "Title", required: true },
    { name: "active", label: "Active", type: "checkbox", defaultValue: true },
    {
      name: "content",
      label: "Content",
      type: "textarea",
      required: true,
      gridClassName: "md:col-span-2",
    },
  ],
  searchFields: ["title", "content"],
  buildPayload: (form) => ({
    title: form.title || "",
    content: form.content || "",
    active: Boolean(form.active),
  }),
};
