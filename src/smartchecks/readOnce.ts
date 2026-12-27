import axios from "axios";

export type Read = (url: string) => Promise<unknown>;

/** Reads each address once, however many ask: the home page's queues and its ranked list need the same lists. */
export const readOnce = (): Read => {
  const asked = new Map<string, Promise<unknown>>();
  return (url) => {
    let answer = asked.get(url);
    if (!answer) {
      answer = axios.get(url).then((r) => r.data as unknown);
      asked.set(url, answer);
    }
    return answer;
  };
};
