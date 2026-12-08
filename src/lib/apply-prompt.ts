import type { Job } from "./types";
import type { CandidateProfile } from "./profile";

/** The message you paste into Claude in Chrome on the job's tab. */
export function buildApplyPrompt(job: Job, p: CandidateProfile): string {
  const answers = Object.entries(p.extraAnswers ?? {})
    .map(([q, a]) => `- ${q}: ${a}`)
    .join("\n");
  return `Please apply to this job for me in this browser tab.

Job: ${job.title} at ${job.company}
Link: ${job.url}

How to work:
1. Open the job link above if this tab isn't on it, then find the Apply button. If the site sends you to another page (company careers site, ATS such as Greenhouse, Lever or Workday), follow it.
2. Fill every field from my details below. Use only these details; if a required question isn't covered, stop and ask me.
3. For the resume upload, use my resume file (${p.resumeFileHint}). If you can't upload files, tell me and I'll do that step.
4. If the site needs me to sign in, create an account, or solve a CAPTCHA, stop and let me do it, then continue.
5. Before the final Submit, show me a short summary of what you filled and wait for my OK.
6. After submitting, tell me "Applied" and anything I need to follow up on.

My details:
- Name: ${p.fullName}
- Email: ${p.email}
- Phone: ${p.phone}
- Location: ${p.location}
- LinkedIn: ${p.linkedin}
- GitHub: ${p.github}${p.portfolio ? `\n- Portfolio: ${p.portfolio}` : ""}
- Headline: ${p.headline}
- Years of experience: ${p.yearsOfExperience}
- Current CTC: ${p.currentCtc || "prefer not to say"}
- Expected CTC: ${p.expectedCtc || "negotiable"}
- Notice period: ${p.noticePeriod}
- Work preferences: ${p.workPreferences}
- Skills: ${p.skills.join(", ")}

About me (use for cover letter or "why you" fields, tailored to this job):
${p.summary}
${answers ? `\nReady answers:\n${answers}\n` : ""}`;
}
