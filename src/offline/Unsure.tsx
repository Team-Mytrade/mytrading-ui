import { useState } from "react";
import { Notice, PHONE_PLAIN, PHONE_PRIMARY } from "../components/phone/PhoneUi";
import { t } from "../i18n/i18n";

/** Something was sent and no answer came: it can be sent again as it was, or let go of after a look (sendOnce.ts). */
export default function Unsure({ what, check, problem, busy, onRetry, onForget }: {
  what: string; check: string; problem: string | null; busy: boolean; onRetry: () => void; onForget: () => void;
}) {
  const [letting, setLetting] = useState(false);
  return (
    <div className="space-y-3">
      <Notice tone="amber">
        <p className="font-semibold">{what}</p>
        <p className="mt-1">{t("It was sent, but no answer came back, so it may or may not have been saved. Sending it again is safe: it's never saved twice.")}</p>
        {problem && <p className="mt-1">{problem}</p>}
      </Notice>
      <button type="button" className={PHONE_PRIMARY} disabled={busy} onClick={onRetry}>{busy ? t("Sending…") : t("Send again")}</button>
      {letting ? (
        <Notice tone="red">
          <p>{check}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className={PHONE_PLAIN} onClick={() => setLetting(false)}>{t("Keep it")}</button>
            <button type="button" className={PHONE_PLAIN} onClick={onForget}>{t("Discard it")}</button>
          </div>
        </Notice>
      ) : (
        <button type="button" className={PHONE_PLAIN} disabled={busy} onClick={() => setLetting(true)}>{t("Discard it")}</button>
      )}
    </div>
  );
}
