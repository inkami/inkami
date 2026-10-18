import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import {
    CircleAlert,
    CircleCheck,
    Construction,
    Eye,
    EyeOff,
    IdCard,
    ImageUp,
    Pen,
    RefreshCcw,
    ShieldUser,
    User,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { UserSettings } from '@inkami/shared/interfaces/UserSettingsAttributes';
import { useApiQuery } from '@/hooks/rq';
import { useCurrentUser, type CurrentUser } from '@/hooks/useCurrentUser';
import useDeveloperMode from '@/hooks/useDeveloperMode';
import { useBumpProfilePicture, useProfilePictureUrl } from '@/hooks/useProfilePicture';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { toastManager } from '@/components/ui/toast';
import { ConfirmActionDialog } from './ConfirmActionDialog';
import { SettingsCard, SettingsHeader, SettingsRow } from './SettingsCard';
import { SaveIndicator, useSettingSaver } from './useSettingSaver';
import { TwoFactorCard } from './TwoFactorCard';

function ProfilePictureDialog({
    user,
    open,
    onOpenChange,
}: {
    user: CurrentUser;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const bump = useBumpProfilePicture();
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!file) return;
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const reset = () => {
        setFile(null);
        setPreview(null);
        setError(null);
    };

    const upload = useMutation({
        mutationFn: (picture: File) => {
            const form = new FormData();
            form.append('profile_picture', picture);
            return api.upload(`/api/v1/users/${user.id}/profile-picture`, 'POST', form);
        },
        onSuccess: () => {
            bump();
            onOpenChange(false);
            reset();
        },
        onError: (err: Error) => setError(err.message),
    });

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                if (!next) reset();
                onOpenChange(next);
            }}
        >
            <DialogPopup className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{t('dashboard:edit_profile_picture')}</DialogTitle>
                </DialogHeader>
                <DialogPanel className="flex flex-col items-center gap-4">
                    {error && (
                        <Alert variant="error" className="w-full">
                            <CircleAlert />
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    <label className="group relative flex size-36 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed bg-muted/50 outline-none transition-colors hover:border-ring has-focus-visible:ring-2 has-focus-visible:ring-ring">
                        {preview ? (
                            <img src={preview} alt="" className="size-full object-cover" />
                        ) : (
                            <span className="flex flex-col items-center gap-1.5 text-muted-foreground text-xs">
                                <ImageUp className="size-6" />
                                {t('dashboard:choose_image')}
                            </span>
                        )}
                        <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                                const picked = e.target.files?.[0];
                                if (!picked) return;
                                if (!picked.type.startsWith('image/')) {
                                    setError(t('dashboard:only_images_allowed'));
                                    return;
                                }
                                setError(null);
                                setFile(picked);
                            }}
                        />
                    </label>
                </DialogPanel>
                <DialogFooter>
                    <DialogClose render={<Button variant="ghost" />}>
                        {t('common:cancel')}
                    </DialogClose>
                    <Button
                        disabled={!file}
                        loading={upload.isPending}
                        onClick={() => file && upload.mutate(file)}
                    >
                        {t('common:save')}
                    </Button>
                </DialogFooter>
            </DialogPopup>
        </Dialog>
    );
}

