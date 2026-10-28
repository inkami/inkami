import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronUp, CircleAlert, Pencil, Plus, Trash2 } from 'lucide-react';
import type { CustomRowConfig, HomeRow } from '@inkami/shared/interfaces/HomeAttributes';
import { useHomeLayout, useHomeRowTitle, useSaveHomeLayout } from '@/hooks/useHomeLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ErrorState, LoadingState } from '@/components/common/StateViews';
import {
    SettingsCard,
    SettingsHeader,
    SettingsRow,
} from '@/components/pages/settings/SettingsCard';
import { CustomRowDialog, NEW_CUSTOM_ROW } from './CustomRowDialog';

function customRowSummary(t: (key: string) => string, config: CustomRowConfig) {
    const parts = [
        config.tags?.join(', '),
        config.type && t(`common:series_type_${config.type}`),
        config.status && t(`main:filter_status_${config.status}`),
        config.contentRating && t(`main:filter_content_rating_${config.contentRating}`),
        config.author,
        config.language,
        config.unreadOnly && t('main:unread_only'),
        config.sortBy === 'random' && t('main:sort_random'),
    ].filter(Boolean);
    return parts.length ? parts.join(' · ') : t('dashboard:home_row_custom');
}

const newCustomRowId = () =>
    `custom:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

function rowDescription(t: (key: string) => string, row: HomeRow) {
    switch (row.kind) {
        case 'custom':
            return row.custom ? customRowSummary(t, row.custom) : '';
        case 'type':
            return t('dashboard:home_row_type');
        case 'shelf':
            return t('dashboard:home_row_shelf');
        case 'discover':
            return t('dashboard:home_row_discover');
        default:
            return t(`dashboard:home_row_${row.kind}`);
    }
}

function HomeRowsForm({ rows }: { rows: HomeRow[] }) {
    const { t } = useTranslation(['dashboard', 'main', 'common']);
    const [editing, setEditing] = useState<{ id: string | null; config: CustomRowConfig }>();
    const [dialogOpen, setDialogOpen] = useState(false);
    const edit = (id: string | null, config: CustomRowConfig) => {
        setEditing({ id, config });
        setDialogOpen(true);
    };
    const rowTitle = useHomeRowTitle();
    const saveLayout = useSaveHomeLayout();
    const [error, setError] = useState<string | null>(null);

    const movable = rows.filter((row) => row.kind !== 'discover');
    const discover = rows.find((row) => row.kind === 'discover');

    const save = (next: HomeRow[]) => {
        setError(null);
        saveLayout(discover ? [...next, discover] : next).catch((err: unknown) =>
            setError(err instanceof Error ? err.message : String(err))
        );
    };
    const move = (index: number, by: number) => {
        const next = [...movable];
        const [row] = next.splice(index, 1);
        next.splice(index + by, 0, row);
        save(next);
    };
    const toggle = (row: HomeRow, enabled: boolean) => {
        if (row.kind === 'discover') {
            setError(null);
            saveLayout([...movable, { ...row, enabled }]).catch((err: unknown) =>
                setError(err instanceof Error ? err.message : String(err))
            );
        } else {
            save(movable.map((r) => (r.id === row.id ? { ...r, enabled } : r)));
        }
    };

    const saveCustom = (config: CustomRowConfig) => {
        if (!editing) return;
        if (editing.id === null) {
            save([
                { id: newCustomRowId(), kind: 'custom', enabled: true, custom: config },
                ...movable,
            ]);
        } else {
            save(movable.map((r) => (r.id === editing.id ? { ...r, custom: config } : r)));
        }
        setDialogOpen(false);
    };
    const remove = (row: HomeRow) => save(movable.filter((r) => r.id !== row.id));

    const renderRow = (row: HomeRow, index?: number) => (
        <SettingsRow
            key={row.id}
            htmlFor={`home-row-${row.id}`}
            label={rowTitle(row)}
            description={rowDescription(t, row)}
        >
            {row.kind === 'custom' && row.custom && (
                <>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        onClick={() => edit(row.id, row.custom!)}
                        aria-label={t('dashboard:custom_row_edit')}
                        title={t('dashboard:custom_row_edit')}
                    >
                        <Pencil />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        onClick={() => remove(row)}
                        aria-label={t('dashboard:delete')}
                        title={t('dashboard:delete')}
                    >
                        <Trash2 />
                    </Button>
                </>
            )}
            {index !== undefined && (
                <>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                        aria-label={t('dashboard:move_up')}
                        title={t('dashboard:move_up')}
                    >
                        <ChevronUp />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-full"
                        disabled={index === movable.length - 1}
                        onClick={() => move(index, 1)}
                        aria-label={t('dashboard:move_down')}
                        title={t('dashboard:move_down')}
                    >
                        <ChevronDown />
                    </Button>
                </>
            )}
            <Switch
                id={`home-row-${row.id}`}
                checked={row.enabled}
                onCheckedChange={(enabled) => toggle(row, enabled)}
            />
        </SettingsRow>
    );

    return (
        <>
            {error && (
                <Alert variant="error">
                    <CircleAlert />
                    <AlertDescription>
                        {t('dashboard:error_while_saving')} {error}
                    </AlertDescription>
                </Alert>
            )}
            <SettingsCard
                title={t('dashboard:home_rows')}
                action={
                    <Button
                        size="sm"
                        variant="outline"
                        className="rounded-full"
                        onClick={() => edit(null, NEW_CUSTOM_ROW)}
                    >
                        <Plus />
                        {t('dashboard:custom_row_add')}
                    </Button>
                }
            >
                <div>
                    {movable.map((row, index) => renderRow(row, index))}
                    {discover && renderRow(discover)}
                </div>
            </SettingsCard>
            <CustomRowDialog
                open={dialogOpen}
                initial={editing?.config ?? NEW_CUSTOM_ROW}
                isNew={editing?.id === null}
                onOpenChange={setDialogOpen}
                onSave={saveCustom}
            />
        </>
    );
}

export function HomeSection() {
    const { t } = useTranslation(['dashboard']);
    const { data, isLoading, error } = useHomeLayout();

    return (
        <>
            <SettingsHeader
                title={t('dashboard:section_home')}
                description={t('dashboard:home_settings_description')}
            />
            {isLoading ? (
                <LoadingState />
            ) : error || !data ? (
                <ErrorState error={error ?? 'Not found'} />
            ) : (
                <HomeRowsForm rows={data.rows} />
            )}
        </>
    );
}
