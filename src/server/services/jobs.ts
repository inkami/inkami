import { Job, JobStatus } from '../../common/interfaces/Jobs.js';

const jobs = new Map<number, Job>();
let activeJobId: number | null = null;

export function generateJobId(): number {
    return Date.now();
}

export function setJob(job: Job) {
    jobs.set(job.id, job);
}

export function getJob(id: number): Job | undefined {
    return jobs.get(id);
}

export function getActiveJob(): Job | null {
    return activeJobId ? (jobs.get(activeJobId) ?? null) : null;
}

export function setActiveJob(id: number | null) {
    activeJobId = id;
}

export function deleteJob(id: number) {
    if (activeJobId === id) activeJobId = null;
    jobs.delete(id);
}

export function getAllJobs(): Job[] {
    return Array.from(jobs.values()).sort((a, b) => b.createdAt - a.createdAt);
}

export function updateJob(id: number, patch: Partial<Job>) {
    const job = jobs.get(id);
    if (!job) return;
    Object.assign(job, patch, { updatedAt: Date.now() });
}

export function completeJob(
    id: number,
    status: Exclude<JobStatus, 'queued' | 'running'>,
    error?: string
) {
    updateJob(id, { status, phase: 'finalizing', finishedAt: Date.now(), error });
    if (activeJobId === id) activeJobId = null;
}

export const PHASE_WEIGHTS = {
    enumerating: 0.1, // list folders
    scanning: 0.4, // read folders/archives + count pages
    renaming: 0.2, // optional renaming step
    converting: 0.2, // optional conversion step
    'downloading-db': 0.1, // download metadata database
    metadata: 0.25, // fetch metadata
    writing: 0.25, // write to DB
} as const;

export type PhaseKey = keyof typeof PHASE_WEIGHTS;

export function weightedProgress(parts: Partial<Record<PhaseKey, number>>) {
    let acc = 0;
    for (const k of Object.keys(PHASE_WEIGHTS) as PhaseKey[]) {
        const frac = parts[k] ?? 0;
        acc += PHASE_WEIGHTS[k] * Math.max(0, Math.min(1, frac));
    }
    return Math.max(0, Math.min(1, acc));
}
