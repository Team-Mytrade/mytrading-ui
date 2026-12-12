import { useEffect, useState } from "react";
import { industryApi, type IndustryView } from "./editions";

// One read per page load, shared by every screen that follows the industry (help, unit suggestions)
let cached: IndustryView | null = null;
let pending: Promise<IndustryView | null> | null = null;
const listeners = new Set<(v: IndustryView | null) => void>();

const load = () => {
  if (!pending) {
    pending = industryApi.get().then((v) => (cached = v)).catch(() => null);
  }
  return pending;
};

/** After a change on the edition page. */
export const setIndustryView = (view: IndustryView) => {
  cached = view;
  pending = Promise.resolve(view);
  listeners.forEach((l) => l(view));
};

/** The company's industry (null = general, or not known yet). */
export const useIndustry = (): IndustryView | null => {
  const [view, setView] = useState<IndustryView | null>(cached);
  useEffect(() => {
    listeners.add(setView);
    if (!cached) load().then((v) => v && setView(v));
    return () => { listeners.delete(setView); };
  }, []);
  return view;
};
