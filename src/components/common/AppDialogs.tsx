import { KeyboardEvent, SyntheticEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { t } from "../../i18n/i18n";
import { DialogRequest, dialogQueue } from "../../Services/dialogs";
import ConfirmDialog from "./ConfirmDialog";

// The form behind must not take a click in the dialog for a click outside it
const keepInside = (event: SyntheticEvent) => event.stopPropagation();

const Dialog = ({ request }: { request: DialogRequest }) => {
  const [text, setText] = useState(request.kind === "text" ? request.value : "");
  const box = useRef<HTMLDivElement>(null);

  const answer = (yes: boolean) => {
    dialogQueue.close(request);
    if (request.kind === "confirm") request.resolve(yes);
    else if (request.kind === "text") request.resolve(yes ? text : null);
    else request.resolve();
  };
  const latest = useRef(answer);
  latest.current = answer;

  useEffect(() => {
    const before = document.activeElement;
    // First in line, so Escape closes this dialog and not the form behind it
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      latest.current(false);
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);

  // Tab stays in the dialog
  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    // Here and not a form's submit: Chrome doesn't submit on Enter in a date box
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && !event.nativeEvent.isComposing) {
      event.preventDefault();
      answer(true);
      return;
    }
    if (event.key !== "Tab") return;
    const stops = [...(box.current?.querySelectorAll<HTMLElement>("button, input") ?? [])];
    const edge = event.shiftKey ? stops[0] : stops[stops.length - 1];
    if (document.activeElement !== edge) return;
    event.preventDefault();
    (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
  };

  return createPortal(
    <div ref={box} className="relative z-[100002]" onKeyDown={onKeyDown} onClick={keepInside} onMouseDown={keepInside} onPointerDown={keepInside} onTouchStart={keepInside}>
      {request.kind === "confirm" ? (
        <ConfirmDialog isOpen variant={request.action ? "danger" : "warning"} title="Are you sure?" message={request.message}
          confirmLabel={request.action ?? "Yes"} cancelLabel={request.action ? "Cancel" : "No"}
          onConfirm={() => answer(true)} onCancel={() => answer(false)} />
      ) : request.kind === "message" ? (
        <ConfirmDialog isOpen variant={request.tone} title={request.tone === "success" ? "Done" : "Please note"} message={request.message}
          confirmLabel="OK" hideCancel onConfirm={() => answer(true)} onCancel={() => answer(false)} />
      ) : (
        <ConfirmDialog isOpen variant="info" title={request.message} message="" confirmLabel="OK"
          onConfirm={() => answer(true)} onCancel={() => answer(false)}>
          <input data-autofocus type={request.type} value={text} aria-label={t(request.message)} onChange={(event) => setText(event.target.value)}
            className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-100 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100" />
        </ConfirmDialog>
      )}
    </div>,
    document.body,
  );
};

/** Shows what askConfirm, askText and showMessage ask, whichever page asked. */
export default function AppDialogs() {
  const request = useSyncExternalStore(dialogQueue.subscribe, dialogQueue.current);
  const count = useRef({ request, id: 0 });
  if (count.current.request !== request) count.current = { request, id: count.current.id + 1 };
  return request ? <Dialog key={count.current.id} request={request} /> : null;
}
