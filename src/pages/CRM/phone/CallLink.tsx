import { PhoneIcon } from "@heroicons/react/24/outline";
import { NothingAtAll } from "../../../consent/ContactConsent";
import { t } from "../../../i18n/i18n";
import { phoneDigits } from "../../Sales/rep/repApi";

/** Calls the number; blocked: they asked not to be called. */
export default function CallLink({ phone, blocked, small = false }: { phone?: string | null; blocked: boolean; small?: boolean }) {
  const digits = phoneDigits(phone);
  if (!digits) return null;
  if (blocked) return <NothingAtAll calls />;
  return (
    <a href={`tel:${digits}`} aria-label={t("Call {name}", { name: phone ?? "" })} title={phone ?? undefined} data-call
      className={`grid shrink-0 place-items-center rounded-full bg-cyan-50 text-cyan-700 dark:bg-cyan-950/40 dark:text-cyan-300 ${small ? "h-8 w-8" : "h-10 w-10"}`}>
      <PhoneIcon className={small ? "h-4 w-4" : "h-5 w-5"} />
    </a>
  );
}
