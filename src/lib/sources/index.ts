import type { RawJob } from "../types";
import type { SchedulerConfig } from "../schedulers";
import { fetchRemotive } from "./remotive";
import { fetchRemoteOk } from "./remoteok";
import { fetchArbeitnow } from "./arbeitnow";

/** Fetch from every source in parallel. One failing source doesn't stop the others. */
export async function fetchAllSources(s: SchedulerConfig): Promise<{ jobs: RawJob[]; errors: string[] }> {
  const tasks: Array<[string, Promise<RawJob[]>]> = [
    ...s.queries.map((q): [string, Promise<RawJob[]>] => [`Remotive (${q})`, fetchRemotive(q)]),
    ["RemoteOK", fetchRemoteOk()],
    ["Arbeitnow", fetchArbeitnow()],
  ];
  const settled = await Promise.allSettled(tasks.map(([, p]) => p));
  const jobs: RawJob[] = [];
  const errors: string[] = [];
  settled.forEach((r, i) => {
    if (r.status === "fulfilled") jobs.push(...r.value);
    else errors.push(`${tasks[i][0]}: ${r.reason instanceof Error ? r.reason.message : String(r.reason)}`);
  });
  // De-duplicate by id.
  const seen = new Set<string>();
  return { jobs: jobs.filter((j) => (seen.has(j.id) ? false : (seen.add(j.id), true))), errors };
}

export function filterForScheduler(jobs: RawJob[], s: SchedulerConfig, now = new Date()): RawJob[] {
  const cutoff = now.getTime() - s.maxAgeDays * 24 * 60 * 60 * 1000;
  return jobs.filter((j) => {
    if (j.postedAt && new Date(j.postedAt).getTime() < cutoff) return false;
    const hay = `${j.title}\n${j.tags.join(" ")}\n${j.description}`;
    return s.mustMatch.some((re) => re.test(hay));
  });
}
