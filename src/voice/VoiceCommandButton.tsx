import { lazy, Suspense, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Mic } from "lucide-react";
import { canAccessPath } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { ct } from "./commandWords";

const VoiceCommandBox = lazy(() => import("./VoiceCommandBox"));

const ICON_BUTTON_CLASS =
  "flex items-center justify-center w-10 h-10 text-gray-500 transition-colors rounded-lg hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800";

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * The header's "say what you want to do" (backlog 10.19 LEAD-28 step 2), also Ctrl/⌘+Shift+V. In a text box that key
 * stays the browser's own "paste without formatting", and it doesn't open over a form that is already open.
 */
export default function VoiceCommandButton() {
  const { access } = useContext(AuthContext);
  const [open, setOpen] = useState(false);
  const allowed = canAccessPath(access, "/ask");

  useEffect(() => {
    if (!allowed) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey || event.code !== "KeyV") return;
      if (typing(event.target) || document.querySelector("[data-overlay]")) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [allowed]);

  if (!allowed) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={ct("Say what you want to do")} title={`${ct("Say what you want to do")} (Ctrl/⌘+Shift+V)`}
        className={ICON_BUTTON_CLASS}>
        <Mic className="h-5 w-5" />
      </button>
      {/* In document.body: the header's styling would otherwise clip it to the header's own box */}
      {open && createPortal(<Suspense fallback={null}><VoiceCommandBox onClose={() => setOpen(false)} /></Suspense>, document.body)}
    </>
  );
}
