import { Client, isFullPage } from "@notionhq/client";
import type { PageObjectResponse } from "@notionhq/client";
import type { AppliedVia, Job, JobStatus, SchedulerId } from "../types";
import type { JobPatch, Store } from "./index";

/**
 * Notion database store. Property names must match scripts/setup-notion.mjs,
 * which creates the database for you.
 */
export const P = {
  title: "Role",
  company: "Company",
  scheduler: "Scheduler",
  status: "Status",
  source: "Source",
  location: "Location",
  url: "Job link",
  match: "Match",
  reason: "Why it matches",
  posted: "Posted",
  found: "Found",
  applied: "Applied on",
  appliedVia: "Applied via",
  salary: "Salary",
  jobId: "Job ID",
  tags: "Tags",
  // Optional columns: used when the database has them (databases made by an older setup script may not).
  description: "Description",
  note: "Notes",
} as const;

type Props = PageObjectResponse["properties"];

const text = (props: Props, name: string): string => {
  const p = props[name];
  if (!p) return "";
  if (p.type === "title") return p.title.map((t) => t.plain_text).join("");
  if (p.type === "rich_text") return p.rich_text.map((t) => t.plain_text).join("");
  if (p.type === "url") return p.url ?? "";
  if (p.type === "select") return p.select?.name ?? "";
  return "";
};
const date = (props: Props, name: string): string | null => {
  const p = props[name];
  return p?.type === "date" ? (p.date?.start ?? null) : null;
};
const num = (props: Props, name: string): number | null => {
  const p = props[name];
  return p?.type === "number" ? p.number : null;
};
const multi = (props: Props, name: string): string[] => {
  const p = props[name];
  return p?.type === "multi_select" ? p.multi_select.map((o) => o.name) : [];
};
const rich = (s: string) => [{ type: "text" as const, text: { content: s.slice(0, 1900) } }];

export class NotionStore implements Store {
  kind = "notion" as const;
  private notion: Client;
  private dataSourceId: Promise<string>;
  private pageIds = new Map<string, string>(); // job id -> Notion page id
  private columns: Promise<Set<string>>;

  constructor(token: string, databaseId: string) {
    this.notion = new Client({ auth: token });
    this.dataSourceId = this.notion.databases.retrieve({ database_id: databaseId }).then((db) => {
      const ds = "data_sources" in db ? db.data_sources[0] : undefined;
      if (!ds) throw new Error("The Notion database has no data source");
      return ds.id;
    });
    this.columns = this.dataSourceId.then(async (data_source_id) => {
      const ds = await this.notion.dataSources.retrieve({ data_source_id });
      return new Set("properties" in ds ? Object.keys(ds.properties) : []);
    });
  }

  private toJob(page: PageObjectResponse): Job {
    const p = page.properties;
    const found = date(p, P.found);
    return {
      id: text(p, P.jobId),
      schedulerId: text(p, P.scheduler) as SchedulerId,
      title: text(p, P.title),
      company: text(p, P.company),
      location: text(p, P.location),
      url: text(p, P.url),
      source: text(p, P.source),
      postedAt: date(p, P.posted),
      salary: text(p, P.salary),
      tags: multi(p, P.tags),
      description: text(p, P.description),
      matchScore: num(p, P.match),
      matchReason: text(p, P.reason),
      foundAt: found ?? page.created_time,
      foundOn: (found ?? page.created_time).slice(0, 10),
      status: (text(p, P.status) || "new") as JobStatus,
      appliedVia: (text(p, P.appliedVia) || null) as AppliedVia,
      appliedAt: date(p, P.applied),
      note: text(p, P.note),
    };
  }

  async listJobs(): Promise<Job[]> {
    const data_source_id = await this.dataSourceId;
    const jobs: Job[] = [];
    let cursor: string | undefined;
    do {
      const res = await this.notion.dataSources.query({ data_source_id, start_cursor: cursor, page_size: 100 });
      for (const page of res.results) {
        if (page.object !== "page" || !isFullPage(page)) continue;
        const job = this.toJob(page);
        if (!job.id) continue;
        this.pageIds.set(job.id, page.id);
        jobs.push(job);
      }
      cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined;
    } while (cursor);
    return jobs;
  }

  async addNewJobs(jobs: Job[]): Promise<number> {
    const data_source_id = await this.dataSourceId;
    const columns = await this.columns;
    const existing = new Set((await this.listJobs()).map((j) => j.id));
    let added = 0;
    for (const j of jobs) {
      if (existing.has(j.id)) continue;
      const page = await this.notion.pages.create({
        parent: { type: "data_source_id", data_source_id },
        properties: {
          [P.title]: { title: rich(j.title) },
          [P.company]: { rich_text: rich(j.company) },
          [P.scheduler]: { select: { name: j.schedulerId } },
          [P.status]: { select: { name: j.status } },
          [P.source]: { select: { name: j.source } },
          [P.location]: { rich_text: rich(j.location) },
          [P.url]: { url: j.url },
          [P.match]: { number: j.matchScore },
          [P.reason]: { rich_text: rich(j.matchReason) },
          [P.posted]: { date: j.postedAt ? { start: j.postedAt } : null },
          [P.found]: { date: { start: j.foundOn } },
          [P.salary]: { rich_text: rich(j.salary) },
          [P.jobId]: { rich_text: rich(j.id) },
          [P.tags]: { multi_select: j.tags.slice(0, 10).map((t) => ({ name: t.replace(/,/g, " ").slice(0, 100) })) },
          ...(columns.has(P.description) ? { [P.description]: { rich_text: rich(j.description) } } : {}),
        },
      });
      this.pageIds.set(j.id, page.id);
      added++;
    }
    return added;
  }

  async updateJob(id: string, patch: JobPatch): Promise<Job> {
    if (!this.pageIds.has(id)) await this.listJobs();
    const page_id = this.pageIds.get(id);
    if (!page_id) throw new Error(`Job not found: ${id}`);
    const properties: Parameters<Client["pages"]["update"]>[0]["properties"] = {};
    if (patch.status) properties[P.status] = { select: { name: patch.status } };
    if (patch.appliedVia !== undefined)
      properties[P.appliedVia] = { select: patch.appliedVia ? { name: patch.appliedVia } : null };
    if (patch.appliedAt !== undefined)
      properties[P.applied] = { date: patch.appliedAt ? { start: patch.appliedAt } : null };
    if (patch.matchScore !== undefined) properties[P.match] = { number: patch.matchScore };
    if (patch.matchReason !== undefined) properties[P.reason] = { rich_text: rich(patch.matchReason) };
    if (patch.note !== undefined && (await this.columns).has(P.note)) properties[P.note] = { rich_text: rich(patch.note) };
    const page = await this.notion.pages.update({ page_id, properties });
    if (!isFullPage(page)) throw new Error("Notion returned a partial page");
    return this.toJob(page);
  }
}
