import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import ConfirmDialog from "../../components/common/ConfirmDialog";

/** Asks before a form with changes is closed: pass `requestClose` to its onClose and draw `discardDialog` beside it. */
export function useDiscardGuard(isOpen: boolean, form: unknown, close: () => void): { requestClose: () => void; discardDialog: ReactNode } {
  const now = JSON.stringify(form);
  const opened = useRef("");
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    if (isOpen) opened.current = now;
    else setAsking(false);
    // Only as it was when the form opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  return {
    requestClose: () => {
      if (asking) return;
      if (now === opened.current) close();
      else setAsking(true);
    },
    discardDialog: createPortal(
      <ConfirmDialog
        isOpen={asking}
        variant="warning"
        title="Discard changes?"
        message="Your changes will be lost."
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setAsking(false);
          close();
        }}
        onCancel={() => setAsking(false)}
      />,
      document.body
    ),
  };
}
