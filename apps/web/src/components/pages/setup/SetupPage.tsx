import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    CircleAlert,
    Library,
    PartyPopper,
    Play,
    Radar,
    RotateCw,
    Settings2,
    Users,
} from 'lucide-react';
import type { Job, JobStatus } from '@inkami/shared/interfaces/Jobs';
import type { ShelfAttributes } from '@inkami/shared/interfaces/ShelfAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useApiQuery } from '@/hooks/rq';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useCompleteSetup } from '@/hooks/useSetupStatus';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { toastManager } from '@/components/ui/toast';
import { LoadingState } from '@/components/common/StateViews';
import { ServerLogo } from '@/components/pages/auth/AuthCard';
import { ShelvesSection } from '@/components/pages/dashboard/ShelvesSection';
import { ActiveJob } from '@/components/pages/dashboard/ScansSection';
import { MangaBakaNotice } from '@/components/pages/dashboard/MangaBakaNotice';

const STEPS = ['welcome', 'shelves', 'scan', 'done'] as const;
type Step = (typeof STEPS)[number];

const RUNNING: JobStatus[] = ['queued', 'running'];

function StepIndicator({ current }: { current: Step }) {
    const { t } = useTranslation(['setup']);
    const index = STEPS.indexOf(current);

    return (
        <ol className="flex items-center gap-2" aria-label={t('setup:steps_label')}>
            {STEPS.map((step, i) => (
                <li
                    key={step}
                    aria-current={i === index ? 'step' : undefined}
                    className="flex flex-1 flex-col gap-1.5"
                >
                    <span
                        className={cn(
                            'h-1 rounded-full bg-muted transition-colors',
                            i <= index && 'bg-primary'
                        )}
                    />
                    <span
                        className={cn(
                            'hidden text-muted-foreground text-xs sm:block',
                            i === index && 'font-medium text-foreground'
                        )}
                    >
                        {t(`setup:step_${step}`)}
                    </span>
                </li>
            ))}
        </ol>
    );
}

function StepHeader({
    icon,
    title,
    description,
}: {
    icon: ReactNode;
    title: string;
    description: string;
}) {
    return (
        <div className="flex flex-col items-center gap-4 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl border bg-card shadow-lg shadow-black/5 dark:shadow-black/30 [&_svg]:size-7 [&_svg]:text-primary">
                {icon}
            </div>
            <div className="flex flex-col gap-1.5">
                <h1 className="font-semibold text-2xl tracking-tight">{title}</h1>
                <p className="text-balance text-muted-foreground text-sm">{description}</p>
            </div>
        </div>
    );
}

function Bullet({
    icon,
    title,
    children,
}: {
    icon: ReactNode;
    title: string;
    children: ReactNode;
}) {
    return (
        <li className="flex gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary [&_svg]:size-4 [&_svg]:text-muted-foreground">
                {icon}
            </span>
            <div className="flex flex-col gap-0.5">
                <span className="font-medium text-sm">{title}</span>
                <span className="text-muted-foreground text-sm">{children}</span>
            </div>
        </li>
    );
}

function WelcomeStep() {
    const { t } = useTranslation(['setup']);

    return (
        <ul className="flex flex-col gap-4">
            <Bullet icon={<Library />} title={t('setup:welcome_shelves_title')}>
                {t('setup:welcome_shelves_text')}
            </Bullet>
            <Bullet icon={<Radar />} title={t('setup:welcome_scan_title')}>
                {t('setup:welcome_scan_text')}
            </Bullet>
            <Bullet icon={<PartyPopper />} title={t('setup:welcome_read_title')}>
                {t('setup:welcome_read_text')}
            </Bullet>
        </ul>
    );
}

function ScanStep(props: { job: Job | undefined; seriesCount: number }) {
    return (
        <>
            <MangaBakaNotice />
            <ScanStepContent {...props} />
        </>
    );
}