function ProfileCard({ user }: { user: CurrentUser }) {
    const { t } = useTranslation(['dashboard', 'common']);
    const avatarUrl = useProfilePictureUrl(user.id);
    const [editOpen, setEditOpen] = useState(false);

    return (
        <SettingsCard>
            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="group relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    aria-label={t('dashboard:edit_profile_picture')}
                >
                    <Avatar className="size-16">
                        <AvatarImage src={avatarUrl} alt="" />
                        <AvatarFallback className="text-lg">
                            {user.username.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <span className="absolute -inset-e-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border bg-background shadow-sm transition-transform group-hover:scale-110">
                        <Pen className="size-3" />
                    </span>
                </button>
                <div className="flex min-w-0 flex-col gap-1">
                    <span className="truncate font-bold text-xl tracking-tight">
                        {user.username}
                    </span>
                    <div className="flex flex-wrap gap-1.5 text-xs [&_svg]:size-3.5">
                        <span
                            className="inline-flex h-6 items-center gap-1.5 rounded-full bg-secondary px-2.5 font-medium"
                            title={t('common:role')}
                        >
                            {user.role === 'admin' ? <ShieldUser /> : <User />}
                            {t(`common:role_${user.role}`)}
                        </span>
                        <span
                            className="inline-flex h-6 items-center gap-1.5 rounded-full bg-secondary px-2.5 font-medium tabular-nums"
                            title={t('common:id')}
                        >
                            <IdCard />
                            {user.id}
                        </span>
                    </div>
                </div>
            </div>
            <ProfilePictureDialog user={user} open={editOpen} onOpenChange={setEditOpen} />
        </SettingsCard>
    );
}

function PasswordCard({ user }: { user: CurrentUser }) {
    const { t } = useTranslation(['dashboard']);
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState(false);

    const change = useMutation({
        mutationFn: () =>
            api.patch(`/api/v1/users/${user.id}/password`, {
                old_password: current,
                new_password: next,
            }),
        onSuccess: () => {
            setCurrent('');
            setNext('');
            setConfirm('');
            setError(null);
            setDone(true);
        },
        onError: (err: Error) => setError(err.message),
    });

    return (
        <SettingsCard
            title={t('dashboard:password_reset')}
            description={t('dashboard:password_reset_description')}
            className="h-full"
        >
            <Form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                    e.preventDefault();
                    setDone(false);
                    if (next !== confirm) {
                        setError(t('dashboard:new_passwords_no_match'));
                        return;
                    }
                    change.mutate();
                }}
            >
                {done && (
                    <Alert variant="success">
                        <CircleCheck />
                        <AlertDescription>{t('dashboard:pwd_changed_success')}</AlertDescription>
                    </Alert>
                )}
                {error && (
                    <Alert variant="error">
                        <CircleAlert />
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}
                <Field>
                    <FieldLabel>{t('dashboard:current_password')}</FieldLabel>
                    <Input
                        type="password"
                        autoComplete="current-password"
                        value={current}
                        onChange={(e) => setCurrent(e.target.value)}
                        required
                    />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                        <FieldLabel>{t('dashboard:new_password')}</FieldLabel>
                        <Input
                            type="password"
                            autoComplete="new-password"
                            value={next}
                            onChange={(e) => setNext(e.target.value)}
                            required
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('dashboard:confirm_new_password')}</FieldLabel>
                        <Input
                            type="password"
                            autoComplete="new-password"
                            value={confirm}
                            onChange={(e) => setConfirm(e.target.value)}
                            required
                        />
                    </Field>
                </div>
                <Button type="submit" className="self-end rounded-full" loading={change.isPending}>
                    {t('dashboard:change_password')}
                </Button>
            </Form>
        </SettingsCard>
    );
}

