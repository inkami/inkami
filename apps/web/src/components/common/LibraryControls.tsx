import { ArrowDownUp, ListFilter } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SeriesTypes } from '@inkami/shared/interfaces/SeriesAttributes';
import { useApiQuery } from '@/hooks/rq';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Field, FieldLabel } from '@/components/ui/field';
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from '@/components/ui/popover';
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
import {
    Menu,
    MenuGroup,
    MenuGroupLabel,
    MenuPopup,
    MenuRadioGroup,
    MenuRadioItem,
    MenuSeparator,
    MenuTrigger,
} from '@/components/ui/menu';

export interface LibraryFilters {
    status?: string;
    type?: string;
    content_rating?: string;
    nsfw?: boolean;
    language?: string;
    author?: string;
    artist?: string;
}

export type SortOrder = 'asc' | 'desc';

/** Sentinel for "no filter", since select items need a value. */
const ALL = '__all__';

function FilterSelect({
    label,
    value,
    onChange,
    items,
}: {
    label: string;
    value: string | undefined;
    onChange: (value: string | undefined) => void;
    /** Options; the first one should use the ALL value for "no filter". */
    items: { label: string; value: string }[];
}) {
    return (
        <Field>
            <FieldLabel>{label}</FieldLabel>
            <Select
                items={items}
                value={value ?? ALL}
                onValueChange={(v) => onChange(v === ALL || v == null ? undefined : String(v))}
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

function FilterCombobox({
    label,
    value,
    onChange,
    options,
    placeholder,
}: {
    label: string;
    value: string | undefined;
    onChange: (value: string | undefined) => void;
    options: string[];
    placeholder: string;
}) {
    const { t } = useTranslation(['search']);
    return (
        <Field>
            <FieldLabel>{label}</FieldLabel>
            <Combobox
                items={options}
                value={value ?? null}
                onValueChange={(v) => onChange((v as string | null) ?? undefined)}
            >
                <ComboboxInput placeholder={placeholder} showClear className="w-full" />
                <ComboboxPopup>
                    <ComboboxEmpty>{t('search:no_results')}</ComboboxEmpty>
                    <ComboboxList>
                        {(item: string) => (
                            <ComboboxItem key={item} value={item}>
                                {item}
                            </ComboboxItem>
                        )}
                    </ComboboxList>
                </ComboboxPopup>
            </Combobox>
        </Field>
    );
}

export function FilterPopover({
    filters,
    onChange,
}: {
    filters: LibraryFilters;
    onChange: (filters: LibraryFilters) => void;
}) {
    const { t } = useTranslation(['main', 'common']);

    const { data: languages = [] } = useApiQuery<{ code: string; name: string }[]>(
        ['filter_languages'],
        '/api/v1/series/filters/languages'
    );
    const { data: authors = [] } = useApiQuery<{ name: string }[]>(
        ['filter_authors'],
        '/api/v1/series/filters/authors'
    );
    const { data: artists = [] } = useApiQuery<{ name: string }[]>(
        ['filter_artists'],
        '/api/v1/series/filters/artists'
    );

    const activeCount = Object.values(filters).filter((v) => v !== undefined).length;
    const set = (patch: Partial<LibraryFilters>) => onChange({ ...filters, ...patch });

    return (
        <Popover>
            <PopoverTrigger
                render={
                    <Button
                        variant="outline"
                        className="rounded-full"
                        aria-label={t('main:filter_by')}
                    />
                }
            >
                <ListFilter />
                <span className="hidden sm:inline">{t('main:filter_by')}</span>
                {activeCount > 0 && <Badge size="sm">{activeCount}</Badge>}
            </PopoverTrigger>
            <PopoverPopup align="end" className="w-80">
                <div className="mb-4 flex items-center justify-between">
                    <PopoverTitle className="text-base">{t('main:filter_by')}</PopoverTitle>
                    {activeCount > 0 && (
                        <Button variant="ghost" size="xs" onClick={() => onChange({})}>
                            {t('main:clear_filters')}
                        </Button>
                    )}
                </div>
                <div className="grid gap-4">
                    <FilterSelect
                        label={t('main:filter_status')}
                        value={filters.status}
                        onChange={(status) => set({ status })}
                        items={[
                            { label: t('main:filter_status_all'), value: ALL },
                            { label: t('main:filter_status_ongoing'), value: 'ongoing' },
                            { label: t('main:filter_status_completed'), value: 'completed' },
                            { label: t('main:filter_status_hiatus'), value: 'hiatus' },
                            { label: t('main:filter_status_cancelled'), value: 'cancelled' },
                        ]}
                    />
                    <FilterSelect
                        label={t('main:filter_type')}
                        value={filters.type}
                        onChange={(type) => set({ type })}
                        items={[
                            { label: t('main:filter_status_all'), value: ALL },
                            ...SeriesTypes.map((type) => ({
                                label: t(`common:series_type_${type}`),
                                value: type,
                            })),
                        ]}
                    />
                    <FilterSelect
                        label={t('main:filter_content_rating')}
                        value={filters.content_rating}
                        onChange={(content_rating) => set({ content_rating })}
                        items={[
                            { label: t('main:filter_content_rating_all'), value: ALL },
                            { label: t('main:filter_content_rating_safe'), value: 'safe' },
                            {
                                label: t('main:filter_content_rating_suggestive'),
                                value: 'suggestive',
                            },
                            { label: t('main:filter_content_rating_erotica'), value: 'erotica' },
                            {
                                label: t('main:filter_content_rating_pornographic'),
                                value: 'pornographic',
                            },
                        ]}
                    />
                    <FilterSelect
                        label={t('main:filter_nsfw')}
                        value={filters.nsfw === undefined ? undefined : String(filters.nsfw)}
                        onChange={(v) => set({ nsfw: v === undefined ? undefined : v === 'true' })}
                        items={[
                            { label: t('main:filter_nsfw_all'), value: ALL },
                            { label: t('main:filter_nsfw_hide_nsfw'), value: 'false' },
                            { label: t('main:filter_nsfw_only_nsfw'), value: 'true' },
                        ]}
                    />
                    <FilterSelect
                        label={t('main:filter_language')}
                        value={filters.language}
                        onChange={(language) => set({ language })}
                        items={[
                            { label: t('main:filter_status_all'), value: ALL },
                            ...languages.map((l) => ({ label: l.name, value: l.code })),
                        ]}
                    />
                    <FilterCombobox
                        label={t('main:filter_author')}
                        value={filters.author}
                        onChange={(author) => set({ author })}
                        options={authors.map((a) => a.name)}
                        placeholder={t('main:filter_status_all')}
                    />
                    <FilterCombobox
                        label={t('main:filter_artist')}
                        value={filters.artist}
                        onChange={(artist) => set({ artist })}
                        options={artists.map((a) => a.name)}
                        placeholder={t('main:filter_status_all')}
                    />
                </div>
            </PopoverPopup>
        </Popover>
    );
}

export function SortMenu({
    sortBy,
    sortOrder,
    onSortByChange,
    onSortOrderChange,
    allowScore = false,
    allowDateSorts = false,
}: {
    sortBy: string;
    sortOrder: SortOrder;
    onSortByChange: (value: string) => void;
    onSortOrderChange: (value: SortOrder) => void;
    allowScore?: boolean;
    allowDateSorts?: boolean;
}) {
    const { t } = useTranslation(['main']);

    return (
        <Menu>
            <MenuTrigger
                render={
                    <Button
                        variant="outline"
                        className="rounded-full"
                        aria-label={t('main:sort_by')}
                    />
                }
            >
                <ArrowDownUp />
                <span className="hidden sm:inline">{t('main:sort_by')}</span>
            </MenuTrigger>
            <MenuPopup align="end">
                <MenuGroup>
                    <MenuGroupLabel>{t('main:sort_by')}</MenuGroupLabel>
                    <MenuRadioGroup value={sortBy} onValueChange={(v) => onSortByChange(v)}>
                        {allowScore && (
                            <MenuRadioItem value="score">{t('main:sort_score')}</MenuRadioItem>
                        )}
                        <MenuRadioItem value="title">{t('main:sort_title')}</MenuRadioItem>
                        <MenuRadioItem value="bookCount">{t('main:sort_book_count')}</MenuRadioItem>
                        <MenuRadioItem value="last_updated">
                            {t('main:sort_last_updated')}
                        </MenuRadioItem>
                        {allowDateSorts && (
                            <>
                                <MenuRadioItem value="created_at">
                                    {t('main:sort_created_at')}
                                </MenuRadioItem>
                                <MenuRadioItem value="latest_book">
                                    {t('main:sort_latest_book')}
                                </MenuRadioItem>
                            </>
                        )}
                    </MenuRadioGroup>
                </MenuGroup>
                <MenuSeparator />
                <MenuGroup>
                    <MenuGroupLabel>{t('main:sort_order')}</MenuGroupLabel>
                    <MenuRadioGroup
                        value={sortOrder}
                        onValueChange={(v) => onSortOrderChange(v as SortOrder)}
                    >
                        <MenuRadioItem value="asc">{t('main:sort_ascending')}</MenuRadioItem>
                        <MenuRadioItem value="desc">{t('main:sort_descending')}</MenuRadioItem>
                    </MenuRadioGroup>
                </MenuGroup>
            </MenuPopup>
        </Menu>
    );
}
