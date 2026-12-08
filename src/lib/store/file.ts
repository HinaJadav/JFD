import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Job } from "../types";
import type { JobPatch, Store } from "./index";

/**
 * Local JSON file store for development (.data/jobs.json, git-ignored).
 * Not persistent on Vercel: set NOTION_TOKEN and NOTION_DATABASE_ID there.
 */
export class FileStore implements Store {
  kind = "file" as const;
  private file = path.join(process.env.VERCEL ? "/tmp" : process.cwd(), ".data", "jobs.json");

  private async read(): Promise<Job[]> {
    try {
      return JSON.parse(await readFile(this.file, "utf8")) as Job[];
    } catch {
      return [];
    }
  }

  private async write(jobs: Job[]) {
    await mkdir(path.dirname(this.file), { recursive: true });
    await writeFile(this.file, JSON.stringify(jobs, null, 2));
  }

  async listJobs() {
    return this.read();
  }

  async addNewJobs(jobs: Job[]) {
    const all = await this.read();
    const ids = new Set(all.map((j) => j.id));
    const fresh = jobs.filter((j) => !ids.has(j.id));
    await this.write([...all, ...fresh]);
    return fresh.length;
  }

  async updateJob(id: string, patch: JobPatch) {
    const all = await this.read();
    const job = all.find((j) => j.id === id);
    if (!job) throw new Error(`Job not found: ${id}`);
    Object.assign(job, patch);
    await this.write(all);
    return job;
  }
}
