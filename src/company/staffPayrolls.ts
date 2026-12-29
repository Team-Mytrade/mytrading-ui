import { useContext, useEffect, useState } from "react";
import axios from "axios";
import { AuthContext } from "../context/AuthContext";
import { canAccessPath, getSelectedTenant, hasPermission } from "../access/access";
import { PayrollRegion, usePayrollRegion } from "./payrollRegion";

const NONE: PayrollRegion[] = [];
const asked = new Map<string, Promise<PayrollRegion[]>>();

/**
 * In a Gulf company, the payrolls whose pages the menu offers besides the company's own: the person's (staff in India pay
 * Indian tax), or for HR those of all the staff. Not asked in other companies. Asked once a company and person.
 */
export const useStaffPayrolls = (): PayrollRegion[] => {
  const { access, user } = useContext(AuthContext);
  const region = usePayrollRegion();
  const tenant = access.superAdmin ? getSelectedTenant() : access.tenantId;
  const person = `${tenant}|${user?.username ?? ""}|${access.employeeId ?? ""}|${hasPermission(access, "HRM:APPROVE")}`;
  const may = region === "GCC" && !!tenant && !!user && canAccessPath(access, "/it-declaration");
  const [payrolls, setPayrolls] = useState<PayrollRegion[]>(NONE);
  useEffect(() => {
    let gone = false;
    if (!may) {
      setPayrolls(NONE);
      return;
    }
    let answer = asked.get(person);
    if (!answer) {
      answer = axios.get<PayrollRegion[]>("/v1/api/payroll/pay-tracker/payrolls", { quiet: true } as object)
        .then((res) => (Array.isArray(res.data) ? res.data : NONE));
      asked.set(person, answer);
      answer.catch(() => asked.delete(person));
    }
    answer.then((list) => !gone && setPayrolls(list)).catch(() => !gone && setPayrolls(NONE));
    return () => { gone = true; };
  }, [person, may]);
  return payrolls;
};
