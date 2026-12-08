import type { RawJob } from "../types";
import { excerpt, htmlToText } from "../text";
import { getJson } from "./http";

interface RemoteOkJob {
  id?: string | number;
  date?: string;
  company?: string;
  position?: string;
  tags?: string[];
  description?: string;
  location?: string;
  salary_min?: number;
  salary_max?: number;
  url?: string;
  apply_url?: string;
}

/** RemoteOK public API: returns the latest postings; the first element is a legal notice. */
export async function fetchRemoteOk(): Promise<RawJob[]> {
  const data = await getJson<RemoteOkJob[]>("https://remoteok.com/api");
  return data
    .filter((j) => j.id && j.position)
    .map((j) => ({
      id: `remoteok:${j.id}`,
      title: j.position!,
      company: j.company || "Unknown",
      location: j.location || "Remote",
      url: j.url || j.apply_url || `https://remoteok.com/remote-jobs/${j.id}`,
      source: "RemoteOK",
      postedAt: j.date ? new Date(j.date).toISOString() : null,
      salary: j.salary_min && j.salary_max ? `$${Math.round(j.salary_min / 1000)}k–$${Math.round(j.salary_max / 1000)}k` : "",
      tags: j.tags ?? [],
      description: excerpt(htmlToText(j.description ?? "")),
    }));
}
