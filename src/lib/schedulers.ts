import type { SchedulerId } from "./types";

export interface SchedulerConfig {
  id: SchedulerId;
  label: string;
  enabled: boolean;
  /** Search terms sent to sources that support search. */
  queries: string[];
  /** A posting must match at least one of these (title, tags or description). */
  mustMatch: RegExp[];
  /** Ignore postings older than this. */
  maxAgeDays: number;
  /** Keep at most this many new jobs per run (best matches first). */
  maxJobsPerRun: number;
}

export const SCHEDULERS: SchedulerConfig[] = [
  {
    id: "react-native",
    label: "React Native Job",
    enabled: true,
    queries: ["react native"],
    mustMatch: [/react[\s-]?native/i],
    maxAgeDays: 7,
    maxJobsPerRun: 20,
  },
  // Not set up yet: switch `enabled` on and tune the filters when you build each one.
  { id: "nodejs", label: "Node.js", enabled: false, queries: ["node.js"], mustMatch: [/node(\.?js)?\b/i], maxAgeDays: 7, maxJobsPerRun: 20 },
  { id: "mern", label: "Full Stack MERN", enabled: false, queries: ["mern", "full stack"], mustMatch: [/\bmern\b|full[\s-]?stack/i], maxAgeDays: 7, maxJobsPerRun: 20 },
  { id: "fullstack-ai", label: "Full Stack + AI", enabled: false, queries: ["full stack ai", "llm"], mustMatch: [/\b(ai|llm|genai|machine learning)\b/i], maxAgeDays: 7, maxJobsPerRun: 20 },
  { id: "voice-ai", label: "Voice AI", enabled: false, queries: ["voice ai", "speech"], mustMatch: [/voice|speech|conversational/i], maxAgeDays: 7, maxJobsPerRun: 20 },
];

export function getScheduler(id: string): SchedulerConfig | undefined {
  return SCHEDULERS.find((s) => s.id === id);
}
