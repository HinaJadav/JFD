import type { Job, RunResult } from "./types";
import { getScheduler, SCHEDULERS } from "./schedulers";
import { fetchAllSources, filterForScheduler } from "./sources";
import { scoreJobs } from "./scoring";
import { getProfile } from "./profile";
import { getStore } from "./store";
import { dayKey } from "./time";

/** Most postings sent to Claude in one run. */
const MAX_TO_SCORE = 40;

export async function runScheduler(id: string): Promise<RunResult> {
  const s = getScheduler(id);
  if (!s) throw new Error(`Unknown scheduler: ${id}`);
  if (!s.enabled) throw new Error(`${s.label} is not set up yet`);

  const now = new Date();
  const store = getStore();
  const { jobs: raw, errors } = await fetchAllSources(s);
  const matched = filterForScheduler(raw, s, now);

  // Skip postings already saved by an earlier run, then score the newest ones.
  const known = new Set((await store.listJobs()).map((j) => j.id));
  const fresh = matched
    .filter((j) => !known.has(j.id))
    .sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? ""))
    .slice(0, MAX_TO_SCORE);

  const profile = await getProfile();
  const { scores, by, error } = await scoreJobs(fresh, profile);
  if (error) errors.push(error);

  const jobs: Job[] = fresh
    .map((j) => {
      const sc = scores.get(j.id);
      return {
        ...j,
        schedulerId: s.id,
        matchScore: sc?.score ?? null,
        matchReason: sc?.reason ?? "",
        foundAt: now.toISOString(),
        foundOn: dayKey(now),
        status: "new" as const,
        appliedVia: null,
        appliedAt: null,
        note: "",
      };
    })
    .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0))
    .slice(0, s.maxJobsPerRun);

  const added = await store.addNewJobs(jobs);
  return { schedulerId: s.id, ranAt: now.toISOString(), fetched: raw.length, matched: matched.length, added, scoredBy: by, errors };
}

export async function runAllSchedulers(): Promise<RunResult[]> {
  const results: RunResult[] = [];
  for (const s of SCHEDULERS.filter((x) => x.enabled)) {
    try {
      results.push(await runScheduler(s.id));
    } catch (err) {
      results.push({
        schedulerId: s.id, ranAt: new Date().toISOString(), fetched: 0, matched: 0, added: 0, scoredBy: "keywords",
        errors: [err instanceof Error ? err.message : String(err)],
      });
    }
  }
  return results;
}
