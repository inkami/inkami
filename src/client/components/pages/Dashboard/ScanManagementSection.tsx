import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Job, JobStatus } from '../../../../common/interfaces/Jobs';
import { useApiQuery } from '../../../hooks/rq';
import { ArrowRight, LoaderCircle, OctagonAlert } from 'lucide-react';
import { MinimalMangaAttributes } from '../../../../common/interfaces/MangaAttributes';
import { Trans, useTranslation } from 'react-i18next';

const RUNNING: JobStatus[] = ['queued', 'running'];

function clamp(n: number, min = 0, max = 1) {
    return Math.max(min, Math.min(max, n));
}

async function startFullScan(): Promise<void> {
    const res = await fetch('/api/v1/scans/fullscan', { method: 'POST', redirect: 'manual' });
    if (res.status === 202 || res.status === 303) return;
    const text = await res.text().catch(() => '');
    throw new Error(`Failed to start scan: HTTP ${res.status} ${text}`);
}

async function startMangaScan(mangaId: number): Promise<void> {
    const res = await fetch(`/api/v1/scans/mangas/${mangaId}`, {
        method: 'POST',
        redirect: 'manual',
    });
    if (res.status === 404) throw new Error('Manga not found.');
    if (res.status === 202 || res.status === 303) return;
    const text = await res.text().catch(() => '');
    throw new Error(`Failed to start manga scan: HTTP ${res.status} ${text}`);
}

