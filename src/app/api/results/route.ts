import { z } from "zod";
import { getStore, type JobPatch } from "@/lib/store";
import { parseResultsMarkdown, statusForResult } from "@/lib/claude-md";

const Body = z.object({ text: z.string().min(1).max(500_000) });

/**
 * POST /api/results  { text: "<Claude's results .md>" }
 * Updates each job listed in the results table. Unknown job IDs are reported and changed nothing.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send the results text as { text }" }, { status: 400 });

  const { rows, problems } = parseResultsMarkdown(parsed.data.text);
  if (rows.length === 0) {
    return Response.json(
      { error: "No results table found. It needs a header row with “Job ID” and “Status” columns.", problems },
      { status: 400 },
    );
  }

  const store = getStore();
  const jobs = new Map((await store.listJobs()).map((j) => [j.id, j]));
  const now = new Date().toISOString();
  const updated: { id: string; title: string; company: string; status: string }[] = [];
  const unknown: string[] = [];

  for (const r of rows) {
    const job = jobs.get(r.id);
    if (!job) {
      unknown.push(r.id);
      continue;
    }
    const status = statusForResult(r.status);
    const patch: JobPatch = { status, note: r.note };
    if (r.score !== null) patch.matchScore = r.score;
    if (r.status === "applied") {
      patch.appliedVia = "claude";
      patch.appliedAt = job.appliedAt ?? now;
    } else if (r.status === "skipped" || r.status === "failed") {
      patch.appliedVia = null;
      patch.appliedAt = null;
    }
    try {
      await store.updateJob(r.id, patch);
      updated.push({ id: r.id, title: job.title, company: job.company, status: r.status });
    } catch (err) {
      problems.push(`${r.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return Response.json({ updated, unknown, problems });
}