function OpdsPasswordCard() {
    const { t } = useTranslation(['dashboard']);
    const queryClient = useQueryClient();
    const [revealed, setRevealed] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    const { data, isLoading, error } = useApiQuery<{ opds_password: string }>(
        ['user_opds_password'],
        '/api/v1/users/me/opds-password'
    );

    const reset = useMutation({
        mutationFn: () =>
            api.post<{ opds_password: string }>('/api/v1/users/me/opds-password/reset'),
        onSuccess: (fresh) => {
            queryClient.setQueryData(['user_opds_password'], fresh);
            setRevealed(true);
        },
        onError: (err: Error) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    return (
        <SettingsCard
            title={t('dashboard:opds_password')}
            description={
                <Trans
                    i18nKey="dashboard:opds_password_description"
                    components={{
                        linka: (
                            <a
                                href="https://inkami.org/docs/opds"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-medium text-foreground underline underline-offset-2"
                            />
                        ),
                    }}
                />
            }
        >
            {isLoading ? (
                <Skeleton className="h-9 w-full rounded-full" />
            ) : error ? (
                <Alert variant="error">
                    <CircleAlert />
                    <AlertDescription>
                        {t('dashboard:failed_to_load_opds_password')}
                    </AlertDescription>
                </Alert>
            ) : (
                <div className="flex items-center gap-1.5">
                    <Input
                        type={revealed ? 'text' : 'password'}
                        readOnly
                        value={data?.opds_password ?? ''}
                        className="flex-1 font-mono"
                        onFocus={(e) => e.currentTarget.select()}
                        aria-label={t('dashboard:opds_password')}
                    />
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full"
                        onClick={() => setRevealed((r) => !r)}
                        aria-label={
                            revealed ? t('dashboard:hide_password') : t('dashboard:show_password')
                        }
                    >
                        {revealed ? <EyeOff /> : <Eye />}
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="rounded-full"
                        loading={reset.isPending}
                        onClick={() => setConfirmOpen(true)}
                        aria-label={t('dashboard:reset_opds_password')}
                    >
                        <RefreshCcw />
                    </Button>
                </div>
            )}
            <ConfirmActionDialog
                open={confirmOpen}
                onOpenChange={setConfirmOpen}
                title={t('dashboard:reset_opds_password')}
                description={t('dashboard:reset_opds_password_confirmation')}
                confirmLabel={t('dashboard:reset_opds_password')}
                onConfirm={() => reset.mutate()}
            />
        </SettingsCard>
    );
}

function CoverBlurCard() {
    const { t } = useTranslation(['dashboard']);
    const { data } = useApiQuery<UserSettings>(['usersettings'], '/api/v1/usersettings');
    const { save, states } = useSettingSaver<UserSettings>('/api/v1/usersettings', [
        'usersettings',
    ]);

    return (
        <SettingsCard>
            <SettingsRow
                htmlFor="blur-pornographic-covers"
                label={
                    <>
                        <EyeOff className="size-4 text-muted-foreground" />
                        {t('dashboard:blur_pornographic_covers')}
                    </>
                }
                description={t('dashboard:blur_pornographic_covers_description')}
                status={<SaveIndicator state={states.blurPornographicCovers} />}
            >
                <Switch
                    id="blur-pornographic-covers"
                    checked={data?.blurPornographicCovers ?? false}
                    disabled={!data}
                    onCheckedChange={(v) => void save('blurPornographicCovers', v)}
                />
            </SettingsRow>
        </SettingsCard>
    );
}

function DeveloperModeCard() {
    const { t } = useTranslation(['dashboard']);
    const [enabled, , setEnabled] = useDeveloperMode();

    return (
        <SettingsCard>
            <SettingsRow
                htmlFor="developer-mode"
                label={
                    <>
                        <Construction className="size-4 text-muted-foreground" />
                        {t('dashboard:developer_mode')}
                    </>
                }
                description={t('dashboard:developer_mode_description')}
            >
                <Switch id="developer-mode" checked={enabled} onCheckedChange={setEnabled} />
            </SettingsRow>
        </SettingsCard>
    );
}

export function AccountSection() {
    const { t } = useTranslation(['dashboard']);
    const { data: user } = useCurrentUser();
    if (!user) return null;

    return (
        <>
            <SettingsHeader title={t('dashboard:section_general')} />
            <ProfileCard user={user} />
            <div className="grid items-start gap-6 lg:grid-cols-2">
                <PasswordCard user={user} />
                <div className="flex flex-col gap-6">
                    <TwoFactorCard />
                    <OpdsPasswordCard />
                </div>
            </div>
            <CoverBlurCard />
            <DeveloperModeCard />
        </>
    );
}
