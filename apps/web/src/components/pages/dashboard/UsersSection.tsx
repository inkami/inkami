import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trans, useTranslation } from 'react-i18next';
import { CircleAlert, Pencil, ShieldCheck, Trash2, UserPlus, Users } from 'lucide-react';
import { ContentRatings, type ContentRating } from '@inkami/shared/interfaces/SeriesAttributes';
import type { ShelfAttributes } from '@inkami/shared/interfaces/ShelfAttributes';
import type { SanitizedUserAttributes, UserRole } from '@inkami/shared/interfaces/UserAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useProfilePictureUrl } from '@/hooks/useProfilePicture';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { toastManager } from '@/components/ui/toast';
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews';
import { ConfirmActionDialog } from '@/components/pages/settings/ConfirmActionDialog';
import { SettingsCard, SettingsHeader } from '@/components/pages/settings/SettingsCard';

const KEY = ['users'];
const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;
const MIN_PASSWORD_LENGTH = 3;

interface UserForm {
    username: string;
    password: string;
    role: UserRole;
    max_content_rating: ContentRating;
    shelf_ids: number[];
}

function formFor(user: SanitizedUserAttributes | null, shelves: ShelfAttributes[]): UserForm {
    if (user) {
        return {
            username: user.username,
            password: '',
            role: user.role,
            max_content_rating: user.max_content_rating,
            shelf_ids: user.shelf_ids ?? [],
        };
    }
    return {
        username: '',
        password: '',
        role: 'user',
        max_content_rating: 'safe',
        shelf_ids: shelves.filter((s) => s.is_default).map((s) => s.id),
    };
}

function LabeledSelect<T extends string>({
    label,
    value,
    onChange,
    items,
    disabled,
    description,
}: {
    label: string;
    value: T;
    onChange: (value: T) => void;
    items: { label: string; value: T }[];
    disabled?: boolean;
    description?: string;
}) {
    return (
        <Field disabled={disabled}>
            <FieldLabel>{label}</FieldLabel>
            <Select
                items={items}
                value={value}
                onValueChange={(v) => v != null && onChange(v as T)}
                disabled={disabled}
            >
                <SelectTrigger className="w-full">
                    <SelectValue />
                </SelectTrigger>
                <SelectPopup>
                    {items.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                            {item.label}
                        </SelectItem>
                    ))}
                </SelectPopup>
            </Select>
            {description && <FieldDescription>{description}</FieldDescription>}
        </Field>
    );
}

