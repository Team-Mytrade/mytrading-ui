import { Compass, Home } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { CenterMessage, MESSAGE_BUTTON } from "../../components/common/LoadProblem";
import PageMeta from "../../components/common/PageMeta";
import { t } from "../../i18n/i18n";

/** An address no page has. */
export default function NotFound() {
  const navigate = useNavigate();
  return (
    <>
      <PageMeta title={t("Page not found")} description="There is no page at this address" />
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-cyan-50 to-white p-4 dark:from-[#1f1f1f] dark:to-[#191919]">
        <div className="w-full max-w-xl">
          <CenterMessage icon={Compass} size="page" card title={t("We couldn't find this page")}
            hint={t("The address may be mistyped, or the page may have moved.")}>
            <Link to="/" className={MESSAGE_BUTTON}><Home className="h-4 w-4" aria-hidden="true" /> {t("Go to the home page")}</Link>
            {window.history.length > 1 && (
              <button type="button" onClick={() => navigate(-1)}
                className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-[#3a3a3a] dark:text-gray-200 dark:hover:bg-[#2a2a2a]">{t("Go back")}</button>
            )}
          </CenterMessage>
        </div>
      </main>
    </>
  );
}
