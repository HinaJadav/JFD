import { z } from "zod";
import { getStore } from "@/lib/store";

const Patch = z.object({
  status: z.enum(["new", "applying", "applied", "interview", "offer", "rejected", "skipped"]).optional(),
  appliedVia: z.enum(["claude", "manual"]).nullable().optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = decodeURIComponent((await params).id);
  const parsed = Patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid body" }, { status: 400 });
  const { status, appliedVia } = parsed.data;
  const patch: Parameters<ReturnType<typeof getStore>["updateJob"]>[1] = { status, appliedVia };
  if (status === "applied") patch.appliedAt = new Date().toISOString();
  if (status === "new" || status === "skipped") {
    patch.appliedAt = null;
    patch.appliedVia = null;
  }
  try {
    return Response.json(await getStore().updateJob(id, patch));
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 404 });
  }
}
