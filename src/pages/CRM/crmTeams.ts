import { useEffect, useState } from "react";
import axios from "axios";

// Sales teams (backlog 8.4.11 / X3): managers see what their team owns, reports add it up, rules give leads to a team.

export const TEAMS_API = "/v1/api/crm/teams";

export interface TeamPerson {
  username: string;
  name: string;
}

export interface Team {
  id: number;
  name: string;
  // The team it is under; none = at the top
  parentId: number | null;
  level: number;
  managers: TeamPerson[];
  members: TeamPerson[];
}

export interface TeamPage {
  // Each followed by those under it
  teams: Team[];
  canChange: boolean;
  ownRecordsOnly: boolean;
  // The usernames of everyone in the teams this person manages; none = manages no team
  mine: string[];
}

const NONE: TeamPage = { teams: [], canChange: false, ownRecordsOnly: false, mine: [] };

/** A report's owner filter for a team: the service reads the id after it. */
export const TEAM_FILTER = "__team__:";

let cache: Promise<TeamPage | null> | null = null;

/** After a change on the Teams page, every list and report reads them again. */
export const rememberTeams = (page: TeamPage | null) => {
  cache = page ? Promise.resolve(page) : null;
};

/** The company's teams; none while they load, or when they can't be read. */
export const useTeams = (): TeamPage => {
  const [page, setPage] = useState<TeamPage>(NONE);
  useEffect(() => {
    let live = true;
    if (!cache) {
      cache = axios
        .get<TeamPage>(TEAMS_API)
        .then((res) => (Array.isArray(res.data?.teams) ? res.data : null))
        .catch(() => {
          cache = null; // try again next time
          return null;
        });
    }
    cache.then((value) => live && setPage(value ?? NONE));
    return () => {
      live = false;
    };
  }, []);
  return page;
};

/** The team and all those under it. */
export const withTeamsBelow = (teams: Team[], id: number): Set<number> => {
  const ids = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const team of teams) {
      if (team.parentId !== null && ids.has(team.parentId) && !ids.has(team.id)) {
        ids.add(team.id);
        grew = true;
      }
    }
  }
  return ids;
};
