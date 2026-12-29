import { useEffect, useState } from "react";
import axios from "axios";
import { PayrollRegion, usePayrollRegion } from "../../company/payrollRegion";
import { GULF_PAY_API } from "./gulfPay";

/**
 * The payroll someone is on (no id: the signed-in employee), which isn't always that of the company's country: staff in
 * India of a company in Qatar pay Indian tax. Null while it is asked; the company's own when it can't be told.
 */
export const useEmployeePayroll = (employeeId?: string): PayrollRegion | null => {
  const company = usePayrollRegion();
  const who = !employeeId || employeeId === "me" ? "me" : employeeId;
  const [answer, setAnswer] = useState<{ who: string; payroll: unknown } | null>(null);

  useEffect(() => {
    let current = true;
    axios.get<{ payroll?: string | null }>(`${GULF_PAY_API}/payroll`, { params: who === "me" ? {} : { employeeId: who }, quiet: true } as object)
      .then((res) => { if (current) setAnswer({ who, payroll: res.data?.payroll }); })
      // The page itself then says what is wrong (no employee record, not allowed)
      .catch(() => { if (current) setAnswer({ who, payroll: null }); });
    return () => { current = false; };
  }, [who]);

  if (answer?.who !== who) return null;
  return answer.payroll === "IN" || answer.payroll === "GCC" ? answer.payroll : company;
};