function ScanStepContent({ job, seriesCount }: { job: Job | undefined; seriesCount: number }) {
    const { t } = useTranslation(['setup', 'common']);
    const queryClient = useQueryClient();

    const start = useMutation({
        mutationFn: () => api.post('/api/v1/scans/fullscan'),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ['scan-jobs'] }),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    if (job && RUNNING.includes(job.status)) {
        return (
            <div className="flex flex-col gap-3">
                <ul>
                    <ActiveJob job={job} />
                </ul>
                <p className="text-muted-foreground text-sm">{t('setup:scan_background_hint')}</p>
            </div>
        );
    }

    if (job?.status === 'succeeded') {
        return (
            <div className="flex flex-col items-start gap-4">
                <Alert variant="success">
                    <Check />
                    <AlertDescription>
                        {t('setup:scan_succeeded', { count: seriesCount })}
                    </AlertDescription>
                </Alert>
                <Button
                    variant="outline"
                    className="rounded-full"
                    loading={start.isPending}
                    onClick={() => start.mutate()}
                >
                    <RotateCw />
                    {t('setup:scan_again')}
                </Button>
            </div>
        );
    }

    return (
        <div className="flex flex-col items-start gap-4">
            {job && (
                <Alert variant="error">
                    <CircleAlert />
                    <AlertDescription>
                        {t('setup:scan_failed')}
                        {job.error && `: ${job.error}`}
                    </AlertDescription>
                </Alert>
            )}
            <p className="text-muted-foreground text-sm">{t('setup:scan_text')}</p>
            <Button
                className="rounded-full"
                loading={start.isPending}
                onClick={() => start.mutate()}
            >
                {job ? <RotateCw /> : <Play />}
                {job ? t('setup:scan_retry') : t('setup:scan_start')}
            </Button>
        </div>
    );
}

function DoneStep() {
    const { t } = useTranslation(['setup']);

    return (
        <ul className="flex flex-col gap-4">
            <Bullet icon={<Users />} title={t('setup:done_users_title')}>
                {t('setup:done_users_text')}
            </Bullet>
            <Bullet icon={<Settings2 />} title={t('setup:done_settings_title')}>
                {t('setup:done_settings_text')}
            </Bullet>
            <Bullet icon={<Library />} title={t('setup:done_shelves_title')}>
                {t('setup:done_shelves_text')}
            </Bullet>
        </ul>
    );
}

