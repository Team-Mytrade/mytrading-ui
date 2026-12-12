import axios from "axios";

/*
 * A company's own database (OPS-4, docs/COMPANY-DATABASES-PLAN.md in the backend): made by user-service, every
 * service's tables made in it one service at a time. Super Admin only.
 */

/** MOVE_FAILED: a move stopped; the company works in the shared database as before (step 6). */
export type CompanyDatabaseStatus = "PREPARING" | "READY" | "MOVING" | "FAILED" | "MOVE_FAILED" | "DROPPED";

export interface CompanyDatabaseService {
  service: string;
  version: string | null;
  migratedAt: string | null;
  error: string | null;
}

export interface CompanyDatabase {
  tenantId: string;
  tenantName: string | null;
  databaseName: string;
  server: string | null;
  status: CompanyDatabaseStatus;
  error: string | null;
  requestedBy: string | null;
  createdAt: string;
  updatedAt: string;
  readyAt: string | null;
  services: CompanyDatabaseService[];
  /** While MOVING: what the move is doing now. */
  moveStep: string | null;
  /** When the company's data was moved here from the shared database (null: made empty for a new company). */
  movedAt: string | null;
  /** When its old rows in the shared database were deleted (30 days after the move). */
  sharedClearedAt: string | null;
}

export interface CompanyDatabaseProblem {
  tenantId: string;
  tenantName: string | null;
  databaseName: string;
  status: CompanyDatabaseStatus;
  /** failed | stuck | not updated | behind */
  reason: string;
  services: string[];
  since: string | null;
}

const PLATFORM ="/v1/api/user/platform";
const quiet = { quiet: true } as object;

export const companyDatabasesApi = {
  /** Every company that has (or had) a database of its own; the others are in the shared database. */
  all: () => axios.get<CompanyDatabase[]>(`${PLATFORM}/company-databases`, quiet).then((r) => r.data),
  /** null: the company is in the shared database. */
  get: (tenantId: string) =>
    axios.get<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database`, quiet)
      .then((r) => r.data)
      .catch((e) => {
        if (e?.response?.status === 404) return null;
        throw e;
      }),
  /** Company databases that need a look (Platform → Monitoring). */
  health: () => axios.get<CompanyDatabaseProblem[]>(`${PLATFORM}/company-databases/health`, quiet).then((r) => r.data),
  /** Moves a company that works in the shared database into a database of its own (answers MOVING at once). */
  move: (tenantId: string) =>
    axios.post<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database/move`).then((r) => r.data),
  /** Runs again only the services that failed. */
  retry: (tenantId: string) =>
    axios.post<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database/retry`).then((r) => r.data),
};

/** How many services have made their tables (no error). */
export const servicesDone = (db: CompanyDatabase) => db.services.filter((s) => s.version && !s.error).length;
