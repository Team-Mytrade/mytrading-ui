import PurchaseResourcePage from "./PurchaseResourcePage";
import { deliveryConfig } from "./configs/delivery";

export default function Deliveries() {
  return <PurchaseResourcePage config={deliveryConfig} />;
}