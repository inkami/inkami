import { type Job, type JobStatus } from '@inkami/shared/interfaces/Jobs';
import { useApiQuery } from './rq';

const RUNNING: JobStatus[] = ['queued', 'running'];

export function useJob(jobUrl: string | null) {
    return useApiQuery<Job>(['scan-job', jobUrl], jobUrl as string, {
        enabled: !!jobUrl,
        refetchInterval: (q) => {
            const data = q.state.data as Job | undefined;
            if (!data) return 1200;
            if (RUNNING.includes(data.status)) {
                if (data.phase === 'writing') return 1800;
                if (data.phase === 'metadata') return 1400;
                if (data.phase === 'downloading-db') return 1200;
                return 1000;
            }
            return false;
        },
        staleTime: 0,
    });
}
