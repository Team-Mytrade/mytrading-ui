// Services prefix field errors with the field ("accountCode: Account code 1000 is already used")
// or with its path ("items[0].quantity: ...")
const FIELD_PREFIX = /^([a-z][A-Za-z0-9]*(?:\[\d+\])?(?:\.[a-z][A-Za-z0-9]*(?:\[\d+\])?)*): (.+)$/s;

/** A service's message without the internal field name in front ("lines: Add a line" → "Add a line"). */
export const withoutFieldName = (message: string): string => FIELD_PREFIX.exec(message)?.[2] ?? message;

export const NO_PERMISSION = "You don't have permission for this action. Ask your administrator for access.";
// An answer without a message of its own carries only the name of its status ("Not Found"), which tells a person nothing
const STATUS_NAME = /^(Bad Request|Unauthorized|Forbidden|Not Found|Method Not Allowed|Conflict|Too Many Requests|Internal Server Error|Bad Gateway|Service Unavailable|Gateway Time-?out)\.?$/i;

/**
 * Takes the bare status name out of a failed answer, so every page falls back to its own words. Not on a 401: the
 * sign-in check reads that one.
 */
export const dropStatusName = (error: unknown): void => {
  const response = (error as { response?: { status: number; data?: unknown } } | undefined)?.response;
  const data = response?.data as { error?: unknown; message?: unknown } | null | undefined;
  if (!response || !data || typeof data !== "object" || response.status === 401 || !STATUS_NAME.test(String(data.error ?? "").trim())) return;
  response.data = { ...data, error: undefined, message: STATUS_NAME.test(String(data.message ?? "").trim()) ? undefined : data.message };
};

// The message to show for a failed API call, in the services' error format {status, error, message, fieldErrors}.
export const apiError = (err: any, fallback: string): string => {
  const message: string = err?.response?.data?.message || err?.response?.data?.error || "";
  if (message && !STATUS_NAME.test(message.trim())) return withoutFieldName(message);
  // A refusal without a message (e.g. from the gateway) is still a permission problem, not a failed save
  return err?.response?.status === 403 ? NO_PERMISSION : fallback;
};

// Field name -> message from a 400 response, for showing errors under form fields
export const apiFieldErrors = (err: any): Record<string, string> => {
  const fieldErrors = err?.response?.data?.fieldErrors;
  if (fieldErrors && typeof fieldErrors === "object") return fieldErrors as Record<string, string>;
  // "field: message" errors thrown by services without a fieldErrors map
  const match = FIELD_PREFIX.exec(String(err?.response?.data?.message ?? ""));
  return match ? { [match[1]]: match[2] } : {};
};