function UserDialog({
    open,
    onOpenChange,
    user,
    shelves,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    user: SanitizedUserAttributes | null;
    shelves: ShelfAttributes[];
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const [form, setForm] = useState<UserForm>(() => formFor(user, shelves));
    const [validationError, setValidationError] = useState<string | null>(null);
    const set = <K extends keyof UserForm>(key: K, value: UserForm[K]) =>
        setForm((f) => ({ ...f, [key]: value }));

    const isAdmin = form.role === 'admin';

    const save = useMutation({
        mutationFn: async () => {
            const body = {
                username: form.username.trim(),
                role: form.role,
                max_content_rating: form.max_content_rating,
                shelf_ids: form.shelf_ids,
            };
            if (!user) {
                await api.post('/api/v1/users', { ...body, password: form.password });
                return;
            }
            await api.patch(`/api/v1/users/${user.id}`, body);
            if (form.password) {
                await api.patch(`/api/v1/users/${user.id}/password`, {
                    new_password: form.password,
                });
            }
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: KEY });
            void queryClient.invalidateQueries({ queryKey: ['me'] });
            onOpenChange(false);
        },
    });

    const submit = () => {
        const username = form.username.trim();
        if (!USERNAME_PATTERN.test(username))
            return setValidationError(t('dashboard:username_rules'));
        if ((!user || form.password) && form.password.length < MIN_PASSWORD_LENGTH) {
            return setValidationError(t('dashboard:password_min_length'));
        }
        setValidationError(null);
        save.mutate();
    };

    const error = validationError ?? save.error?.message;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-md">
                <Form
                    className="contents"
                    onSubmit={(e) => {
                        e.preventDefault();
                        submit();
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>
                            {user ? t('dashboard:edit_user') : t('dashboard:add_user')}
                        </DialogTitle>
                        <DialogDescription>
                            {user
                                ? t('dashboard:edit_user_description', { username: user.username })
                                : t('dashboard:add_user_description')}
                        </DialogDescription>
                    </DialogHeader>
                    <DialogPanel className="flex flex-col gap-4">
                        {error && (
                            <Alert variant="error">
                                <CircleAlert />
                                <AlertDescription>{error}</AlertDescription>
                            </Alert>
                        )}
                        <Field>
                            <FieldLabel>{t('dashboard:username')}</FieldLabel>
                            <Input
                                value={form.username}
                                onChange={(e) => set('username', e.target.value)}
                                autoComplete="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                autoFocus={!user}
                                required
                            />
                        </Field>
                        <Field>
                            <FieldLabel>
                                {user ? t('dashboard:new_password') : t('dashboard:password')}
                            </FieldLabel>
                            <Input
                                type="password"
                                value={form.password}
                                onChange={(e) => set('password', e.target.value)}
                                autoComplete="new-password"
                                required={!user}
                            />
                            {user && (
                                <FieldDescription>
                                    {t('dashboard:new_password_optional')}
                                </FieldDescription>
                            )}
                        </Field>
                        <LabeledSelect
                            label={t('dashboard:role')}
                            value={form.role}
                            onChange={(role) => set('role', role)}
                            items={[
                                { value: 'user', label: t('common:role_user') },
                                { value: 'admin', label: t('common:role_admin') },
                            ]}
                        />
                        <LabeledSelect
                            label={t('dashboard:max_content_rating')}
                            value={form.max_content_rating}
                            onChange={(rating) => set('max_content_rating', rating)}
                            items={ContentRatings.map((rating) => ({
                                value: rating,
                                label: t(`common:content_rating_${rating}`),
                            }))}
                            disabled={isAdmin}
                            description={
                                isAdmin
                                    ? t('dashboard:max_content_rating_admin_tooltip')
                                    : undefined
                            }
                        />
                        <fieldset className="flex flex-col gap-2" disabled={isAdmin}>
                            <legend className="mb-2 font-medium text-sm">
                                {t('dashboard:section_shelves')}
                            </legend>
                            {shelves.length === 0 ? (
                                <p className="text-muted-foreground text-sm">
                                    {t('dashboard:no_shelves')}
                                </p>
                            ) : (
                                shelves.map((shelf) => (
                                    <label
                                        key={shelf.id}
                                        className="flex items-center gap-2.5 text-sm has-disabled:opacity-64"
                                    >
                                        <Checkbox
                                            checked={isAdmin || form.shelf_ids.includes(shelf.id)}
                                            disabled={isAdmin}
                                            onCheckedChange={(checked) =>
                                                set(
                                                    'shelf_ids',
                                                    checked
                                                        ? [...form.shelf_ids, shelf.id]
                                                        : form.shelf_ids.filter(
                                                              (id) => id !== shelf.id
                                                          )
                                                )
                                            }
                                        />
                                        {shelf.name}
                                    </label>
                                ))
                            )}
                            {isAdmin && (
                                <p className="text-muted-foreground text-xs">
                                    {t('dashboard:shelves_admin_tooltip')}
                                </p>
                            )}
                        </fieldset>
                    </DialogPanel>
                    <DialogFooter>
                        <DialogClose render={<Button variant="ghost" />}>
                            {t('common:cancel')}
                        </DialogClose>
                        <Button type="submit" loading={save.isPending}>
                            {user ? t('common:save_changes') : t('dashboard:add_user')}
                        </Button>
                    </DialogFooter>
                </Form>
            </DialogPopup>
        </Dialog>
    );
}

