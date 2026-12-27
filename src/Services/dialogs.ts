/**
 * Questions and messages in the app's own dialog, instead of the browser's confirm(), prompt() and alert().
 * AppDialogs (in App.tsx) shows them, one at a time.
 */
export type DialogRequest =
  | { kind: "confirm"; message: string; action?: string; resolve: (yes: boolean) => void }
  | { kind: "text"; message: string; value: string; type: "text" | "date"; resolve: (text: string | null) => void }
  | { kind: "message"; message: string; tone: "warning" | "success"; resolve: () => void };

let waiting: DialogRequest[] = [];
const listeners = new Set<() => void>();
const update = (next: DialogRequest[]) => {
  waiting = next;
  listeners.forEach((listener) => listener());
};

export const dialogQueue = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  current: (): DialogRequest | null => waiting[0] ?? null,
  close: (request: DialogRequest) => update(waiting.filter((other) => other !== request)),
};

/** Asks yes or no. `action` ("Delete", "Remove") names the button of something that takes data away. */
export const askConfirm = (message: string, action?: string) =>
  new Promise<boolean>((resolve) => update([...waiting, { kind: "confirm", message, action, resolve }]));

/** Asks for a text or a date; null when cancelled. */
export const askText = (message: string, value = "", type: "text" | "date" = "text") =>
  new Promise<string | null>((resolve) => update([...waiting, { kind: "text", message, value, type, resolve }]));

/** Says something, with an OK button. */
export const showMessage = (message: string, tone: "warning" | "success" = "warning") =>
  new Promise<void>((resolve) => update([...waiting, { kind: "message", message, tone, resolve }]));
