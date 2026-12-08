import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Your candidate profile. Used to score jobs and to build the "Apply with Claude" prompt.
 *
 * The repository is public, so never commit real details. Put them in either:
 *   - the CANDIDATE_PROFILE environment variable (JSON), e.g. on Vercel, or
 *   - profile.local.json in the project root (git-ignored), for local runs.
 * profile.example.json shows the shape.
 */
export interface CandidateProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  github: string;
  portfolio: string;
  headline: string;
  yearsOfExperience: number;
  currentCtc: string;
  expectedCtc: string;
  noticePeriod: string;
  workPreferences: string; // e.g. "Remote or hybrid in Bengaluru"
  skills: string[];
  summary: string; // a short resume summary, a few lines
  resumeFileHint: string; // where the resume PDF is on your computer, for upload fields
  extraAnswers: Record<string, string>; // ready answers to common screening questions
}

let cached: CandidateProfile | null = null;

export async function getProfile(): Promise<CandidateProfile> {
  if (cached) return cached;
  let raw: string | undefined = process.env.CANDIDATE_PROFILE;
  if (!raw) {
    for (const file of ["profile.local.json", "profile.example.json"]) {
      try {
        raw = await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), file), "utf8");
        break;
      } catch {
        /* try the next one */
      }
    }
  }
  if (!raw) throw new Error("No candidate profile: set CANDIDATE_PROFILE or create profile.local.json");
  cached = JSON.parse(raw) as CandidateProfile;
  return cached;
}
