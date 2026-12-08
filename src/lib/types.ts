export type SchedulerId = "react-native" | "nodejs" | "mern" | "fullstack-ai" | "voice-ai";

export type JobStatus =
  | "new" // found by a scheduler, not applied yet
  | "applying" // Claude in Chrome is working on it
  | "applied" // applied, no response yet
  | "interview"
  | "offer"
  | "rejected"
  | "skipped";

export type AppliedVia = "claude" | "manual" | null;

export interface Job {
  id: string; // `${source}:${sourceId}`, stable across runs
  schedulerId: SchedulerId;
  title: string;
  company: string;
  location: string;
  url: string;
  source: string;
  postedAt: string | null; // ISO
  salary: string;
  tags: string[];
  description: string; // plain-text excerpt
  matchScore: number | null; // 0-100
  matchReason: string;
  foundAt: string; // ISO
  foundOn: string; // YYYY-MM-DD in the app's time zone
  status: JobStatus;
  appliedVia: AppliedVia;
  appliedAt: string | null; // ISO
  note: string; // last note from you or Claude (e.g. why an application failed)
}

/** A posting as a source returns it, before scoring. */
export type RawJob = Omit<
  Job,
  "schedulerId" | "matchScore" | "matchReason" | "foundAt" | "foundOn" | "status" | "appliedVia" | "appliedAt" | "note"
>;

export interface RunResult {
  schedulerId: SchedulerId;
  ranAt: string;
  fetched: number; // postings returned by sources
  matched: number; // passed keyword + freshness filters
  added: number; // new jobs saved (not seen before)
  scoredBy: "claude" | "keywords";
  errors: string[];
}

export const APPLIED_STATUSES: JobStatus[] = ["applied", "interview", "offer", "rejected"];
