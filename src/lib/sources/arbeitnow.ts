import type { RawJob } from "../types";
import { excerpt, htmlToText } from "../text";
import { getJson } from "./http";

interface ArbeitnowJob {
  slug: string;
  company_name: string;
  title: string;
  description?: string;
  remote?: boolean;
  url: string;
  tags?: string[];
  location?: string;
  created_at?: number; // unix seconds
}

/** Arbeitnow job board API: latest postings, no search, first pages only. */
export async function fetchArbeitnow(pages = 3): Promise<RawJob[]> {
  const out: RawJob[] = [];
  for (let page = 1; page <= pages; page++) {
    const data = await getJson<{ data?: ArbeitnowJob[] }>(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
    const jobs = data.data ?? [];
    for (const j of jobs) {
      out.push({
        id: `arbeitnow:${j.slug}`,
        title: j.title,
        company: j.company_name,
        location: [j.location, j.remote ? "Remote" : ""].filter(Boolean).join(" · ") || "—",
        url: j.url,
        source: "Arbeitnow",
        postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : null,
        salary: "",
        tags: j.tags ?? [],
        description: excerpt(htmlToText(j.description ?? "")),
      });
    }
    if (jobs.length === 0) break;
  }
  return out;
}
