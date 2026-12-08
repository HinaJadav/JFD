"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Job, JobStatus, RunResult, SchedulerId } from "@/lib/types";

type DashJob = Omit<Job, "description">;

interface DashboardData {
  today: string;
  timeZone: string;
  storage: "notion" | "file";
  claudeScoring: boolean;
  schedulers: { id: SchedulerId; label: string; enabled: boolean }[];
  jobs: DashJob[];
}

interface ImportResult {
  updated: { id: string; title: string; company: string; status: string }[];
  unknown: string[];
  problems: string[];
}

type RunState = { st: "running" } | { st: "done"; at: string; added: number; matched: number; errors: string[] } | { st: "error"; msg: string };

const APPLIED: JobStatus[] = ["applied", "interview", "offer", "rejected"];
const STATUS_LABEL: Record<JobStatus, string> = {
  new: "New",
  applying: "Applying with Claude",
  applied: "Applied · no response",
  interview: "Interview",
  offer: "Offer",
  rejected: "Rejected",
  skipped: "Skipped",
};

function dayKey(d: Date | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(d));
}
function lastDays(today: string, n: number): string[] {
  const base = new Date(`${today}T12:00:00Z`);
  return Array.from({ length: n }, (_, i) => new Date(base.getTime() - (n - 1 - i) * 86400000).toISOString().slice(0, 10));
}
function fmtDay(key: string) {
  return new Date(`${key}T12:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function fmtTime(iso: string, timeZone: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone });
}
function ago(iso: string | null) {
  if (!iso) return "date unknown";
  const h = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 3600000));
  return h < 24 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}
const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "0%");

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

const Chevron = ({ open }: { open: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={open ? "M6 9l6 6 6-6" : "M9 6l6 6-6 6"} />
  </svg>
);
const Play = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M7 5v14l12-7z" />
  </svg>
);
const Sparkle = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
  </svg>
);
const External = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [runs, setRuns] = useState<Partial<Record<SchedulerId, RunState>>>({});
  const [open, setOpen] = useState<SchedulerId | null>("react-native");
  const [selected, setSelected] = useState<SchedulerId>("react-native");
  const [search, setSearch] = useState("");
  const [applyFor, setApplyFor] = useState<{ job: DashJob; prompt: string; copied: boolean } | null>(null);
  const [actionError, setActionError] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api<DashboardData>("/api/dashboard"));
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const jobs = useMemo(() => data?.jobs ?? [], [data]);
  const schedulers = useMemo(() => data?.schedulers ?? [], [data]);

  if (!data) {
    return (
      <div className="wrap">
        <h1 className="title">Schedulers</h1>
        {loadError ? <div className="banner error">Couldn’t load the dashboard: {loadError}</div> : <p className="sub">Loading…</p>}
      </div>
    );
  }

  const tz = data.timeZone;
  const today = data.today;
  const todays = (id: SchedulerId) => jobs.filter((j) => j.schedulerId === id && j.foundOn === today);

  function runStatus(id: SchedulerId, enabled: boolean): { cls: string; text: string } {
    if (!enabled) return { cls: "s-idle", text: "Not set up yet" };
    const r = runs[id];
    if (r?.st === "running") return { cls: "s-running", text: "Running…" };
    if (r?.st === "error") return { cls: "s-error", text: r.msg };
    if (r?.st === "done") return { cls: "s-done", text: `Ran ${fmtTime(r.at, tz)} · ${r.matched} matched · ${r.added} new` };
    const t = todays(id);
    if (t.length) {
      const last = t.reduce((a, b) => (a.foundAt > b.foundAt ? a : b));
      return { cls: "s-done", text: `Ran ${fmtTime(last.foundAt, tz)} · ${t.length} jobs today` };
    }
    return { cls: "s-idle", text: "Not run today" };
  }

  async function run(id: SchedulerId) {
    setRuns((r) => ({ ...r, [id]: { st: "running" } }));
    try {
      const res = await api<RunResult>(`/api/schedulers/${id}/run`, { method: "POST" });
      setRuns((r) => ({ ...r, [id]: { st: "done", at: res.ranAt, added: res.added, matched: res.matched, errors: res.errors } }));
      await load();
    } catch (e) {
      setRuns((r) => ({ ...r, [id]: { st: "error", msg: e instanceof Error ? e.message : String(e) } }));
    }
  }

  async function runAll() {
    const enabled = schedulers.filter((s) => s.enabled).map((s) => s.id);
    setRuns((r) => ({ ...r, ...Object.fromEntries(enabled.map((id) => [id, { st: "running" }])) }));
    try {
      const { results } = await api<{ results: RunResult[] }>("/api/schedulers/run-all", { method: "POST" });
      setRuns((r) => ({
        ...r,
        ...Object.fromEntries(results.map((x) => [x.schedulerId, { st: "done", at: x.ranAt, added: x.added, matched: x.matched, errors: x.errors }])),
      }));
      await load();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setRuns((r) => ({ ...r, ...Object.fromEntries(enabled.map((id) => [id, { st: "error", msg }])) }));
    }
  }

  async function setStatus(job: DashJob, status: JobStatus, appliedVia?: "claude" | "manual") {
    setActionError("");
    try {
      const body: Record<string, unknown> = { status };
      if (appliedVia) body.appliedVia = appliedVia;
      await api(`/api/jobs/${encodeURIComponent(job.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      await load();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  }

  async function applyWithClaude(job: DashJob) {
    setActionError("");
    try {
      const { prompt } = await api<{ prompt: string }>(`/api/jobs/${encodeURIComponent(job.id)}/apply-prompt`);
      let copied = false;
      try {
        await navigator.clipboard.writeText(prompt);
        copied = true;
      } catch {
        /* the modal shows the text to copy by hand */
      }
      window.open(job.url, "_blank", "noopener");
      setApplyFor({ job, prompt, copied });
      if (job.status === "new") await setStatus(job, "applying", "claude");
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e));
    }
  }

  function openImport() {
    setImportText("");
    setImportResult(null);
    setImportError("");
    setImportOpen(true);
  }

  async function importResults() {
    setImportBusy(true);
    setImportError("");
    setImportResult(null);
    try {
      const res = await api<ImportResult>("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: importText }),
      });
      setImportResult(res);
      await load();
    } catch (e) {
      setImportError(e instanceof Error ? e.message : String(e));
    } finally {
      setImportBusy(false);
    }
  }

  const anyRunning = Object.values(runs).some((r) => r?.st === "running");
  const openSched = schedulers.find((s) => s.id === open);
  const openJobs = open ? todays(open).sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0)) : [];
  const selLabel = schedulers.find((s) => s.id === selected)?.label ?? "";

  // KPIs for the selected scheduler
  const selApps = jobs.filter((j) => j.schedulerId === selected && APPLIED.includes(j.status));
  const k = {
    apps: selApps.length,
    rej: selApps.filter((j) => j.status === "rejected").length,
    succ: selApps.filter((j) => j.status === "interview" || j.status === "offer").length,
    none: selApps.filter((j) => j.status === "applied").length,
  };
  const days = lastDays(today, 8);
  const countBy = (list: DashJob[]) => days.map((d) => list.filter((j) => j.appliedAt && dayKey(j.appliedAt, tz) === d).length);
  const trend = countBy(selApps);
  const tMax = Math.max(1, ...trend);
  const pts = trend.map((v, i) => `${((i * 200) / 7).toFixed(1)},${(56 - (v / tMax) * 50).toFixed(1)}`).join(" ");
  const allDaily = countBy(jobs.filter((j) => APPLIED.includes(j.status)));
  const dMax = Math.max(1, ...allDaily);

  const q = search.trim().toLowerCase();
  const tableRows = selApps
    .filter((j) => !q || `${j.company} ${j.title}`.toLowerCase().includes(q))
    .sort((a, b) => (b.appliedAt ?? "").localeCompare(a.appliedAt ?? ""));

  return (
    <div className="wrap">
      <header className="header">
        <div>
          <p className="eyebrow">Job hunt · Application schedulers</p>
          <h1 className="title">Schedulers</h1>
        </div>
        <div className="row">
          {data && (
            <span className={`chip${data.storage === "file" ? " warn" : ""}`}>
              {data.storage === "notion" ? "Saved to Notion" : "Local file storage (set up Notion to keep data)"}
            </span>
          )}
          <button className="btn btn-outline" onClick={openImport}>
            Upload results
          </button>
          <button className="btn btn-blue" onClick={runAll} disabled={!data || anyRunning}>
            <Play />
            {anyRunning ? "Running…" : "Run all schedulers"}
          </button>
        </div>
      </header>

      {loadError && <div className="banner error">Couldn’t load the dashboard: {loadError}</div>}
      {actionError && <div className="banner error">{actionError}</div>}
      {data && !data.claudeScoring && (
        <div className="banner info">
          Match scores use keyword overlap (no ANTHROPIC_API_KEY). Use “Download for Claude” on a scheduler’s jobs to have Claude score
          and apply, then upload its results.
        </div>
      )}

      <section className="section" aria-label="Run schedulers">
        <div className="section-head">
          <h2 className="h2">Run schedulers</h2>
          <span className="sub">Today · {fmtDay(today)} · run each one when you’re ready</span>
        </div>
        <div className="run-grid">
          {schedulers.map((s) => {
            const st = runStatus(s.id, s.enabled);
            const r = runs[s.id];
            return (
              <div key={s.id} className="card run-card">
                <div>
                  <div className="name">{s.label}</div>
                  <span className={`status ${st.cls}`}>
                    <span className="dot" />
                    {st.text}
                  </span>
                  {r?.st === "done" && r.errors.length > 0 && (
                    <div className="sub" style={{ marginTop: 6 }} title={r.errors.join("\n")}>
                      {r.errors.length} source issue{r.errors.length > 1 ? "s" : ""} (hover)
                    </div>
                  )}
                </div>
                <button
                  className={`btn ${st.cls === "s-idle" && s.enabled ? "btn-dark" : "btn-outline"}`}
                  onClick={() => run(s.id)}
                  disabled={!s.enabled || r?.st === "running"}
                >
                  <Play />
                  {r?.st === "running" ? "Running…" : st.cls === "s-done" ? "Run again" : "Run scheduler"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="section" aria-label="Today's results">
        <div className="section-head">
          <h2 className="h2">Today’s results</h2>
          <span className="sub">Jobs found by today’s run (0 until it runs) · click one to review and apply</span>
        </div>
        <nav className="card tabs" aria-label="Schedulers">
          {schedulers.map((s) => {
            const isOpen = open === s.id;
            return (
              <button
                key={s.id}
                className="tab"
                aria-expanded={isOpen}
                onClick={() => {
                  setSelected(s.id);
                  setOpen(isOpen ? null : s.id);
                }}
              >
                <span>{s.label}</span>
                <span className="count">
                  {todays(s.id).length}
                  <Chevron open={isOpen} />
                </span>
              </button>
            );
          })}
        </nav>

        {openSched && (
          <div className="card panel" id="jobs">
            <div className="panel-head">
              <div>
                <h3 className="panel-title">
                  {openSched.label} · {openJobs.length} jobs today
                </h3>
                <span className="sub">Apply with Claude in Chrome, or open the link and apply yourself</span>
              </div>
              <div className="row">
                {openJobs.some((j) => j.status === "new" || j.status === "applying") && (
                  <a className="btn btn-outline" href={`/api/schedulers/${openSched.id}/export?day=${today}`} download>
                    Download for Claude (.md)
                  </a>
                )}
                {openJobs.length > 0 && (
                  <button className="btn btn-outline" onClick={openImport}>
                    Upload results
                  </button>
                )}
              <button className="btn btn-outline icon-btn" onClick={() => setOpen(null)} aria-label="Close job list">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
              </div>
            </div>
            {openJobs.length > 0 && (
              <p className="sub" style={{ margin: 0 }}>
                To apply to several at once: download the .md, give it to Claude in Chrome and say “apply”. When it finishes, upload
                (or paste) the results table it gives you, and the statuses update here and in Notion.
              </p>
            )}

            {openJobs.length === 0 ? (
              <div className="empty">
                <strong>{openSched.enabled ? (runs[openSched.id]?.st === "running" ? "Running now…" : "No jobs from today’s run yet") : "This scheduler isn’t set up yet"}</strong>
                <p>
                  {openSched.enabled
                    ? `Run the ${openSched.label} scheduler to fetch fresh postings. New matches show up here.`
                    : "Only the React Native scheduler is built so far."}
                </p>
                {openSched.enabled && (
                  <button className="btn btn-dark" onClick={() => run(openSched.id)} disabled={runs[openSched.id]?.st === "running"}>
                    <Play />
                    Run {openSched.label} now
                  </button>
                )}
              </div>
            ) : (
              <div className="job-grid">
                {openJobs.map((j) => (
                  <article key={j.id} className="job">
                    <div className="job-top">
                      <div style={{ minWidth: 0 }}>
                        <h4>{j.title}</h4>
                        <div className="co">
                          {j.company} · {j.location}
                        </div>
                      </div>
                      {j.matchScore !== null && <span className="match">{j.matchScore}% match</span>}
                    </div>
                    <div className="meta">
                      <span>Posted {ago(j.postedAt)}</span>
                      <span>{j.source}</span>
                      {j.salary && <span>{j.salary}</span>}
                    </div>
                    {j.matchReason && <p className="why">{j.matchReason}</p>}
                    {j.note && (
                      <p className="why" style={{ color: j.status === "new" ? "var(--amber)" : "var(--muted)" }}>
                        Note: {j.note}
                      </p>
                    )}
                    {j.tags.length > 0 && (
                      <div className="tags">
                        {j.tags.slice(0, 6).map((t) => (
                          <span key={t} className="tag">
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="actions">
                      {j.status === "new" && (
                        <>
                          <button className="btn btn-blue btn-sm" onClick={() => applyWithClaude(j)}>
                            <Sparkle />
                            Apply with Claude
                          </button>
                          <a className="btn btn-outline btn-sm" href={j.url} target="_blank" rel="noopener noreferrer">
                            Open job link
                            <External />
                          </a>
                          <button className="btn btn-ghost btn-sm" onClick={() => setStatus(j, "applied", "manual")}>
                            Mark applied
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setStatus(j, "skipped")}>
                            Skip
                          </button>
                        </>
                      )}
                      {j.status === "applying" && (
                        <>
                          <span className="pill p-applying">Claude is applying…</span>
                          <button className="btn btn-dark btn-sm" onClick={() => setStatus(j, "applied", "claude")}>
                            Done · mark applied
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => applyWithClaude(j)}>
                            Show steps again
                          </button>
                          <button className="btn btn-ghost btn-sm" onClick={() => setStatus(j, "new")}>
                            Cancel
                          </button>
                        </>
                      )}
                      {APPLIED.includes(j.status) && (
                        <span className={`pill p-${j.status}`}>
                          {j.status === "applied" ? `Applied ${j.appliedVia === "claude" ? "by Claude" : "manually"}` : STATUS_LABEL[j.status]}
                        </span>
                      )}
                      {j.status === "skipped" && (
                        <>
                          <span className="pill p-skipped">Skipped</span>
                          <button className="btn btn-ghost btn-sm" onClick={() => setStatus(j, "new")}>
                            Undo
                          </button>
                        </>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="kpis" aria-label={`Summary for ${selLabel}`}>
        <div className="card kpi">
          <span className="label">No. of applications</span>
          <span className="value">{k.apps}</span>
          <span className="note">All time in {selLabel}</span>
        </div>
        <div className="card kpi">
          <span className="label">Rejections</span>
          <span className="value" style={{ color: "var(--red)" }}>{k.rej}</span>
          <span className="note">{pct(k.rej, k.apps)} of applications</span>
        </div>
        <div className="card kpi">
          <span className="label">Success (interviews / offers)</span>
          <span className="value" style={{ color: "var(--green)" }}>{k.succ}</span>
          <span className="note">{pct(k.succ, k.apps)} of applications</span>
        </div>
        <div className="card kpi">
          <span className="label">No response</span>
          <span className="value" style={{ color: "var(--muted)" }}>{k.none}</span>
          <span className="note">{pct(k.none, k.apps)} still waiting</span>
        </div>
        <div className="card kpi" style={{ gap: 8 }}>
          <span className="label">Applications, last 8 days</span>
          <svg viewBox="0 0 200 60" preserveAspectRatio="none" style={{ width: "100%", height: 60 }} role="img" aria-label={`Daily applications: ${trend.join(", ")}`}>
            <polyline points={`0,60 ${pts} 200,60`} fill="#2F5BEA" fillOpacity="0.08" stroke="none" />
            <polyline points={pts} fill="none" stroke="#2F5BEA" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span className="note">
            {fmtDay(days[0])} – {fmtDay(days[7])}
          </span>
        </div>
      </section>

      <div className="bottom">
        <section className="card table-card" aria-label="Applications table">
          <div className="table-head">
            <div>
              <h2 className="h2">Applications · {selLabel}</h2>
              <span className="sub">{data?.storage === "notion" ? "From your Notion database" : "From local storage"} · update the status as replies come in</span>
            </div>
            <label className="search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <input type="search" placeholder="Search company or role" aria-label="Search applications" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Role</th>
                  <th>Source</th>
                  <th>Applied on</th>
                  <th>Via</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((j) => (
                  <tr key={j.id}>
                    <td className="strong">{j.company}</td>
                    <td>
                      <a href={j.url} target="_blank" rel="noopener noreferrer">
                        {j.title}
                      </a>
                    </td>
                    <td>{j.source}</td>
                    <td>{j.appliedAt ? fmtDay(dayKey(j.appliedAt, tz)) : "—"}</td>
                    <td>{j.appliedVia === "claude" ? "Claude" : j.appliedVia === "manual" ? "Manual" : "—"}</td>
                    <td>
                      <select aria-label={`Status for ${j.company}`} value={j.status} onChange={(e) => setStatus(j, e.target.value as JobStatus)}>
                        {APPLIED.map((s) => (
                          <option key={s} value={s}>
                            {STATUS_LABEL[s]}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {tableRows.length === 0 && <div className="table-empty">{data ? "No applications yet for this scheduler." : "Loading…"}</div>}
          </div>
        </section>

        <aside className="card aside" aria-label="Date-wise applications">
          <div>
            <h2 className="h2">Date-wise</h2>
            <span className="sub">Total applications per day, all schedulers</span>
          </div>
          <ul className="days">
            {[...days].reverse().map((d) => {
              const v = allDaily[days.indexOf(d)];
              return (
                <li key={d}>
                  <div className="day-row">
                    <span style={{ color: "var(--ink-2)" }}>{fmtDay(d)}</span>
                    <strong>{v}</strong>
                  </div>
                  <div className="bar">
                    <div style={{ width: `${(v / dMax) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="total">
            <span className="sub" style={{ fontSize: 14 }}>
              Total, 8 days
            </span>
            <strong>{allDaily.reduce((a, b) => a + b, 0)}</strong>
          </div>
        </aside>
      </div>

      {applyFor && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="apply-title" onClick={(e) => e.target === e.currentTarget && setApplyFor(null)}>
          <div className="modal">
            <h3 id="apply-title" className="panel-title">
              Apply with Claude in Chrome
            </h3>
            <span className="sub">
              {applyFor.job.title} · {applyFor.job.company}
            </span>
            <ol>
              <li>The job page opened in a new tab{applyFor.copied ? " and the instructions for Claude are copied" : ""}.</li>
              <li>On that tab, open Claude in Chrome (click the Claude icon in the toolbar).</li>
              <li>
                Paste with <kbd>Ctrl</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>V</kbd> on Mac) and send. Claude fills the form and asks you before the final submit.
              </li>
              <li>When Claude finishes, it replies with a small results table. Copy it, then use “Upload results” here, or just click “Done · mark applied”.</li>
            </ol>
            {!applyFor.copied && <div className="banner info">Copying was blocked by the browser. Copy the text below by hand.</div>}
            <textarea readOnly value={applyFor.prompt} aria-label="Instructions for Claude" onFocus={(e) => e.currentTarget.select()} />
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(applyFor.prompt).catch(() => {});
                  setApplyFor({ ...applyFor, copied: true });
                }}
              >
                Copy again
              </button>
              <a className="btn btn-outline" href={applyFor.job.url} target="_blank" rel="noopener noreferrer">
                Open job again
              </a>
              <button
                className="btn btn-dark"
                onClick={async () => {
                  const job = applyFor.job;
                  setApplyFor(null);
                  await setStatus(job, "applied", "claude");
                }}
              >
                Done · mark applied
              </button>
            </div>
          </div>
        </div>
      )}
      {importOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="import-title" onClick={(e) => e.target === e.currentTarget && setImportOpen(false)}>
          <div className="modal">
            <h3 id="import-title" className="panel-title">
              Upload Claude’s results
            </h3>
            <span className="sub">Choose the results .md file, or paste Claude’s reply. Only the table with “Job ID” and “Status” columns is read.</span>
            <label className="btn btn-outline" style={{ alignSelf: "flex-start" }}>
              Choose .md file
              <input
                type="file"
                accept=".md,.markdown,.txt,text/markdown,text/plain"
                style={{ display: "none" }}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setImportText(await f.text());
                  e.target.value = "";
                }}
              />
            </label>
            <textarea
              aria-label="Results text"
              placeholder={"## Results\n| Job ID | Status | Score | Note |\n|---|---|---|---|\n| remotive:123 | applied | 85 | Submitted on Greenhouse |"}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            {importError && <div className="banner error">{importError}</div>}
            {importResult && (
              <div className="banner info">
                <strong>
                  Updated {importResult.updated.length} job{importResult.updated.length === 1 ? "" : "s"}.
                </strong>
                {importResult.updated.length > 0 && (
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                    {importResult.updated.map((u) => (
                      <li key={u.id}>
                        {u.company} · {u.title}: {u.status}
                      </li>
                    ))}
                  </ul>
                )}
                {importResult.unknown.length > 0 && <div style={{ marginTop: 6 }}>Not found, nothing changed: {importResult.unknown.join(", ")}</div>}
                {importResult.problems.length > 0 && <div style={{ marginTop: 6 }}>Problems: {importResult.problems.join("; ")}</div>}
              </div>
            )}
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn btn-outline" onClick={() => setImportOpen(false)}>
                Close
              </button>
              <button className="btn btn-dark" onClick={importResults} disabled={!importText.trim() || importBusy}>
                {importBusy ? "Updating…" : "Update statuses"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
