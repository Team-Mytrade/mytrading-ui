// Employee locations for filters and columns (docs/PAYSLIP-UAN-AND-LOCATION-FILTERS-DESIGN.md). Location is free text
// on the employee, so it is trimmed, and spellings that differ only in case or spaces ("bengaluru " / "Bengaluru")
// are one location, shown with the first spelling in alphabetical order. The payroll and headcount reports do the same.

/** The location as kept: trimmed, single spaces; "" when blank. */
export const cleanLocation = (value?: string | null): string => (value ?? "").trim().replace(/\s+/g, " ");

/** The comparison key: lower case. */
export const locationKey = (value?: string | null): string => cleanLocation(value).toLowerCase();

/** Whether {@code value} is the location chosen in a filter ("" = all). */
export const inLocation = (value: string | null | undefined, chosen: string): boolean =>
  !chosen || locationKey(value) === locationKey(chosen);

/** Every location among {@code values}, one spelling each, in alphabetical order. */
export const distinctLocations = (values: (string | null | undefined)[]): string[] => {
  const byKey = new Map<string, string>();
  values.map(cleanLocation).filter(Boolean).sort().forEach((v) => {
    if (!byKey.has(v.toLowerCase())) byKey.set(v.toLowerCase(), v);
  });
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b));
};
