import { getStore } from "@/lib/store";
import { getProfile } from "@/lib/profile";
import { buildSingleJobMarkdown } from "@/lib/claude-md";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const job = (await getStore().listJobs()).find((j) => j.id === id);
  if (!job) return Response.json({ error: "Job not found" }, { status: 404 });
  try {
    return Response.json({ prompt: buildSingleJobMarkdown(job, await getProfile()), url: job.url });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
