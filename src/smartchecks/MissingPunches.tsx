import { useContext, useState } from "react";
import axios from "axios";
import { hasPermission } from "../access/access";
import { AuthContext } from "../context/AuthContext";
import { ToasterService } from "../Services/ToasterService";
import { formatDate, formatTime } from "../company/format";
import { apiError } from "../pages/Delivery/deliveryShared";
import { FoldBox, Group, NOTE, Name } from "./FoldBox";
import { useCheck } from "./SmartCheckPanels";
import { st } from "./smartCheckWords";

/** Regularization approvals: when a forgotten check-out probably was. An administrator can raise the correction; it still waits for approval. */

interface Item {
  employeeId: number; employeeName: string; day: string; lastIn: string | null; closedAt: string; mode: string | null; suggested: string | null; from: string | null; to: string | null;
  times: number; reason: "FEW" | "VARIES" | "BEFORE_IN" | null;
}
interface View { on: boolean; days: number; same: number; items: Item[] }

const WHY: Record<string, string> = {
  FEW: "No usual time yet: too few days on this shift. Ask them.",
  VARIES: "They leave at very different times. Ask them.",
  BEFORE_IN: "They came back after their usual time. Ask them.",
};
const URL = "/v1/api/attendance/dashboard/missing-punches";
const key = (i: Item) => `${i.employeeId}:${i.day}`;

export default function MissingPunches({ onRaised }: { onRaised: () => void }) {
  const { access } = useContext(AuthContext);
  const view = useCheck<View>(hasPermission(access, "ATTENDANCE:APPROVE") ? URL : null);
  const [raised, setRaised] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  if (!view?.on) return null;
  const admin = hasPermission(access, "ATTENDANCE:ADMIN");
  const items = view.items.filter((i) => !raised.includes(key(i)));

  const raise = async (i: Item) => {
    setBusy(key(i));
    try {
      await axios.post("/v1/api/attendance/regularization", {
        employeedId: i.employeeId, attendanceDate: i.day, outTime: i.suggested, attendanceMode: i.mode ?? undefined,
        reason: `Forgot to check out. Usual time on the last ${i.times} days with a check-out.`,
      }, { quiet: true } as object);
      setRaised((r) => [...r, key(i)]);
      ToasterService.success(st("The correction was sent for approval"));
      onRaised();
    } catch (e) {
      ToasterService.error(apiError(e, st("The correction could not be sent")));
    } finally {
      setBusy("");
    }
  };

  return (
    <div className="mb-4">
      <FoldBox name="missing-punches" title={st("Forgotten check-outs")} warn={items.length > 0}
        summary={items.length === 0 ? st("None in the last {n} days", { n: view.days }) : st("To correct: {n}", { n: items.length })}>
        <Group items={items.map((i) => ({ key: key(i), node: (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <Name>{i.employeeName}</Name> · {formatDate(i.day)}
              <p>{st("In at {in}, closed by the system at {out}.", { in: i.lastIn ? formatTime(i.lastIn) : "—", out: formatTime(i.closedAt) })}{" "}
                {i.suggested && i.from && i.to
                  ? st("Probably left at {time}: usually between {from} and {to} ({n} days).", { time: formatTime(i.suggested), from: formatTime(i.from), to: formatTime(i.to), n: i.times })
                  : st(WHY[i.reason ?? "FEW"] ?? WHY.FEW)}</p>
            </div>
            {admin && i.suggested && (
              <button type="button" disabled={busy !== ""} onClick={() => raise(i)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 disabled:opacity-50 dark:border-gray-700 dark:text-gray-200">
                {busy === key(i) ? st("Sending…") : st("Raise this correction")}
              </button>
            )}
          </div>) }))} />
        <p className={`mt-2 ${NOTE}`}>
          {st("The time is a guess from their own days on the same shift. Check it with them first; the correction still waits for approval.")}
          {view.same > 0 ? ` ${st("Closed at about their usual time, so not listed: {n}.", { n: view.same })}` : ""}
        </p>
      </FoldBox>
    </div>
  );
}
