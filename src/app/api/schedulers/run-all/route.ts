import { runAllSchedulers } from "@/lib/runner";

export const maxDuration = 300;

export async function POST() {
  return Response.json({ results: await runAllSchedulers() });
}
