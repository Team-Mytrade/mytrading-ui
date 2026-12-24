import axios from "axios";

/*
 * A company's own database (OPS-4, docs/COMPANY-DATABASES-PLAN.md in the backend): made by user-service, every
 * service's tables made in it one service at a time. Super Admin only.
 */

/**
 * MOVE_FAILED: a move stopped; the company works in the shared database as before (step 6).
 * MOVING_OWN: its own database is being moved to another server (data residency); server is still the old one.
 */
export type CompanyDatabaseStatus = "PREPARING" | "READY" | "MOVING" | "MOVING_OWN" | "FAILED" | "MOVE_FAILED" | "DROPPED";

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
  /** The MySQL server it is on, by its name in the config; null: the main one. */
  server: string | null;
  serverCountry?: string | null;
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
  /** While MOVING_OWN: where it is going; null: the main server. */
  moveServer?: string | null;
  moveServerCountry?: string | null;
  oldCopies?: OldCompanyCopy[];
  /** The server its stored files are on; null: the main one. */
  filesServer?: string | null;
  filesServerCountry?: string | null;
  /** Its server got a files folder after it moved there: moving to the same server brings only the files. */
  filesElsewhere?: boolean;
}

/** What a move left behind: the rows in the shared database, or the database on the old server. */
export interface OldCompanyCopy {
  shared: boolean;
  server: string | null;
  serverCountry: string | null;
  since: string;
  deleteAfter: string;
  /** Its stored files there, not the database. */
  files?: boolean;
}

export const isMoving = (db?: CompanyDatabase) => db?.status === "MOVING" || db?.status === "MOVING_OWN";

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

/** A MySQL server company databases can be on (data residency), measured when asked. */
export interface DatabaseServer {
  /** null: the main server. */
  name: string | null;
  country: string | null;
  companies: number;
  reachable: boolean;
  /** One small query; null when it did not answer. */
  milliseconds: number | null;
  /** Far away: every page of its companies would be slow. */
  slow: boolean;
  /** Whether stored files can be kept there; NONE: they stay on the main server. */
  files?: "NONE" | "OK" | "UNREACHABLE";
  /** While UNREACHABLE: the services that can't use its folder for stored files. */
  filesTrouble?: string[];
}

/** Whether a company can be put on the server now: it answers, and so does its folder for stored files if it has one. */
export const canTakeCompany = (s: DatabaseServer) => s.reachable && s.files !== "UNREACHABLE";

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
  /** The main server first, then the others from the config. */
  servers: () => axios.get<DatabaseServer[]>(`${PLATFORM}/company-databases/servers`, quiet).then((r) => r.data),
  /** Company databases that need a look (Platform → Monitoring). */
  health: () => axios.get<CompanyDatabaseProblem[]>(`${PLATFORM}/company-databases/health`, quiet).then((r) => r.data),
  /**
   * Moves a company from the shared database into one of its own, or its own one to another server (answers at once,
   * moving). server: null for the main one.
   */
  move: (tenantId: string, server: string | null = null) =>
    axios.post<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database/move`, null,
      { params: server ? { server } : undefined }).then((r) => r.data),
  /** Deletes now what the last move left behind; can't be undone. */
  deleteOldCopies: (tenantId: string) =>
    axios.delete<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database/old-copies`).then((r) => r.data),
  /** Runs again only the services that failed. */
  retry: (tenantId: string) =>
    axios.post<CompanyDatabase>(`${PLATFORM}/tenants/${encodeURIComponent(tenantId)}/database/retry`).then((r) => r.data),
};

/** How many services have made their tables (no error). */
export const servicesDone = (db: CompanyDatabase) => db.services.filter((s) => s.version && !s.error).length;
