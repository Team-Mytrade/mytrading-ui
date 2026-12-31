// null clears the alert. Invalid input must never send a request.
export function parseReorderLevel(input: string): number | null | undefined {
  const value = input.trim();
  if (!value) return null;
  if (!/^\d+$/.test(value)) return undefined;

  const level = Number(value);
  return Number.isSafeInteger(level) ? level : undefined;
}
