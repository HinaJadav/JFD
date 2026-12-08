import type { Job } from "../types";
import { FileStore } from "./file";
import { NotionStore } from "./notion";

export interface JobPatch {
  status?: Job["status"];
  appliedVia?: Job["appliedVia"];
  appliedAt?: string | null;
  matchScore?: number | null;
  matchReason?: string;
  note?: string;
}

export interface Store {
  kind: "notion" | "file";
  listJobs(): Promise<Job[]>;
  /** Saves jobs whose id isn't stored yet; returns how many were added. */
  addNewJobs(jobs: Job[]): Promise<number>;
  updateJob(id: string, patch: JobPatch): Promise<Job>;
}

let store: Store | null = null;

export function getStore(): Store {
  if (!store) {
    store =
      process.env.NOTION_TOKEN && process.env.NOTION_DATABASE_ID
        ? new NotionStore(process.env.NOTION_TOKEN, process.env.NOTION_DATABASE_ID)
        : new FileStore();
  }
  return store;
}
