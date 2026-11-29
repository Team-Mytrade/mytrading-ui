import React from "react";
import { useLocation } from "react-router";
import { WifiOff } from "lucide-react";
import { t } from "../i18n/i18n";
import { usePwa } from "./pwa";

// What Chrome, Firefox and Safari say when a page's file can't be fetched (and Vite, for its styles)
const NOT_LOADED = /dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

const NotLoaded: React.FC = () => {
  const { offline } = usePwa();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <WifiOff className="h-10 w-10 text-gray-400" />
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100">{t("This page couldn't be loaded")}</h2>
      <p className="max-w-md text-sm text-gray-600 dark:text-gray-300">
        {offline
          ? t("It hasn't been opened on this device since the last update, so it can't be shown while you're offline. Connect to the internet and try again.")
          : t("Check the connection and try again. If a new version has just been put in place, trying again loads it.")}
      </p>
      {/* A reload: React keeps a page that failed to load as failed */}
      <button type="button" onClick={() => window.location.reload()} className="rounded-md bg-cyan-600 px-4 py-2 text-sm font-medium text-white hover:bg-cyan-700">
        {t("Try again")}
      </button>
    </div>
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
