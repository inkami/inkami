import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    CUSTOM_ROW_MAX_LIMIT,
    CustomRowSorts,
    type CustomRowConfig,
    type CustomRowSort,
} from '@inkami/shared/interfaces/HomeAttributes';
import {
    ContentRatings,
    SeriesStatuses,
    SeriesTypes,
} from '@inkami/shared/interfaces/SeriesAttributes';
import type { ShelfAttributes } from '@inkami/shared/interfaces/ShelfAttributes';
import { useApiQuery } from '@/hooks/rq';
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
import { Switch } from '@/components/ui/switch';
import { TagInput } from '@/components/pages/series/TagInput';

const ANY = '__any__';

const SORT_LABELS: Record<CustomRowSort, string> = {
    title: 'main:sort_title',
    created_at: 'main:sort_created_at',
    latest_book: 'main:sort_latest_book',
    bookCount: 'main:sort_book_count',
    random: 'main:sort_random',
};

export const NEW_CUSTOM_ROW: CustomRowConfig = {
    title: '',
    sortBy: 'latest_book',
    sortOrder: 'desc',
};

function OptionSelect({
    label,
    value,
    onChange,
    items,
}: {
    label: string;
    value: string | undefined;
    onChange: (value: string | undefined) => void;
    items: { label: string; value: string }[];
}) {
    return (
        <Field>
            <FieldLabel>{label}</FieldLabel>
            <Select
                items={items}
                value={value ?? ANY}
                onValueChange={(v) => onChange(v === ANY || v == null ? undefined : String(v))}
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
        </Field>
    );
}

