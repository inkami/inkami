import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import ISO6391 from 'iso-639-1';
import { CircleAlert, Search } from 'lucide-react';
import {
    SeriesExternalIdFields,
    SeriesTypes,
    type ContentRating,
    type SeriesExternalIdField,
    type SeriesStatus,
    type SeriesExternalIds,
    type SeriesType,
    type SeriesWithBookCounts,
} from '@inkami/shared/interfaces/SeriesAttributes';
import type {
    SeriesMetadata,
    MetadataProvider,
} from '@inkami/shared/interfaces/MetadataSevriceAttributes';
import { api } from '@/lib/api';
import { useApiQuery } from '@/hooks/rq';
import useDebounce from '@/hooks/useDebounce';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Combobox,
    ComboboxEmpty,
    ComboboxInput,
    ComboboxItem,
    ComboboxList,
    ComboboxPopup,
} from '@/components/ui/combobox';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toastManager } from '@/components/ui/toast';
import { LoadingState } from '@/components/common/StateViews';
import { TagInput } from './TagInput';

interface SeriesUpdate extends Record<SeriesExternalIdField, string> {
    title: string;
    alt_title: string;
    description: string;
    author: string;
    artist: string;
    tags: string[];
    content_rating: ContentRating;
    nsfw: boolean;
    status: SeriesStatus;
    /** Empty when not set. */
    type: SeriesType | '';
    language: string;
}

const LANGUAGE_ITEMS = ISO6391.getAllCodes()
    .map((code) => ({ value: code, label: `${ISO6391.getName(code)} (${code})` }))
    .sort((a, b) => a.label.localeCompare(b.label));

const PROVIDERS: MetadataProvider[] = ['mangabaka-local', 'mangabaka-api', 'mangadex'];

