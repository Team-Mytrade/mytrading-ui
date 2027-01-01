import { forwardRef, type ButtonHTMLAttributes } from "react";
import { PlusIcon } from "@heroicons/react/24/solid";
import { PermissionAction, usePermissions } from "../../access/usePermissions";
import { t } from "../../i18n/i18n";

/**
 * The one look for every "Add / New / Create" button in the app (user's standard, 2027-01-01): white with a
 * border and text in the brand teal, a light teal wash on hover. In dark mode: the page's dark card colour
 * with the light teal. Pages with their own add buttons use this too.
 */
export const ADD_BUTTON_COLORS =
  "border border-[rgb(var(--brand-600,0_151_167))] bg-white text-[rgb(var(--brand-700,0_111_122))] shadow-[0_1px_2px_rgba(15,23,42,0.06)] " +
  "hover:border-[rgb(var(--brand-700,0_111_122))] hover:bg-[rgb(var(--brand-50,236_254_255))] hover:text-[rgb(var(--brand-800,21_94_117))] focus-visible:ring-[rgb(var(--brand-300,77_208_225))] " +
  "dark:border-[rgb(var(--brand-400,38_198_218))] dark:bg-[#272727] dark:text-[rgb(var(--brand-300,77_208_225))] dark:hover:bg-[#2e2e2e]";

type AddButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label?: string;
  // Permission (in the page's module) the button needs; hidden without it. null shows it to everyone.
  permission?: PermissionAction | null;
  // Every Add button reads just "+ Add" (the page already says what is added); the full label stays as the
  // tooltip and for screen readers. short={false} keeps the full label, for a page with more than one Add button.
  short?: boolean;
};

export const AddButton = forwardRef<HTMLButtonElement, AddButtonProps>(
  ({ label = "Add", className = "", type = "button", permission = "CREATE", short = true, ...props }, ref) => {
    const { can } = usePermissions();
    if (permission && !can(permission)) return null;
    return (
      <button
        ref={ref}
        type={type}
        className={[
          "app-add-button inline-flex h-7 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 font-medium transition-colors",
          ADD_BUTTON_COLORS,
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          "disabled:cursor-not-allowed disabled:opacity-50",
          className,
        ].join(" ")}
        title={short ? t(label) : undefined}
        aria-label={short ? t(label) : undefined}
        {...props}
      >
        <PlusIcon className="h-4 w-4" aria-hidden="true" />
        <span>{t(short ? "Add" : label)}</span>
      </button>
    );
  }
);

AddButton.displayName = "AddButton";
