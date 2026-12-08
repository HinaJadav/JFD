import type { RawJob } from "../types";
import { excerpt, htmlToText } from "../text";
import { getJson } from "./http";

interface RemotiveJob {
  id: number;
  url: string;
  title: string;
  company_name: string;
  tags?: string[];
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
}

/** Remotive public API (remote jobs, supports search). */
export async function fetchRemotive(query: string): Promise<RawJob[]> {
  const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}&limit=100`;
  const data = await getJson<{ jobs?: RemotiveJob[] }>(url);
  return (data.jobs ?? []).map((j) => ({
    id: `remotive:${j.id}`,
    title: j.title,
    company: j.company_name,
    location: j.candidate_required_location || "Remote",
    url: j.url,
    source: "Remotive",
    postedAt: j.publication_date ? new Date(j.publication_date).toISOString() : null,
    salary: j.salary || "",
    tags: j.tags ?? [],
    description: excerpt(htmlToText(j.description ?? "")),
  }));
}