function CustomRowForm({
    initial,
    onSave,
}: {
    initial: CustomRowConfig;
    onSave: (config: CustomRowConfig) => void;
}) {
    const { t } = useTranslation(['dashboard', 'main', 'common']);
    const [config, setConfig] = useState(initial);
    const [limit, setLimit] = useState(initial.limit ? String(initial.limit) : '');
    const { data: shelves = [] } = useApiQuery<ShelfAttributes[]>(['shelves'], '/api/v1/shelves');

    const set = <K extends keyof CustomRowConfig>(key: K, value: CustomRowConfig[K]) =>
        setConfig((c) => ({ ...c, [key]: value }));
    const any = { label: t('dashboard:custom_row_any'), value: ANY };
    const parsedLimit = Math.round(Number(limit));
    const limitValid =
        limit === '' ||
        (Number.isFinite(parsedLimit) && parsedLimit >= 1 && parsedLimit <= CUSTOM_ROW_MAX_LIMIT);

    return (
        <Form
            className="contents"
            onSubmit={(e) => {
                e.preventDefault();
                if (!config.title.trim() || !limitValid) return;
                onSave({ ...config, limit: limit === '' ? undefined : parsedLimit });
            }}
        >
            <DialogPanel className="grid gap-4">
                <Field>
                    <FieldLabel>{t('dashboard:custom_row_title')}</FieldLabel>
                    <Input
                        value={config.title}
                        maxLength={60}
                        required
                        placeholder={t('dashboard:custom_row_title_placeholder')}
                        onChange={(e) => set('title', e.target.value)}
                    />
                </Field>
                <Field>
                    <FieldLabel>{t('dashboard:custom_row_tags')}</FieldLabel>
                    <TagInput value={config.tags ?? []} onChange={(tags) => set('tags', tags)} />
                    <FieldDescription>{t('dashboard:custom_row_tags_hint')}</FieldDescription>
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                    <OptionSelect
                        label={t('dashboard:custom_row_type')}
                        value={config.type}
                        onChange={(v) => set('type', v as CustomRowConfig['type'])}
                        items={[
                            any,
                            ...SeriesTypes.map((type) => ({
                                label: t(`common:series_type_${type}`),
                                value: type,
                            })),
                        ]}
                    />
                    <OptionSelect
                        label={t('dashboard:custom_row_status')}
                        value={config.status}
                        onChange={(v) => set('status', v as CustomRowConfig['status'])}
                        items={[
                            any,
                            ...SeriesStatuses.map((status) => ({
                                label: t(`main:filter_status_${status}`),
                                value: status,
                            })),
                        ]}
                    />
                    <OptionSelect
                        label={t('dashboard:custom_row_content_rating')}
                        value={config.contentRating}
                        onChange={(v) =>
                            set('contentRating', v as CustomRowConfig['contentRating'])
                        }
                        items={[
                            any,
                            ...ContentRatings.map((rating) => ({
                                label: t(`main:filter_content_rating_${rating}`),
                                value: rating,
                            })),
                        ]}
                    />
                    <OptionSelect
                        label={t('dashboard:custom_row_shelf')}
                        value={config.shelfId === undefined ? undefined : String(config.shelfId)}
                        onChange={(v) => set('shelfId', v === undefined ? undefined : Number(v))}
                        items={[
                            any,
                            ...shelves.map((shelf) => ({
                                label: shelf.name,
                                value: String(shelf.id),
                            })),
                        ]}
                    />
                    <Field>
                        <FieldLabel>{t('dashboard:custom_row_author')}</FieldLabel>
                        <Input
                            value={config.author ?? ''}
                            onChange={(e) => set('author', e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('dashboard:custom_row_language')}</FieldLabel>
                        <Input
                            value={config.language ?? ''}
                            onChange={(e) => set('language', e.target.value)}
                        />
                    </Field>
                    <OptionSelect
                        label={t('main:sort_by')}
                        value={config.sortBy}
                        onChange={(v) => v && set('sortBy', v as CustomRowSort)}
                        items={CustomRowSorts.map((sort) => ({
                            label: t(SORT_LABELS[sort]),
                            value: sort,
                        }))}
                    />
                    {config.sortBy !== 'random' && (
                        <OptionSelect
                            label={t('main:sort_order')}
                            value={config.sortOrder}
                            onChange={(v) => v && set('sortOrder', v as 'asc' | 'desc')}
                            items={[
                                { label: t('main:sort_ascending'), value: 'asc' },
                                { label: t('main:sort_descending'), value: 'desc' },
                            ]}
                        />
                    )}
                    <Field>
                        <FieldLabel>{t('dashboard:custom_row_limit')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={CUSTOM_ROW_MAX_LIMIT}
                            value={limit}
                            placeholder="20"
                            aria-invalid={!limitValid || undefined}
                            onChange={(e) => setLimit(e.target.value)}
                        />
                    </Field>
                </div>
                <label className="flex items-center justify-between gap-4">
                    <span className="flex flex-col gap-0.5">
                        <span className="font-medium text-sm">
                            {t('dashboard:custom_row_unread')}
                        </span>
                        <span className="text-muted-foreground text-sm">
                            {t('dashboard:custom_row_unread_hint')}
                        </span>
                    </span>
                    <Switch
                        checked={config.unreadOnly ?? false}
                        onCheckedChange={(v) => set('unreadOnly', v)}
                    />
                </label>
            </DialogPanel>
            <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>{t('common:cancel')}</DialogClose>
                <Button type="submit" disabled={!config.title.trim() || !limitValid}>
                    {t('common:save')}
                </Button>
            </DialogFooter>
        </Form>
    );
}

export function CustomRowDialog({
    open,
    initial,
    isNew,
    onOpenChange,
    onSave,
}: {
    open: boolean;
    initial: CustomRowConfig;
    isNew: boolean;
    onOpenChange: (open: boolean) => void;
    onSave: (config: CustomRowConfig) => void;
}) {
    const { t } = useTranslation(['dashboard']);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {isNew ? t('dashboard:custom_row_new') : t('dashboard:custom_row_edit')}
                    </DialogTitle>
                </DialogHeader>
                <CustomRowForm key={JSON.stringify(initial)} initial={initial} onSave={onSave} />
            </DialogPopup>
        </Dialog>
    );
}