function UserRow({
    user,
    isSelf,
    shelfNames,
    onEdit,
    onDelete,
}: {
    user: SanitizedUserAttributes;
    isSelf: boolean;
    shelfNames: Map<number, string>;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const avatarUrl = useProfilePictureUrl(user.id);
    const isAdmin = user.role === 'admin';

    const shelves = isAdmin
        ? t('dashboard:all_shelves')
        : (user.shelf_ids ?? [])
              .map((id) => shelfNames.get(id))
              .filter(Boolean)
              .join(', ') || t('dashboard:no_shelf_access');

    return (
        <li className="flex items-center gap-3 py-3">
            <Avatar className="size-10 shrink-0">
                <AvatarImage src={avatarUrl} alt="" />
                <AvatarFallback>{user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{user.username}</span>
                    {isSelf && (
                        <Badge variant="outline" size="sm">
                            {t('dashboard:you')}
                        </Badge>
                    )}
                    {isAdmin && (
                        <Badge variant="info" size="sm">
                            {t('common:role_admin')}
                        </Badge>
                    )}
                    {user.totp_enabled && (
                        <Badge variant="success" size="sm" title={t('dashboard:2fa')}>
                            <ShieldCheck />
                            2FA
                        </Badge>
                    )}
                </span>
                <span className="truncate text-muted-foreground text-xs" title={shelves}>
                    {!isAdmin && `${t(`common:content_rating_${user.max_content_rating}`)} · `}
                    {shelves}
                </span>
            </div>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground"
                aria-label={t('dashboard:edit_user')}
                onClick={onEdit}
            >
                <Pencil />
            </Button>
            <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground hover:text-destructive-foreground"
                aria-label={t('dashboard:delete_user')}
                disabled={isSelf}
                onClick={onDelete}
            >
                <Trash2 />
            </Button>
        </li>
    );
}

export function UsersSection() {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();
    const { data: currentUser } = useCurrentUser();
    const [dialog, setDialog] = useState<{ user: SanitizedUserAttributes | null; key: number }>();
    const [dialogOpen, setDialogOpen] = useState(false);
    const openDialog = (user: SanitizedUserAttributes | null) => {
        setDialog({ user, key: Date.now() });
        setDialogOpen(true);
    };
    const [pendingDelete, setPendingDelete] = useState<SanitizedUserAttributes | null>(null);

    const {
        data: users,
        isLoading,
        error,
    } = useApiQuery<SanitizedUserAttributes[]>(KEY, '/api/v1/users');
    const { data: shelves = [], isLoading: shelvesLoading } = useApiQuery<ShelfAttributes[]>(
        ['shelves'],
        '/api/v1/shelves'
    );
    const shelfNames = new Map(shelves.map((s) => [s.id, s.name]));

    const remove = useMutation({
        mutationFn: (id: number) => api.delete(`/api/v1/users/${id}`),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
        onError: (err) =>
            toastManager.add({ type: 'error', title: t('common:error'), description: err.message }),
    });

    const sorted = users
        ? [...users].sort(
              (a, b) =>
                  Number(b.role === 'admin') - Number(a.role === 'admin') ||
                  a.username.localeCompare(b.username)
          )
        : [];

    return (
        <>
            <div className="flex flex-wrap items-end justify-between gap-4">
                <SettingsHeader
                    title={t('dashboard:section_users')}
                    description={t('dashboard:users_description')}
                />
                <Button
                    className="rounded-full"
                    disabled={shelvesLoading}
                    onClick={() => openDialog(null)}
                >
                    <UserPlus />
                    {t('dashboard:add_user')}
                </Button>
            </div>

            {isLoading ? (
                <LoadingState />
            ) : error || !users ? (
                <ErrorState error={error ?? t('dashboard:error_loading_users')} />
            ) : users.length === 0 ? (
                <EmptyState title={t('dashboard:no_users_yet')} icon={<Users />} />
            ) : (
                <SettingsCard>
                    <ul className="-my-3 divide-y">
                        {sorted.map((user) => (
                            <UserRow
                                key={user.id}
                                user={user}
                                isSelf={user.id === currentUser?.id}
                                shelfNames={shelfNames}
                                onEdit={() => openDialog(user)}
                                onDelete={() => setPendingDelete(user)}
                            />
                        ))}
                    </ul>
                </SettingsCard>
            )}

            {dialog && (
                <UserDialog
                    key={dialog.key}
                    open={dialogOpen}
                    onOpenChange={setDialogOpen}
                    user={dialog.user}
                    shelves={shelves}
                />
            )}
            <ConfirmActionDialog
                open={!!pendingDelete}
                onOpenChange={(open) => !open && setPendingDelete(null)}
                title={t('dashboard:delete_user')}
                description={
                    <Trans
                        i18nKey="dashboard:are_you_sure_to_delete_user"
                        values={{ username: pendingDelete?.username }}
                        components={{ bold: <span className="font-semibold text-foreground" /> }}
                    />
                }
                confirmLabel={t('common:confirm_delete')}
                onConfirm={() => pendingDelete && remove.mutate(pendingDelete.id)}
            />
        </>
    );
}
