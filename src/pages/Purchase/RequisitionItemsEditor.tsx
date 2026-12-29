import type { Dispatch, SetStateAction } from "react";
import RequisitionNote from "../../smartchecks/RequisitionNote";
import LineItemsEditor, { type LineItem } from "./LineItemsEditor";
import { lineItemProducts } from "./configs/shared";
import type { OptionsByField, PurchaseRecord } from "./resource/types";

const UNITS = ["PIECES", "BOX", "PACK", "KILOGRAM", "GRAM", "LITRE", "METER"];

type Props = {
  form: PurchaseRecord;
  setForm: Dispatch<SetStateAction<PurchaseRecord>>;
  options: OptionsByField;
};

export default function RequisitionItemsEditor({ form, setForm, options }: Props) {
  const catalogue = options.productId ?? [];
  const products = lineItemProducts(catalogue);
  const items: LineItem[] = Array.isArray(form.items) ? form.items : [];

  const withProductDetails = (lines: LineItem[]) =>
    lines.map((line) => {
      const product = catalogue.find((option) => String(option.value) === String(line.productId))?.raw;
      if (!product) return line;
      const saved = line as PurchaseRecord;
      return {
        ...line,
        productCode: product.productCode ?? saved.productCode ?? "",
        productName: product.productName ?? line.productName ?? "",
        unitOfMeasure: line.unitOfMeasure || product.uom || "PIECES",
      };
    });

  return (
    <>
      <RequisitionNote
        products={products.map((product, index) => ({
          id: String(product.id), code: catalogue[index].raw?.productCode, name: product.productName,
          uom: product.uom, units: product.units, purchaseUnit: product.purchaseUnit,
        }))}
        items={items}
        date={String(form.requiredByDate || "")}
        notes={String(form.notes || "")}
        onAdd={(added) => setForm((current) => ({
          ...current,
          items: withProductDetails(added.items),
          ...(added.date ? { requiredByDate: added.date } : {}),
          ...(added.notes ? { notes: added.notes } : {}),
        }))}
      />
      <LineItemsEditor
        items={items}
        onChange={(lines) => setForm((current) => ({ ...current, items: withProductDetails(lines) }))}
        products={products}
        uomOptions={UNITS}
      />
    </>
  );
}
