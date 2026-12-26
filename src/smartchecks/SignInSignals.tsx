import { ReactNode, useContext, useState } from "react";
import { hasPermission } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { formatDateTime } from "../company/format";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Audit log: refused sign-ins, one address trying several people, and new networks. Closed until opened; nothing while the check is off. */

interface View {
  on: boolean; days: number; moving: number;
  refused: { userId: string; name: string; times: number; from: string; to: string; addresses: string[]; signedInAt: string | null; signedInFrom: string | null; unusual: boolean }[];
  several: { address: string; times: number; from: string; to: string; people: string[] }[];
  networks: { userId: string; name: string; address: string; first: string; times: number }[];
}

const NOTE = "text-xs text-slate-500 dark:text-gray-400";
// The log keeps UTC; shown in the company's time zone
const when = (utc: string) => formatDateTime(`${utc}Z`);
const ip = (address: string) => `\u2066${address}\u2069`;

function Group({ title, items }: { title: string; items: ReactNode[] }) {
  if (!items.length) return null;
  return (
    <div className="mt-3">
      <h3 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{title}</h3>
      <ul className="mt-1 max-h-64 divide-y divide-slate-100 overflow-y-auto dark:divide-gray-800">
        {items.map((item, i) => <li key={i} className="break-words py-1.5 text-xs text-slate-600 dark:text-gray-300">{item}</li>)}
      </ul>
    </div>
  );
}

export default function SignInSignals({ onPerson }: { onPerson: (userId: string) => void }) {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>(hasPermission(access, "USERS:ADMIN") ? "/v1/api/user/audit/sign-in-signals" : null);
  const [open, setOpen] = useState(false);
  if (!view?.on) return null;
  const found = view.refused.length + view.several.length + view.networks.length;
  const urgent = view.refused.filter((r) => r.unusual).length;
  const person = (userId: string, name: string) => (
    <button type="button" className="text-sm text-cyan-700 hover:underline dark:text-cyan-400" title={st("Show their sign-ins")} onClick={() => onPerson(userId)}><bdi>{name}</bdi></button>
  );
  return (
    <section className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-[#1c1c1c]" data-smart-check="sign-in-signals" aria-label={st("Unusual sign-ins")}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-white">{st("Unusual sign-ins")}</h2>
        <p className={urgent > 0 ? "text-xs font-medium text-amber-800 dark:text-amber-300" : NOTE}>
          {found === 0 ? st("Nothing unusual in the last {n} days", { n: view.days }) : [
            urgent > 0 && st("Got in from a new network after refusals: {n}", { n: urgent }),
            view.refused.length > 0 && st("Many refused: {n}", { n: view.refused.length }),
            view.several.length > 0 && st("One address, several people: {n}", { n: view.several.length }),
            view.networks.length > 0 && st("New networks: {n}", { n: view.networks.length }),
          ].filter(Boolean).join(" · ")}
        </p>
        <button type="button" className="ms-auto text-xs font-medium text-cyan-700 underline dark:text-cyan-400" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? st("Hide") : st("Show")}
        </button>
      </div>
      {open && (
        <div className="mt-2">
          <Group title={st("5 or more refused sign-ins within an hour")} items={view.refused.map((r) => (
            <>{person(r.userId, r.name)}
              <p>{st("{n} refused, {from} to {to}, from {addresses}", { n: r.times, from: when(r.from), to: when(r.to), addresses: r.addresses.map(ip).join(", ") || "—" })}</p>
              <p className={r.unusual ? "font-medium text-amber-800 dark:text-amber-300" : ""}>
                {r.signedInAt === null ? st("Nobody got in within an hour.")
                  : r.unusual ? st("Then signed in at {time} from {address}, a network this person had not used before. Ask them if it was them.", { time: when(r.signedInAt), address: ip(r.signedInFrom ?? "") })
                    : st("Then signed in at {time} from a usual network.", { time: when(r.signedInAt) })}
              </p></>))} />
          <Group title={st("One address refused for 3 or more people within an hour")} items={view.several.map((s) => (
            <><b className="text-sm font-medium">{ip(s.address)}</b>
              <p>{st("{n} refused, {from} to {to}", { n: s.times, from: when(s.from), to: when(s.to) })}: <bdi>{s.people.join(", ")}</bdi></p></>))} />
          <Group title={st("Signed in from a network new to them and to the company")} items={view.networks.map((n) => (
            <>{person(n.userId, n.name)}<p>{st("{address}, first on {time}, times: {n}", { address: ip(n.address), time: when(n.first), n: n.times })}</p></>))} />
          <p className={`mt-3 ${NOTE}`}>
            {st("From the last {n} days of the audit log. Travel, a new phone line or a forgotten password look the same, so ask first. If it was not them: change the password and turn on two-step sign-in. The country of an address isn't known here.", { n: view.days })}
            {view.moving > 0 ? ` ${st("People who use many networks are left out of new networks: {n}.", { n: view.moving })}` : ""}
          </p>
        </div>
      )}
    </section>
  );
}
