import { useContext, useMemo } from "react";
import { AuthContext } from "../context/AuthContext";
import { hasPermission } from "./access";

/**
 * Who may change the attendance set-up (shifts, holiday calendars, attendance and leave policies, leave types, shift
 * and policy assignments): Attendance administrators (ATTENDANCE:ADMIN) and the Super Admin. Everyone else, e.g. the
 * Attendance User role with create / update for their own attendance, sees the set-up read-only. The attendance
 * service refuses the same (SecurityConfig.ATTENDANCE_SETUP).
 */
export const useAttendanceSetupRights = () => {
  const { access } = useContext(AuthContext);
  return useMemo(() => {
    const admin = hasPermission(access, "ATTENDANCE:ADMIN");
    return { canCreate: admin, canUpdate: admin, canDelete: admin };
  }, [access]);
};
