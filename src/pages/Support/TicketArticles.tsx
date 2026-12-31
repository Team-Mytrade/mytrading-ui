import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { ToasterService } from "../../Services/ToasterService";
import { Article, helpTr as tr } from "./helpArticles";

const NOTE = "text-xs text-slate-500 dark:text-gray-400";
const LINK = "text-xs font-medium text-cyan-700 underline dark:text-cyan-400";

/** On an unfinished ticket: the published knowledge base articles like it. onAnswer: puts what solves it in the answer box (none: it can't be answered). */
export default function TicketArticles({ ticketId, version, onAnswer }: { ticketId: number; version: unknown; onAnswer?: (text: string) => void }) {
  const [articles, setArticles] = useState<Article[]>([]);
  useEffect(() => {
    let current = true;
    axios.get<Article[]>(`/v1/api/crm/tickets/${ticketId}/help-articles`).then((r) => { if (current) setArticles(r.data ?? []); }).catch(() => { if (current) setArticles([]); });
    return () => { current = false; };
  }, [ticketId, version]);
  if (!articles.length) return null;
  return (
    <section data-ticket-articles aria-label={tr("From the knowledge base")} className="rounded-lg border border-slate-200 p-3 dark:border-gray-700">
      <h4 className="text-xs font-semibold text-slate-700 dark:text-gray-200">{tr("From the knowledge base")}</h4>
      <p className={NOTE}>{tr("Found by the words they share. Check that it is the same problem.")}</p>
      <ul className="mt-1 divide-y divide-slate-100 dark:divide-gray-800">
        {articles.map((a) => (
          <li key={a.id} className="space-y-1 break-words py-2 text-xs text-slate-600 dark:text-gray-300">
            <p className="text-sm font-medium text-slate-800 dark:text-white"><bdi>{a.title}</bdi></p>
            <p className="line-clamp-6 whitespace-pre-wrap" dir="auto">{a.answer}</p>
            <p className="flex flex-wrap gap-x-4">
              {onAnswer && <button type="button" className={LINK} onClick={() => { onAnswer(a.answer); ToasterService.success(tr("It is in the answer box below. Read it before you send it.")); }}>{tr("Put it in the answer")}</button>}
              <Link className={LINK} to={`/knowledgeBase?open=${a.id}`}>{tr("Open the article")}</Link>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
