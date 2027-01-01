import { useEffect } from "react";
import { t } from "../../i18n/i18n";
import { DrawerHeader, DrawerMain } from "./DrawerParts";
import "../../styles/RecordDetailDrawer.css";

interface RecordDetailDrawerProps {
  isOpen: boolean;
  title: string;
  subtitle?: React.ReactNode;
  /** Default: the icon of the page in the menu. */
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
  /** A DrawerFooter, for a drawer with buttons. */
  footer?: React.ReactNode;
  drawerWidth?: number;
  isResizing?: boolean;
  resizeHandle?: React.ReactNode;
  /** Buttons shown in the header, just before the close (✕) button — e.g. an Edit icon. */
  headerActions?: React.ReactNode;
}

/** Reusable, non-navigating detail view for table rows. */
const RecordDetailDrawer: React.FC<RecordDetailDrawerProps> = ({
  isOpen,
  title,
  subtitle,
  icon,
  onClose,
  children,
  footer,
  drawerWidth,
  isResizing = false,
  resizeHandle,
  headerActions,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const originalOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.body.style.overflow = originalOverflow;
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  return (
    <div className={`record-detail-drawer ${isOpen ? "is-open" : ""}`} aria-hidden={!isOpen}>
      <button type="button" className="record-detail-drawer__backdrop" onClick={onClose} aria-label={t("Close")} tabIndex={isOpen ? 0 : -1} />
      <aside className={`record-detail-drawer__panel ${isResizing ? "is-resizing" : ""}`} style={drawerWidth ? { width: `${drawerWidth}px` } : undefined} aria-label={title} aria-modal="true" role="dialog">
        {resizeHandle}
        <DrawerHeader title={title} subtitle={subtitle} icon={icon} actions={headerActions} onClose={onClose} />
        <DrawerMain footer={footer}>{children}</DrawerMain>
      </aside>
    </div>
  );
};

export default RecordDetailDrawer;