function SimpleSelect<T extends string>({
    label,
    value,
    onChange,
    items,
}: {
    label: string;
    value: T;
    onChange: (value: T) => void;
    items: { value: T; label: string }[];
}) {
    return (
        <Field>
            <FieldLabel>{label}</FieldLabel>
            <Select items={items} value={value} onValueChange={(v) => onChange(v as T)}>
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

function RediscoverPanel({
    initialQuery,
    onPick,
}: {
    initialQuery: string;
    onPick: (metadata: SeriesMetadata) => void;
}) {
    const { t } = useTranslation(['series']);
    const [query, setQuery] = useState(initialQuery);
    const [provider, setProvider] = useState<MetadataProvider>('mangabaka-local');
    const debounced = useDebounce(query.trim(), 300);

    const { data, isLoading, error } = useApiQuery<{ items: SeriesMetadata[] }>(
        ['metadataSearch', { query: debounced, provider }],
        '/api/v1/metadata/search',
        { enabled: debounced.length > 0 }
    );

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 sm:flex-row">
                <InputGroup className="flex-1">
                    <InputGroupInput
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label={t('series:edit_metadata_title')}
                    />
                    <InputGroupAddon>
                        <Search />
                    </InputGroupAddon>
                </InputGroup>
                <Select
                    items={PROVIDERS.map((p) => ({ value: p, label: p }))}
                    value={provider}
                    onValueChange={(v) => setProvider(v as MetadataProvider)}
                >
                    <SelectTrigger className="sm:w-44" aria-label="Metadata provider">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectPopup>
                        {PROVIDERS.map((p) => (
                            <SelectItem key={p} value={p}>
                                {p}
                            </SelectItem>
                        ))}
                    </SelectPopup>
                </Select>
            </div>

            {isLoading ? (
                <LoadingState label={t('series:edit_metadata_searching')} className="py-8" />
            ) : error ? (
                <p className="text-destructive-foreground text-sm">{error.message}</p>
            ) : !data?.items.length ? (
                <p className="py-8 text-center text-muted-foreground text-sm">
                    {t('series:edit_metadata_no_results')}
                </p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {data.items.map((result) => (
                        <li
                            key={
                                result.externalIds.mangabaka_id ||
                                result.externalIds.mangadex_id ||
                                result.title
                            }
                        >
                            <button
                                type="button"
                                onClick={() => onPick(result)}
                                className="flex w-full gap-3 rounded-lg border p-2 text-start transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                                {result.coverUrl ? (
                                    <img
                                        src={result.coverUrl}
                                        alt=""
                                        className="h-24 w-16 shrink-0 rounded-md object-cover"
                                    />
                                ) : (
                                    <div className="h-24 w-16 shrink-0 rounded-md bg-muted" />
                                )}
                                <div className="flex min-w-0 flex-col gap-1">
                                    <span className="font-medium">{result.title}</span>
                                    {result.tags && result.tags.length > 0 && (
                                        <div className="flex flex-wrap gap-1">
                                            {result.tags.slice(0, 6).map((tag) => (
                                                <Badge key={tag} variant="secondary" size="sm">
                                                    {tag}
                                                </Badge>
                                            ))}
                                        </div>
                                    )}
                                    {result.description && (
                                        <p className="line-clamp-2 text-muted-foreground text-xs">
                                            {result.description}
                                        </p>
                                    )}
                                </div>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function externalIdsForm(ids: SeriesExternalIds): Record<SeriesExternalIdField, string> {
    return Object.fromEntries(
        SeriesExternalIdFields.map((field) => [field, ids[field] || ''])
    ) as Record<SeriesExternalIdField, string>;
}

function EditSeriesForm({ series, onDone }: { series: SeriesWithBookCounts; onDone: () => void }) {
    const { t } = useTranslation(['series', 'common', 'main']);
    const queryClient = useQueryClient();

    const [tab, setTab] = useState('general');
    const [form, setForm] = useState<SeriesUpdate>({
        title: series.display_title || '',
        alt_title: series.alt_title || '',
        description: series.description || '',
        author: series.author || '',
        artist: series.artist || '',
        tags: series.Tags.map((tag) => tag.name),
        content_rating: series.content_rating || 'safe',
        nsfw: series.nsfw || false,
        status: series.status || 'ongoing',
        type: series.type || '',
        language: series.language || '',
        ...externalIdsForm(series),
    });
    const [coverFile, setCoverFile] = useState<File | null>(null);
    const [coverUrl, setCoverUrl] = useState('');
    const [coverSource, setCoverSource] = useState<'upload' | 'url'>('upload');
    const set = (patch: Partial<SeriesUpdate>) => setForm((f) => ({ ...f, ...patch }));

    const coverPreview = useMemo(
        () => (coverFile ? URL.createObjectURL(coverFile) : coverUrl || null),
        [coverFile, coverUrl]
    );

    const save = useMutation({
        mutationFn: async () => {
            await api.patch(`/api/v1/series/${series.id}`, { ...form, type: form.type || null });
            if (coverSource === 'upload' && coverFile) {
                const data = new FormData();
                data.append('cover', coverFile);
                await api.upload(`/api/v1/series/${series.id}/cover`, 'PATCH', data);
            } else if (coverSource === 'url' && coverUrl.trim()) {
                await api.patch(`/api/v1/series/${series.id}/cover`, {
                    cover_url: coverUrl.trim(),
                });
            }
        },
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['series', series.id] });
            void queryClient.invalidateQueries({ queryKey: ['series'] });
            toastManager.add({ type: 'success', title: t('common:saved') });
            onDone();
        },
    });

    const contentRatingItems: { value: ContentRating; label: string }[] = [
        { value: 'safe', label: t('common:content_rating_safe') },
        { value: 'suggestive', label: t('common:content_rating_suggestive') },
        { value: 'erotica', label: t('common:content_rating_erotica') },
        { value: 'pornographic', label: t('common:content_rating_pornographic') },
    ];
    const typeItems: { value: SeriesType | ''; label: string }[] = [
        { value: '', label: t('common:series_type_none') },
        ...SeriesTypes.map((type) => ({ value: type, label: t(`common:series_type_${type}`) })),
    ];
    const statusItems: { value: SeriesStatus; label: string }[] = [
        { value: 'ongoing', label: t('common:status_ongoing') },
        { value: 'completed', label: t('common:status_completed') },
        { value: 'hiatus', label: t('common:status_hiatus') },
        { value: 'cancelled', label: t('common:status_cancelled') },
    ];

    return (
        <Form
            className="contents"
            onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
            }}
        >
            <DialogPanel>
                <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
                    <TabsList
                        variant="underline"
                        className="mb-5 w-full justify-start overflow-x-auto overflow-y-hidden"
                    >
                        <TabsTab value="general">{t('series:edit_metadata_general')}</TabsTab>
                        <TabsTab value="content">{t('series:edit_metadata_tags_content')}</TabsTab>
                        <TabsTab value="cover">{t('series:edit_metadata_cover')}</TabsTab>
                        <TabsTab value="ids">{t('series:edit_metadata_ids')}</TabsTab>
                        <TabsTab value="rediscover">{t('series:edit_metadata_rediscover')}</TabsTab>
                    </TabsList>

                    {save.error && (
                        <Alert variant="error" className="mb-4">
                            <CircleAlert />
                            <AlertDescription>{save.error.message}</AlertDescription>
                        </Alert>
                    )}

                    <TabsPanel value="general" className="grid gap-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>{t('series:edit_metadata_title')}</FieldLabel>
                                <Input
                                    value={form.title}
                                    placeholder={series.title}
                                    onChange={(e) => set({ title: e.target.value })}
                                />
                            </Field>
                            <Field>
                                <FieldLabel>{t('series:edit_metadata_alt_title')}</FieldLabel>
                                <Input
                                    value={form.alt_title}
                                    placeholder={t('series:edit_metadata_alt_title_example')}
                                    onChange={(e) => set({ alt_title: e.target.value })}
                                />
                            </Field>
                        </div>
                        <Field>
                            <FieldLabel>{t('series:edit_metadata_description')}</FieldLabel>
                            <Textarea
                                value={form.description}
                                rows={5}
                                onChange={(e) => set({ description: e.target.value })}
                            />
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field>
                                <FieldLabel>{t('series:edit_metadata_author')}</FieldLabel>
                                <Input
                                    value={form.author}
                                    placeholder={t('series:edit_metadata_author_example')}
                                    onChange={(e) => set({ author: e.target.value })}
                                />
                            </Field>
                            <Field>
                                <FieldLabel>{t('series:edit_metadata_artist')}</FieldLabel>
                                <Input
                                    value={form.artist}
                                    placeholder={t('series:edit_metadata_artist_example')}
                                    onChange={(e) => set({ artist: e.target.value })}
                                />
                            </Field>
                        </div>
                    </TabsPanel>

                    <TabsPanel value="content" className="grid gap-4">
                        <Field>
                            <FieldLabel>{t('series:edit_metadata_tags')}</FieldLabel>
                            <TagInput value={form.tags} onChange={(tags) => set({ tags })} />
                            <FieldDescription>{t('common:tag_selector_help')}</FieldDescription>
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <SimpleSelect
                                label={t('series:edit_metadata_content_rating')}
                                value={form.content_rating}
                                onChange={(content_rating) => set({ content_rating })}
                                items={contentRatingItems}
                            />
                            <SimpleSelect
                                label={t('series:edit_metadata_type')}
                                value={form.type}
                                onChange={(type) => set({ type })}
                                items={typeItems}
                            />
                            <SimpleSelect
                                label={t('series:edit_metadata_status')}
                                value={form.status}
                                onChange={(status) => set({ status })}
                                items={statusItems}
                            />
                            <Field>
                                <FieldLabel>{t('series:edit_metadata_language')}</FieldLabel>
                                <Combobox
                                    items={LANGUAGE_ITEMS}
                                    value={
                                        LANGUAGE_ITEMS.find((l) => l.value === form.language) ??
                                        null
                                    }
                                    onValueChange={(item) =>
                                        set({
                                            language:
                                                (item as { value: string } | null)?.value ?? '',
                                        })
                                    }
                                >
                                    <ComboboxInput
                                        className="w-full"
                                        placeholder={t('series:edit_metadata_select_language')}
                                        showClear
                                    />
                                    <ComboboxPopup>
                                        <ComboboxEmpty>
                                            {t('series:edit_metadata_no_results')}
                                        </ComboboxEmpty>
                                        <ComboboxList>
                                            {(item: { value: string; label: string }) => (
                                                <ComboboxItem key={item.value} value={item}>
                                                    {item.label}
                                                </ComboboxItem>
                                            )}
                                        </ComboboxList>
                                    </ComboboxPopup>
                                </Combobox>
                            </Field>
                            <Field className="justify-end">
                                <Label className="h-9">
                                    <Switch
                                        checked={form.nsfw}
                                        onCheckedChange={(nsfw) => set({ nsfw })}
                                    />
                                    {t('series:edit_metadata_nsfw')}
                                </Label>
                            </Field>
                        </div>
                    </TabsPanel>

                    <TabsPanel value="cover" className="grid gap-4">
                        <Tabs
                            value={coverSource}
                            onValueChange={(v) => setCoverSource(v as 'upload' | 'url')}
                        >
                            <TabsList>
                                <TabsTab value="upload">
                                    {t('series:edit_metadata_upload_cover')}
                                </TabsTab>
                                <TabsTab value="url">{t('series:edit_metadata_cover_url')}</TabsTab>
                            </TabsList>
                        </Tabs>
                        <div className="flex flex-col gap-4 sm:flex-row">
                            <div className="w-32 shrink-0">
                                <img
                                    src={
                                        coverPreview ??
                                        `/api/v1/series/${series.id}/cover?v=${series.cover_version}`
                                    }
                                    alt=""
                                    className="aspect-2/3 w-full rounded-lg bg-muted object-cover"
                                />
                            </div>
                            <div className="flex-1">
                                {coverSource === 'upload' ? (
                                    <Field>
                                        <FieldLabel>
                                            {t('series:edit_metadata_upload_cover')}
                                        </FieldLabel>
                                        <Input
                                            type="file"
                                            accept="image/*"
                                            onChange={(e) =>
                                                setCoverFile(e.target.files?.[0] ?? null)
                                            }
                                        />
                                    </Field>
                                ) : (
                                    <Field>
                                        <FieldLabel>
                                            {t('series:edit_metadata_cover_url')}
                                        </FieldLabel>
                                        <Input
                                            type="url"
                                            value={coverUrl}
                                            placeholder="https://…"
                                            onChange={(e) => setCoverUrl(e.target.value)}
                                        />
                                    </Field>
                                )}
                            </div>
                        </div>
                    </TabsPanel>

                    <TabsPanel value="ids" className="grid gap-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            {SeriesExternalIdFields.map((field) => (
                                <Field key={field}>
                                    <FieldLabel>{t(`series:edit_metadata_${field}`)}</FieldLabel>
                                    <Input
                                        value={form[field]}
                                        onChange={(e) => set({ [field]: e.target.value })}
                                    />
                                </Field>
                            ))}
                        </div>
                    </TabsPanel>

                    <TabsPanel value="rediscover">
                        <RediscoverPanel
                            initialQuery={series.title}
                            onPick={(result) => {
                                set({
                                    title: result.title,
                                    alt_title: result.altTitle || '',
                                    author: result.author || '',
                                    artist: result.artist || '',
                                    description: result.description || '',
                                    tags: result.tags || [],
                                    content_rating: result.contentRating || 'safe',
                                    status: result.status || 'ongoing',
                                    ...(result.type ? { type: result.type } : {}),
                                    // A picked result is a new match, so IDs of the old one go.
                                    ...externalIdsForm(result.externalIds),
                                });
                                if (result.coverUrl) {
                                    setCoverSource('url');
                                    setCoverUrl(result.coverUrl);
                                }
                                setTab('general');
                            }}
                        />
                    </TabsPanel>
                </Tabs>
            </DialogPanel>
            <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>{t('common:cancel')}</DialogClose>
                <Button type="submit" loading={save.isPending}>
                    {t('common:save_changes')}
                </Button>
            </DialogFooter>
        </Form>
    );
}

export function EditSeriesDialog({
    series,
    open,
    onOpenChange,
}: {
    series: SeriesWithBookCounts;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['series']);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-2xl">
                <DialogHeader>
                    <DialogTitle>{t('series:edit_metadata')}</DialogTitle>
                    <DialogDescription>{series.display_title || series.title}</DialogDescription>
                </DialogHeader>
                <EditSeriesForm series={series} onDone={() => onOpenChange(false)} />
            </DialogPopup>
        </Dialog>
    );
}
