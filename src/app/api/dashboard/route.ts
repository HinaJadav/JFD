import { SCHEDULERS } from "@/lib/schedulers";
import { getStore } from "@/lib/store";
import { dayKey, TIME_ZONE } from "@/lib/time";

export async function GET() {
  const store = getStore();
  try {
    const jobs = await store.listJobs();
    return Response.json({
      today: dayKey(),
      timeZone: TIME_ZONE,
      storage: store.kind,
      claudeScoring: Boolean(process.env.ANTHROPIC_API_KEY),
      schedulers: SCHEDULERS.map((s) => ({ id: s.id, label: s.label, enabled: s.enabled })),
      // Descriptions stay server-side; the dashboard doesn't need them.
      jobs: jobs.map((j) => ({ ...j, description: undefined })),
    });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
