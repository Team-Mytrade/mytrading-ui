import React from "react";
import { Home, RotateCcw, TriangleAlert } from "lucide-react";
import { t } from "../../i18n/i18n";
import { appUrl } from "../../utils/appPath";
import { CenterMessage, MESSAGE_BUTTON } from "./LoadProblem";

const SECOND_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3a3a3a] dark:text-gray-200 dark:hover:bg-[#2a2a2a]";

/** In place of a page (whole: of the application) that failed while it was being drawn. */
export const PageFault: React.FC<{ error: Error; onRetry: () => void; whole?: boolean }> = ({ error, onRetry, whole }) => (
  <div role="alert" data-page-fault className={`w-full ${whole ? "flex min-h-screen items-center bg-[#eaf8fa] dark:bg-[#1f1f1f]" : ""}`}>
    <CenterMessage icon={TriangleAlert} size="page" title={t("This page couldn't be shown")}
      hint={t("Some of its information is missing or incomplete. Your saved records are not affected. Try again, and if it keeps happening, tell your administrator which page it was.")}>
      <button type="button" onClick={onRetry} className={MESSAGE_BUTTON}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> {t("Try again")}
      </button>
      {/* Not a router link: this also stands where there is no router */}
      <a href={appUrl("/")} className={SECOND_BUTTON}><Home className="h-4 w-4" aria-hidden="true" /> {t("Go to the home page")}</a>
      {import.meta.env.DEV && <code dir="ltr" className="basis-full break-words pt-2 text-xs text-slate-500 dark:text-gray-400">{String(error?.message ?? error)}</code>}
    </CenterMessage>
  </div>
);

interface Props {
  /** What stands in place of the children after a fault; left out: nothing. */
  fallback?: (error: Error, retry: () => void) => React.ReactNode;
  /** Another value (another page) draws the children again. */
  resetKey?: string;
  children: React.ReactNode;
}
interface State { error: Error | null; resetKey?: string }

/**
 * Keeps a fault to the part it happened in. React takes the whole application away when a part throws while it is drawn
 * and nothing around it catches that: one null where a page expected a list left a white screen.
 */
export default class FaultBoundary extends React.Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  retry = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return this.props.fallback?.(error, this.retry) ?? null;
  }
}
