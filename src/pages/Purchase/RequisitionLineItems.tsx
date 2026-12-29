import PurchaseResourcePage from "./PurchaseResourcePage";
import { requisitionLineItemConfig } from "./configs/requisitionLineItem";

export default function RequisitionLineItems() {
  return <PurchaseResourcePage config={requisitionLineItemConfig} />;
}