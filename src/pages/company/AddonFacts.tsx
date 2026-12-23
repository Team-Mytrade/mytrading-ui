import { AddonVersion, ACTION_WORDS, EVENT_WORDS, MODULE_WORDS, ax, byModule } from "../../platform/addonsApi";

/** What an add-on is and may do, in words: read by the platform before it approves and by a company before it agrees. */
export default function AddonFacts({ version }: { version: AddonVersion }) {
  const head = "mb-1 text-xs font-semibold text-slate-600 dark:text-gray-300";
  return (
    <div className="space-y-3 text-sm text-slate-700 dark:text-gray-200">
      {version.description && <p className="whitespace-pre-line">{version.description}</p>}
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h4 className={head}>{ax("What it may do")}</h4>
          <ul className="space-y-1">
            {byModule(version.permissions).map(([module, actions]) => (
              <li key={module}>
                {ax(MODULE_WORDS[module])}:{" "}
                {actions.map((a) => (
                  <span key={a} className={`me-1 inline-block rounded px-1.5 text-xs font-semibold ${a === "VIEW" ? "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-200"
                    : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"}`}>{ax(ACTION_WORDS[a])}</span>
                ))}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className={head}>{ax(version.events.length ? "It is told when" : "It is told about nothing")}</h4>
          <ul className="list-disc space-y-0.5 ps-4">
            {version.events.map((e) => <li key={e}>{EVENT_WORDS[e] ? ax(EVENT_WORDS[e]) : <bdi dir="ltr">{e}</bdi>}</li>)}
          </ul>
          {version.webhookUrl && <p className="mt-1 break-all text-xs text-slate-500 dark:text-gray-400">{ax("Sent to {address}", { address: version.webhookUrl })}</p>}
        </div>
      </div>
      {version.setup && <div><h4 className={head}>{ax("After installing")}</h4><p className="whitespace-pre-line">{version.setup}</p></div>}
      <p className="text-xs text-slate-500 dark:text-gray-400">
        {version.websiteUrl && <><a className="text-cyan-700 hover:underline dark:text-cyan-300" href={version.websiteUrl} target="_blank" rel="noopener noreferrer">{ax("Website")}</a> · </>}
        {ax("Help")}: <a className="text-cyan-700 hover:underline dark:text-cyan-300" href={`mailto:${version.supportEmail}`}><bdi dir="ltr">{version.supportEmail}</bdi></a>
        {" · "}{ax("Version {number}", { number: version.number })}
      </p>
    </div>
  );
}
