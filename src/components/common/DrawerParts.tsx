import type { ComponentPropsWithoutRef, FormEvent, ReactNode } from "react";
import { FileText, SquarePen, X } from "lucide-react";
import { t } from "../../i18n/i18n";
import { pageInMenu } from "./pageIcon";
import "../../styles/Drawer.css";

/*
 * The parts every side drawer is made of: header, sections, field grid and footer. Dragger (add / edit) and
 * RecordDetailDrawer (details) use them; a drawer with content of its own puts them together itself.
 * Centred pop-ups use the header too, as the first thing in their data-overlay-panel (its place there is in overlay.css).
 * The look is in Drawer.css only.
 */

type DrawerHeaderProps = {
  title: ReactNode;
  /** The title's id, for aria-labelledby on the pop-up. */
  id?: string;
  /** The second line: what the form is for, or the record it is about (see RecordLine). */
  subtitle?: ReactNode;
  /** Default: the icon of the page in the menu. */
  icon?: ReactNode;
  /** Buttons before the close button, e.g. Edit. */
  actions?: ReactNode;
  /** Without it there is no close button (the pop-up closes by itself). */
  onClose?: () => void;
  closeLabel?: string;
  closeDisabled?: boolean;
};

export function DrawerHeader({ title, id, subtitle, icon, actions, onClose, closeLabel, closeDisabled }: DrawerHeaderProps) {
  const label = closeLabel ?? t("Close");
  return (
    <header className="drawer-header">
      <span className="drawer-header__icon" aria-hidden="true">{icon ?? pageInMenu()?.icon ?? <FileText />}</span>
      <div className="drawer-header__text">
        <h2 id={id}>{title}</h2>
        {subtitle && <div className="drawer-header__line">{subtitle}</div>}
      </div>
      <div className="drawer-header__actions">
        {actions}
        {onClose && (
          <button type="button" className="drawer-header__close" onClick={() => onClose()} disabled={closeDisabled} aria-label={label} title={t("Close")}>
            <X aria-hidden="true" />
          </button>
        )}
      </div>
    </header>
  );
}

/** Opens the record's form from its details. */
export const DrawerEditButton = ({ onClick }: { onClick: () => void }) => (
  <button type="button" onClick={onClick} aria-label={t("Edit this record")}>
    <SquarePen aria-hidden="true" />
    <span>{t("Edit")}</span>
  </button>
);

/** A record on the header's second line: its code, its name and its status. */
export function RecordLine({ code, name, status }: { code?: ReactNode; name?: ReactNode; status?: ReactNode }) {
  return (
    <>
      {code && <bdi className="drawer-header__code">{code}</bdi>}
      {name && <bdi className="drawer-header__name">{name}</bdi>}
      {status}
    </>
  );
}

type DrawerSectionProps = Omit<ComponentPropsWithoutRef<"section">, "title"> & {
  /** Without a title it is a plain card. */
  title?: ReactNode;
  /** A short line under the title. */
  hint?: ReactNode;
  /** At the end of the title row: a count or a button. */
  aside?: ReactNode;
};

export function DrawerSection({ title, hint, aside, className = "", children, ...rest }: DrawerSectionProps) {
  const atEnd = aside === 0 ? "0" : aside;
  return (
    <section className={`drawer-section ${className}`.trim()} aria-label={typeof title === "string" ? title : undefined} {...rest}>
      {(title || atEnd) && (
        <div className="drawer-section__head">
          <div className="drawer-section__title">
            {title && <h3>{title}</h3>}
            {hint && <p>{hint}</p>}
          </div>
          {atEnd && <div className="drawer-section__aside">{atEnd}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Two fields a row (one on phones). A field left alone on its row fills it; md:col-span-2 takes a row of its own.
 * Three a row in a wide drawer: there md:col-span-2 and -3 mean what they say.
 */
export const DrawerFields = ({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) => (
  <div className={`drawer-fields${columns === 3 ? " drawer-fields--three" : ""}`}>{children}</div>
);

/** The bar at the bottom that stays in place. Buttons in it: drawer-button, plus --main (save) or --danger. */
export function DrawerFooter({ info, children }: { info?: ReactNode; children: ReactNode }) {
  return (
    <footer className="drawer-footer">
      {info && <div className="drawer-footer__info">{info}</div>}
      <div className="drawer-footer__actions">{children}</div>
    </footer>
  );
}

type DrawerMainProps = { children: ReactNode; footer?: ReactNode; onSubmit?: (event: FormEvent<HTMLFormElement>) => void; noValidate?: boolean; className?: string };

/** What is below the header: the part that scrolls and the footer under it. A form when it has onSubmit. Takes data-* too. */
export function DrawerMain({ children, footer, onSubmit, noValidate, className = "", ...data }: DrawerMainProps) {
  const inside = (
    <>
      <div className="drawer-body">{children}</div>
      {footer}
    </>
  );
  const classes = `drawer-main ${className}`.trim();
  return onSubmit
    ? <form className={classes} noValidate={noValidate} onSubmit={onSubmit} {...data}>{inside}</form>
    : <div className={classes} {...data}>{inside}</div>;
}
