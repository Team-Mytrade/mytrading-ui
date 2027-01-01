import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { ToasterService } from "../../../Services/ToasterService";
import { t } from "../../../i18n/i18n";
import type { FieldConfig, OptionsByField, PurchaseRecord, PurchaseResourceConfig } from "./types";
import { asArray, optionsFromRows } from "./values";

/** Whether a dropdown lists the page's own records (e.g. Parent Category), so they needn't be fetched twice. */
const usesOwnList = (field: FieldConfig, endpoint: string) => field.optionsEndpoint === endpoint && !field.getOptionsParams;

export function useResourceData({ endpoint, title, fields }: Pick<PurchaseResourceConfig, "endpoint" | "title" | "fields">) {
  const [rows, setRows] = useState<PurchaseRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [fetchedOptions, setFetchedOptions] = useState<OptionsByField>({});

  const loadRows = useCallback(async () => {
    setLoadError(null);
    setLoading(true);
    try {
      const { data } = await axios.get(endpoint);
      setRows(asArray(data));
    } catch (error) {
      setLoadError(error);
      console.error(`Failed to load ${title}`, error);
      ToasterService.error(t("Failed to load {item}", { item: t(title) }));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [endpoint, title]);

  const loadOptions = useCallback(async () => {
    const lookups = fields.filter((field) => field.optionsEndpoint && !usesOwnList(field, endpoint));
    const loaded = await Promise.all(
      lookups.map(async (field) => {
        try {
          const { data } = await axios.get(field.optionsEndpoint!, { params: field.getOptionsParams?.() });
          return [field.name, optionsFromRows(asArray(data), field)] as const;
        } catch (error) {
          console.error(`Failed to load options for ${field.name}`, error);
          return [field.name, []] as const;
        }
      })
    );
    setFetchedOptions(Object.fromEntries(loaded));
  }, [endpoint, fields]);

  const options = useMemo<OptionsByField>(() => {
    const own = fields.filter((field) => usesOwnList(field, endpoint));
    return { ...fetchedOptions, ...Object.fromEntries(own.map((field) => [field.name, optionsFromRows(rows, field)])) };
  }, [endpoint, fields, fetchedOptions, rows]);

  const reload = useCallback(() => Promise.all([loadRows(), loadOptions()]), [loadRows, loadOptions]);

  useEffect(() => {
    void reload();
    const refresh = () => void reload();
    // The table toolbar's Refresh button
    window.addEventListener("reusable-table:refresh", refresh);
    return () => window.removeEventListener("reusable-table:refresh", refresh);
  }, [reload]);

  const updateRow = useCallback((id: PurchaseRecord["id"], changes: PurchaseRecord) => {
    setRows((current) => current.map((row) => (String(row.id) === String(id) ? { ...row, ...changes } : row)));
  }, []);

  return { rows, loading, loadError, options, loadRows, reload, updateRow };
}
