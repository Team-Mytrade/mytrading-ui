import React from "react";
import { useLocation } from "react-router";
import { RotateCcw, WifiOff } from "lucide-react";
import { CenterMessage, MESSAGE_BUTTON } from "../components/common/LoadProblem";
import { t } from "../i18n/i18n";
import { usePwa } from "./pwa";

// What Chrome, Firefox and Safari say when a page's file can't be fetched (and Vite, for its styles)
const NOT_LOADED = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

const NotLoaded: React.FC = () => {
  const { offline } = usePwa();
  return (
    <CenterMessage icon={WifiOff} size="page" title={t("This page couldn't be loaded")}
      hint={offline
          ? t("It hasn't been opened on this device since the last update, so it can't be shown while you're offline. Connect to the internet and try again.")
          : t("Check the connection and try again. If a new version has just been put in place, trying again loads it.")}>
      {/* A reload: React keeps a page that failed to load as failed */}
      <button type="button" onClick={() => window.location.reload()} className={MESSAGE_BUTTON}>
        <RotateCcw className="h-4 w-4" aria-hidden="true" /> {t("Try again")}
      </button>
    </CenterMessage>
  );
};

interface Props { path: string; children: React.ReactNode }
interface State { error: Error | null; path: string }

class Boundary extends React.Component<Props, State> {
  state: State = { error: null, path: this.props.path };

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  // Another page was chosen in the menu
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.path === state.path ? null : { error: null, path: props.path };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // Anything else is a fault in the page, not the connection: as without this boundary
    if (!NOT_LOADED.test(error.message ?? "")) throw error;
    return <NotLoaded />;
  }
}

/**
 * A page whose file can't be fetched (offline, or replaced by a newer version) says so; without this the whole app went
 * blank (backlog 9.1.3 step 2).
 */
const PageLoadBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Boundary path={useLocation().pathname}>{children}</Boundary>
);

export default PageLoadBoundary;
