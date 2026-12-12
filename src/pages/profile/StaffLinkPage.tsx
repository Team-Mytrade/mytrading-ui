import { useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Link2Off } from "lucide-react";
import { AuthContext } from "../../context/AuthContext";
import SignIn from "../AuthPages/SignIn";
import PageLoading from "../../components/common/PageLoading";
import PageMeta from "../../components/common/PageMeta";
import { saveReturnPath } from "../../utils/sessionRecovery";
import { errorText } from "../../access/accessApi";
import { t } from "../../i18n/i18n";

/**
 * A short link from a staff WhatsApp message (LEAD-8): /l/{code}. Signed out → sign in, then back here. Signed in →
 * the record opens, when the link was sent to this person; it carries no figures and signs nobody in.
 */
export default function StaffLinkPage() {
  const { code = "" } = useParams();
  const navigate = useNavigate();
  const { isLoggedIn, loading: authLoading } = useContext(AuthContext);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(false);

  useEffect(() => {
    if (!authLoading && !isLoggedIn) saveReturnPath();
  }, [authLoading, isLoggedIn]);

  useEffect(() => {
    if (authLoading || !isLoggedIn || asked.current) return;
    asked.current = true;
    axios
      .get<{ path: string }>(`/v1/api/eventnotify/links/${encodeURIComponent(code)}`)
      .then((res) => {
        const path = res.data?.path ?? "";
        // Only a path inside the app
        if (path.startsWith("/") && !path.startsWith("//")) navigate(path, { replace: true });
        else setError(t("This link can't be opened."));
      })
      .catch((err) => setError(errorText(err, t("This link can't be opened."))));
  }, [authLoading, isLoggedIn, code, navigate]);

  if (authLoading) return <PageLoading />;
  if (!isLoggedIn) return <SignIn />;
  if (!error) return <PageLoading />;

  return (
    <>
      <PageMeta title={t("Link")} description="" />
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4 dark:bg-[#1a1a1a]">
        <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center dark:border-gray-800 dark:bg-[#272727]">
          <Link2Off className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm text-slate-700 dark:text-gray-300">{t(error)}</p>
          <Link to="/" className="mt-4 inline-block text-sm font-medium text-cyan-700 hover:underline dark:text-cyan-400">
            {t("Go to MyTrade")}
          </Link>
        </div>
      </div>
    </>
  );
}
