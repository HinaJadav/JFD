# Job schedulers dashboard

A Next.js dashboard that runs job "schedulers", shows today's matches, and helps you apply: with Claude in Chrome or yourself. Applications are tracked in Notion.

Built so far: the dashboard, and the **React Native Job** scheduler. Node.js, Full Stack MERN, Full Stack + AI and Voice AI show in the UI as "Not set up yet"; enable each one in `src/lib/schedulers.ts`.

## How it works

- **Run a scheduler** (one button each, or **Run all schedulers**): fetches postings from Remotive, RemoteOK and Arbeitnow, keeps the ones from the last 7 days that mention React Native, skips ones already saved, scores each against your profile (with Claude if `ANTHROPIC_API_KEY` is set, otherwise by skill keywords), and saves the best 20.
- **Today's results**: each tab shows how many jobs today's run found (0 until it runs). Click a tab to see them.
- **Apply with Claude**: copies ready-made instructions (the job plus your details), opens the job in a new tab, and marks it "Applying". Open Claude in Chrome on that tab, paste and send. Claude fills the form and asks before the final submit. Then click **Done · mark applied**.
- **Open job link / Mark applied**: apply yourself and log it.
- **Download for Claude (.md) / Upload results** (no API key needed): download a scheduler's jobs as a .md file with your profile and instructions, give it to Claude in Chrome and say "apply". Claude stops for logins, OTPs and each final submit, then replies with a results table (Job ID, Status, Score, Note). Upload the file or paste the reply with **Upload results**, and each job updates to applied, skipped, or stays new with the reason if it failed. Job IDs that aren't found change nothing.
- **Applications table**: change the status (Applied · no response, Interview, Offer, Rejected) as replies arrive. The cards and the date-wise panel count from these.
- **Daily run**: Vercel Cron calls `/api/cron` at 09:00 IST (`vercel.json`).

## Run locally

```bash
npm install
cp .env.example .env.local     # fill in what you have
cp profile.example.json profile.local.json   # your details; git-ignored
npm run dev
```

Without Notion, data goes to `.data/jobs.json`. Without `ANTHROPIC_API_KEY`, scores use keyword overlap.

## Notion setup (once)

1. Create an integration at notion.so/profile/integrations and copy its secret (`NOTION_TOKEN`).
2. Open the Notion page that should hold the database: ••• → Connections → add the integration.
3. Copy that page's id from its URL, then run:
   ```bash
   NOTION_TOKEN=secret_xxx NOTION_PARENT_PAGE_ID=<page id> npm run notion:setup
   ```
4. Put the printed `NOTION_DATABASE_ID` in `.env.local` and in Vercel.

## Deploy on Vercel

1. Import this repository in Vercel (framework: Next.js).
2. Add the environment variables from `.env.example`: `ANTHROPIC_API_KEY`, `NOTION_TOKEN`, `NOTION_DATABASE_ID`, `CANDIDATE_PROFILE` (your profile JSON on one line), `DASHBOARD_PASSWORD`, `CRON_SECRET`.
3. Deploy. Set `DASHBOARD_PASSWORD`: without it anyone with the link can see your data and spend your Claude credits.

This repository is public: keep your personal details in `CANDIDATE_PROFILE` / `profile.local.json`, never in committed files.

## Code map

| Path | What |
|---|---|
| `src/lib/schedulers.ts` | Scheduler list and filters |
| `src/lib/sources/` | Job board fetchers |
| `src/lib/scoring.ts` | Claude scoring (structured output) with keyword fallback |
| `src/lib/runner.ts` | One scheduler run: fetch → filter → score → save |
| `src/lib/store/` | Notion and local-file storage |
| `src/lib/claude-md.ts` | The .md files for Claude and the results-table parser |
| `src/app/api/` | API routes (dashboard, run, run-all, cron, job updates) |
| `src/components/Dashboard.tsx` | The dashboard UI |
| `src/proxy.ts` | Password protection |