const ScanManagementSection = () => {
    const { t } = useTranslation(['dashboard']);

    const qc = useQueryClient();
    const [mangaIdInput, setMangaIdInput] = useState<string>('');

    const {
        data: mangas,
        isFetching: mangasFetching,
        error: mangasError,
    } = useApiQuery<MinimalMangaAttributes[]>(['mangas'], '/api/v1/mangas?minimal=true');

    useEffect(() => {
        if (!mangasFetching && !mangasError && mangas?.length && !mangaIdInput) {
            setMangaIdInput(String(mangas[0].id));
        }
    }, [mangasFetching, mangasError, mangas, mangaIdInput]);

    const {
        data: jobs,
        isFetching: jobsFetching,
        error: jobsError,
    } = useApiQuery<Job[]>(['scan-jobs'], '/api/v1/scans/jobs', {
        refetchInterval: (q) => {
            const list = q.state.data as Job[] | undefined;
            const anyRunning = list?.some((j) => RUNNING.includes(j.status)) ?? false;
            return anyRunning ? 1200 : 0; // poll while anything is running
        },
        staleTime: 0,
    });

    const startFullScanMut = useMutation({
        mutationFn: startFullScan,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['scan-jobs'] }),
    });

    const startMangaScanMut = useMutation({
        mutationFn: async () => {
            const parsed = Number(mangaIdInput);
            if (!Number.isFinite(parsed))
                throw new Error(t('dashboard:please_enter_valid_mangaid'));
            return startMangaScan(parsed);
        },
        onSuccess: () => qc.invalidateQueries({ queryKey: ['scan-jobs'] }),
    });

    const { activeJobs, recentJobs } = useMemo(() => {
        const list = jobs ?? [];
        const act = list.filter((j) => RUNNING.includes(j.status));
        const recent = list.filter((j) => !RUNNING.includes(j.status)).slice(0, 5); // Only show the most recent finished jobs
        return { activeJobs: act, recentJobs: recent };
    }, [jobs]);

    const runningNow = activeJobs.length > 0;

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-3 border-b-2 divider-color w-full">
                {t('dashboard:scan_management')}
            </h2>

            {/* Actions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
                <div className="card p-4 gap-3">
                    <h3 className="text-lg font-semibold">{t('dashboard:manga_scan')}</h3>
                    <p className="mb-3">{t('dashboard:manga_scan_description')}</p>
                    <div className="flex items-center gap-3 mt-auto">
                        {mangasFetching && (
                            <div className="flex flex-row items-center gap-3">
                                <LoaderCircle className="animate-spin text-muted-foreground" />
                                <span className="text-sm text-muted-foreground">
                                    {t('dashboard:loading_mangas')}
                                </span>
                            </div>
                        )}
                        {mangasError && (
                            <span className="text-xs text-destructive">
                                {t('dashboard:error_loading_mangas')}
                            </span>
                        )}
                        {!mangasFetching && !mangasError && mangas && (
                            <select
                                disabled={mangasFetching}
                                value={mangaIdInput}
                                onChange={(e) => setMangaIdInput(e.target.value)}
                                className="select max-w-1/2"
                            >
                                {mangas.map((manga) => (
                                    <option key={manga.id} value={manga.id}>
                                        {manga.title}
                                    </option>
                                ))}
                            </select>
                        )}
                        <button
                            className="btn grow"
                            onClick={() => startMangaScanMut.mutate()}
                            disabled={
                                startMangaScanMut.isPending ||
                                runningNow ||
                                mangaIdInput.trim() === ''
                            }
                        >
                            <ArrowRight />
                            <span>
                                {startMangaScanMut.isPending
                                    ? t('dashboard:starting')
                                    : t('dashboard:scan_manga')}
                            </span>
                        </button>
                    </div>
                </div>

                <div className="card p-4 gap-3">
                    <h3 className="text-lg font-semibold">{t('dashboard:full_scan_library')}</h3>
                    <p>{t('dashboard:full_scan_library_description')}</p>
                    <button
                        className="btn w-full mt-auto"
                        onClick={() => startFullScanMut.mutate()}
                        disabled={startFullScanMut.isPending || runningNow}
                    >
                        <ArrowRight />
                        <span>
                            {startFullScanMut.isPending
                                ? t('dashboard:starting')
                                : t('dashboard:start_full_scan')}
                        </span>
                    </button>
                </div>
            </div>

            {/* Errors from starting scans */}
            {(startFullScanMut.error || startMangaScanMut.error) && (
                <div className="flex items-center gap-3 text-destructive text-sm mb-6">
                    <OctagonAlert />
                    {(startFullScanMut.error as Error)?.message ||
                        (startMangaScanMut.error as Error)?.message}
                </div>
            )}

            {/* Jobs list */}
            <div className="space-y-6">
                <div className="card p-4 gap-3 settings-card-bg">
                    <div className="flex items-center justify-between">
                        <div className="font-medium">{t('dashboard:active_scans')}</div>
                        {jobsFetching && (
                            <span className="text-xs text-muted-foreground">
                                {t('dashboard:updating')}
                            </span>
                        )}
                    </div>

                    {activeJobs.length === 0 ? (
                        <div className="text-sm text-muted-foreground">
                            {t('dashboard:no_active_scans')}
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {activeJobs.map((job: Job) => {
                                const pct = Math.round(clamp(job.progress ?? 0) * 100);
                                const jobKind =
                                    (job.kind as any) === 'manga-scan' ||
                                    (job.kind as any) === 'mangaScan'
                                        ? t('dashboard:manga_scan')
                                        : t('dashboard:full_scan_library');

                                return (
                                    <li key={job.id} className="card p-4 gap-3 settings-card-bg">
                                        <div className="flex items-center justify-between">
                                            <div className="font-medium">
                                                {jobKind}
                                                {(job as any).mangaId != null && (
                                                    <>
                                                        {' '}
                                                        #{(job as any).mangaId}
                                                        {(job as any).mangaTitle
                                                            ? ` (${(job as any).mangaTitle})`
                                                            : ''}
                                                    </>
                                                )}
                                            </div>
                                            <code className="text-xs bg-black/5 px-2 py-1 rounded">
                                                {t('dashboard:job_id', { id: job.id })}
                                            </code>
                                        </div>

                                        <div className="flex items-center gap-2 text-sm mb-2">
                                            <span className="px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                                {t(`dashboard:jobstatus_${job.status}`)}
                                            </span>
                                            <span className="text-muted-foreground">
                                                {t('dashboard:phase')}:
                                            </span>
                                            <span className="font-medium">
                                                {t(`dashboard:phase_${job.phase}`)}
                                            </span>
                                        </div>

                                        <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-primary transition-all rounded-md"
                                                style={{ width: `${pct}%` }}
                                                aria-valuenow={pct}
                                                aria-valuemin={0}
                                                aria-valuemax={100}
                                            />
                                        </div>

                                        <div className="text-xs text-muted-foreground mt-1">
                                            {pct}%{' '}
                                            {typeof job.scannedManga === 'number' &&
                                                typeof job.totalManga === 'number' && (
                                                    <Trans
                                                        i18nKey="dashboard:scanned_mangas_status"
                                                        values={{
                                                            scanned: job.scannedManga,
                                                            total: job.totalManga,
                                                        }}
                                                    />
                                                )}{' '}
                                            {typeof job.scannedChapters === 'number' && (
                                                <Trans
                                                    i18nKey="dashboard:scanned_chapters_status"
                                                    values={{
                                                        scanned: job.scannedChapters,
                                                    }}
                                                />
                                            )}{' '}
                                            {typeof job.savedChapters === 'number' &&
                                                typeof job.totalChapters === 'number' && (
                                                    <Trans
                                                        i18nKey="dashboard:saved_status"
                                                        values={{
                                                            saved: job.savedChapters,
                                                            total: job.totalChapters,
                                                        }}
                                                    />
                                                )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>

                <div className="card p-4 gap-3 settings-card-bg">
                    <div className="flex items-center justify-between">
                        <div className="font-medium">{t('dashboard:recent_scans')}</div>
                    </div>

                    {recentJobs.length === 0 ? (
                        <div className="text-sm text-muted-foreground">
                            {t('dashboard:no_recent_scans')}
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {recentJobs.map((job: Job) => {
                                const pct = Math.round(clamp(job.progress ?? 0) * 100);
                                const jobKind =
                                    job.kind === 'mangaScan'
                                        ? t('dashboard:manga_scan')
                                        : t('dashboard:full_scan_library');

                                return (
                                    <li key={job.id} className="card p-4 gap-3 settings-card-bg">
                                        <div className="flex items-center justify-between">
                                            <div className="font-medium">
                                                {jobKind}
                                                {(job as any).mangaId != null && (
                                                    <>
                                                        {' '}
                                                        #{(job as any).mangaId}
                                                        {(job as any).mangaTitle
                                                            ? ` (${(job as any).mangaTitle})`
                                                            : ''}
                                                    </>
                                                )}
                                            </div>
                                            <span className="badge">
                                                {t(`dashboard:jobstatus_${job.status}`)}
                                            </span>
                                        </div>

                                        <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-primary transition-all rounded-md"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>

                                        {job.error && job.status === 'failed' && (
                                            <div className="mt-2 text-xs text-red-700">
                                                {t('common:error')}: {job.error}
                                            </div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>

            {/* Errors fetching list */}
            {jobsError && (
                <div className="mt-3 text-sm text-destructive">{(jobsError as Error).message}</div>
            )}

            <p className="text-xs text-gray-500 mt-3">{t('dashboard:only_one_scan')}</p>
        </section>
    );
};

export default ScanManagementSection;
