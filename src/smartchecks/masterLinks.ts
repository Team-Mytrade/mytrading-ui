import { APP_ROUTES, recordLink } from "../utils/appRoutes";

export type MasterKind = "products" | "customers" | "vendors";

/** Where a product, customer or vendor is changed (a customer: seen, for who may not edit). */
export const masterLink = (kind: MasterKind, id: number, name: string, canUpdate: boolean) => {
  if (kind === "customers") return canUpdate ? `/customers/edit/${id}` : `/crm-view/customers/${id}`;
  return (kind === "products" ? recordLink(APP_ROUTES.products, "productId", id, "productName", name)
    : recordLink(APP_ROUTES.vendors, "vendorId", id, "vendorName", name))?.to ?? "#";
};
