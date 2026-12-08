import { getScheduler } from "@/lib/schedulers";
import { getStore } from "@/lib/store";
import { getProfile } from "@/lib/profile";
import { buildJobsMarkdown } from "@/lib/claude-md";
import { dayKey } from "@/lib/time";

/**
 * GET /api/schedulers/:id/export?day=YYYY-MM-DD
 * A .md file of that day's jobs not yet applied to, with your profile and instructions for Claude.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = getScheduler(id);
  if (!s) return Response.json({ error: `Unknown scheduler: ${id}` }, { status: 404 });
  const day = new URL(req.url).searchParams.get("day") || dayKey();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return Response.json({ error: "day must be YYYY-MM-DD" }, { status: 400 });

  try {
    const jobs = (await getStore().listJobs())
      .filter((j) => j.schedulerId === s.id && j.foundOn === day && (j.status === "new" || j.status === "applying"))
      .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
    if (jobs.length === 0) return Response.json({ error: "No jobs left to apply to for that day" }, { status: 404 });
    const md = buildJobsMarkdown(jobs, await getProfile(), s.label, day);
    return new Response(md, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="jobs-${s.id}-${day}.md"`,
      },
    });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
