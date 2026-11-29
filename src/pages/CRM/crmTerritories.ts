import { useEffect, useState } from "react";
import axios from "axios";

// Sales territories (backlog 8.4.10 / T1): areas, reps and customers. Each lead and deal carries the id of the one it
// falls in (worked out by the service).

export const TERRITORIES_API = "/v1/api/crm/territories";

export interface TerritoryArea {
  country: string;
  city?: string | null;
}

export interface Territory {
  id: number;
  name: string;
  areas: TerritoryArea[];
  members: { id: string; name: string }[];
  customers: { id: number; name: string }[];
  // For CRM admins only: a sales person may not see all of them
  leads?: number | null;
  openDeals?: number | null;
}

export interface TerritoryPage {
  territories: Territory[];
  canChange: boolean;
  // Reps also see their territories' records when people see only their own
  visibility: boolean;
  ownRecordsOnly: boolean;
  uncovered: { country: string; city?: string | null; leads: number }[];
}

let cache: Promise<TerritoryPage | null> | null = null;

/** After a change on the Territories page, every list reads them again. */
export const rememberTerritories = (page: TerritoryPage | null) => {
  cache = page ? Promise.resolve(page) : null;
};

/** The company's territories, for showing and filtering; none while they load, or when they can't be read. */
export const useTerritories = () => {
  const [territories, setTerritories] = useState<Territory[]>([]);
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = axios
        .get<TerritoryPage>(TERRITORIES_API)
        .then((res) => res.data ?? null)
        .catch(() => {
          cache = null; // try again next time
          return null;
        });
    }
    cache.then((page) => live && setTerritories(Array.isArray(page?.territories) ? page.territories : []));
    return () => {
      live = false;
    };
  }, []);
  return territories;
};

export const territoryName = (territories: Territory[], id?: number | null) => territories.find((x) => x.id === id)?.name ?? "";