export default function SetupPage() {
    const { t } = useTranslation(['setup', 'common']);
    useDocumentTitle(t('setup:document_title'));
    const navigate = useNavigate();
    const me = useCurrentUser();
    const [step, setStep] = useState<Step>('welcome');
    const complete = useCompleteSetup();

    const shelves = useApiQuery<ShelfAttributes[]>(['shelves'], '/api/v1/shelves', {
        enabled: me.data?.role === 'admin',
    });
    const hasFolders = !!shelves.data?.some((s) => s.folders.length > 0);

    const jobs = useApiQuery<Job[]>(['scan-jobs'], '/api/v1/scans/jobs', {
        enabled: me.data?.role === 'admin',
        refetchInterval: (q) =>
            (q.state.data as Job[] | undefined)?.some((j) => RUNNING.includes(j.status))
                ? 1200
                : false,
        staleTime: 0,
    });
    const scanJob = useMemo(
        () =>
            [...(jobs.data ?? [])]
                .filter((j) => j.kind === 'fullscan')
                .sort((a, b) => b.createdAt - a.createdAt)[0],
        [jobs.data]
    );
    const scanRunning = !!scanJob && RUNNING.includes(scanJob.status);

    // Scan jobs only count changed series, so the library size comes from the shelves.
    const queryClient = useQueryClient();
    const seriesCount =
        shelves.data?.reduce(
            (sum, s) => sum + s.folders.reduce((n, f) => n + f.seriesCount, 0),
            0
        ) ?? 0;
    useEffect(() => {
        if (scanJob?.status === 'succeeded') {
            void queryClient.invalidateQueries({ queryKey: ['shelves'] });
        }
    }, [scanJob?.status, queryClient]);

    if (me.isLoading) return <LoadingState className="min-h-dvh" />;
    if (me.data?.role !== 'admin') return <Navigate to="/" replace />;

    const index = STEPS.indexOf(step);
    const goTo = (offset: number) => setStep(STEPS[index + offset]);

    const finish = () =>
        complete.mutate(undefined, {
            onSuccess: () => navigate('/', { replace: true }),
            onError: (err) =>
                toastManager.add({
                    type: 'error',
                    title: t('common:error'),
                    description: err.message,
                }),
        });

    const header = {
        welcome: {
            icon: <ServerLogo className="size-10" />,
            title: t('setup:welcome_title', { name: me.data.username }),
            description: t('setup:welcome_description'),
        },
        shelves: {
            icon: <Library />,
            title: t('setup:shelves_title'),
            description: t('setup:shelves_description'),
        },
        scan: {
            icon: <Radar />,
            title: t('setup:scan_title'),
            description: t('setup:scan_description'),
        },
        done: {
            icon: <PartyPopper />,
            title: t('setup:done_title'),
            description: t('setup:done_description'),
        },
    }[step];

    const nextLabel =
        step === 'welcome'
            ? t('setup:get_started')
            : step === 'scan'
              ? scanRunning
                  ? t('setup:continue_in_background')
                  : scanJob?.status === 'succeeded'
                    ? t('setup:continue')
                    : t('setup:skip_scan')
              : t('setup:continue');

    return (
        <div className="flex w-full max-w-2xl flex-col gap-6">
            <StepIndicator current={step} />
            <StepHeader {...header} />

            <Card className="w-full shadow-xl shadow-black/5 dark:shadow-black/30">
                <CardPanel className="flex flex-col gap-6 p-6">
                    {step === 'welcome' && <WelcomeStep />}
                    {step === 'shelves' && (
                        <>
                            <p className="text-muted-foreground text-sm">
                                {t('setup:shelves_path_hint')}
                            </p>
                            <ShelvesSection embedded />
                        </>
                    )}
                    {step === 'scan' && <ScanStep job={scanJob} seriesCount={seriesCount} />}
                    {step === 'done' && <DoneStep />}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
                        {index > 0 ? (
                            <Button
                                variant="ghost"
                                className="rounded-full"
                                onClick={() => goTo(-1)}
                            >
                                <ArrowLeft />
                                {t('common:back')}
                            </Button>
                        ) : (
                            <span />
                        )}
                        <div className="flex flex-col items-end gap-1">
                            {step === 'done' ? (
                                <Button
                                    className="rounded-full"
                                    loading={complete.isPending}
                                    onClick={finish}
                                >
                                    {t('setup:open_library')}
                                    <ArrowRight />
                                </Button>
                            ) : (
                                <Button
                                    className="rounded-full"
                                    variant={step === 'scan' && !scanJob ? 'outline' : 'default'}
                                    disabled={step === 'shelves' && !hasFolders}
                                    onClick={() => goTo(1)}
                                >
                                    {nextLabel}
                                    <ArrowRight />
                                </Button>
                            )}
                            {step === 'shelves' && !hasFolders && (
                                <span className="text-muted-foreground text-xs">
                                    {t('setup:shelves_need_folder')}
                                </span>
                            )}
                        </div>
                    </div>
                </CardPanel>
            </Card>

            {step !== 'done' && (
                <div className="flex justify-center">
                    <Button
                        variant="link"
                        size="sm"
                        className="text-muted-foreground"
                        disabled={complete.isPending}
                        onClick={finish}
                    >
                        {t('setup:skip_setup')}
                    </Button>
                </div>
            )}
        </div>
    );
}
