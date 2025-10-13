import { FC, useState } from 'react';
import {
    ContentRating,
    MangaStatus,
    MangaWithChapterCount,
} from '../../../../common/interfaces/MangaAttributes';
import Modal from '../../common/Modal';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import TagSelector from '../../common/TagSelector';
import useDebounce from '../../../hooks/useDebounce';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import {
    MangaMetadata,
    MetadataProvider,
} from '../../../../common/interfaces/MetadataSevriceAttributes';
import Tag from '../../common/Tag';

interface EditMetaDataModalProps {
    manga: MangaWithChapterCount;
    isOpen: boolean;
    onClose: () => void;
}

const EditMetaDataModal: FC<EditMetaDataModalProps> = ({ manga, isOpen, onClose }) => {
    const { t } = useTranslation(['common', 'manga']);
    const [activeTab, setActiveTab] = useState('general');

    const [title, setTitle] = useState(manga.display_title || '');
    const [altTitle, setAltTitle] = useState(manga.alt_title || '');
    const [description, setDescription] = useState(manga.description || '');
    const [author, setAuthor] = useState(manga.author || '');
    const [artist, setArtist] = useState(manga.artist || '');

    const [tags, setTags] = useState<string[]>(manga.Tags.map((tag) => tag.name) || []);
    const [contentRating, setContentRating] = useState<ContentRating>(
        manga.content_rating || 'safe'
    );
    const [nsfw, setNsfw] = useState(manga.nsfw || false);
    const [status, setStatus] = useState<MangaStatus>(manga.status || 'ongoing');
    const [language, setLanguage] = useState(manga.language || '');
    const [cover, setCover] = useState(manga.cover || '');

    const [metadataProvider, setMetadataProvider] = useState<MetadataProvider>('mangabaka-local');
    const [query, setQuery] = useState<string>(manga.title || '');
    const debouncedQuery = useDebounce(query, 300);

    const { data, isLoading, error } = useApiQuery<{ items: MangaMetadata[] }>(
        ['metadataSearch', { q: debouncedQuery, provider: metadataProvider }],
        `/api/v1/metadata/search?query=${encodeURIComponent(debouncedQuery)}&provider=${encodeURIComponent(metadataProvider)}`,
        {
            enabled: debouncedQuery.length > 0,
        }
    );

    const updateManga = async ({
        mangaId,
        data,
    }: {
        mangaId: string;
        data: Partial<{
            title: string;
            alt_title: string;
            description: string;
            author: string;
            artist: string;
            tags: string[];
            content_rating: ContentRating;
            nsfw: boolean;
            status: MangaStatus;
            language: string;
            cover: string;
        }>;
    }) => {
        const res = await fetch(`/api/v1/mangas/${mangaId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(data),
        });
        if (!res.ok) {
            const cause = await res.json();
            console.log('Failed to update manga:', cause);
            throw new Error('Failed to update manga', {
                cause,
            });
        }
        return res.json();
    };

    const queryClient = useQueryClient();

    const mutation = useMutation({
        mutationFn: updateManga,
        onMutate: async ({ mangaId, data }) => {
            await queryClient.cancelQueries({ queryKey: ['manga', mangaId] });
            const previousManga = queryClient.getQueryData(['manga', mangaId]);

            queryClient.setQueryData(['manga', mangaId], (old: any) => {
                return {
                    ...old,
                    ...data,
                };
            });
            return { previousManga };
        },
        onError: (err, variables, context) => {
            if (context?.previousManga) {
                queryClient.setQueryData(['manga', variables.mangaId], context.previousManga);
            }
        },
        onSuccess: () => {
            onClose();
        },
        onSettled: (data, error, variables) => {
            queryClient.invalidateQueries({
                queryKey: ['manga', variables.mangaId],
            });
        },
    });

    const sections = [
        {
            id: 'general',
            label: t('manga:edit_metadata_general'),
        },
        {
            id: 'tags-content',
            label: t('manga:edit_metadata_tags_content'),
        },
        {
            id: 'cover',
            label: t('manga:edit_metadata_cover'),
        },
        {
            id: 'rediscover',
            label: t('manga:edit_metadata_rediscover'),
        },
    ];

    if (!isOpen) return null;

    return (
        <Modal isOpen={isOpen} onClose={onClose}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    mutation.mutate({
                        mangaId: manga.id.toString(),
                        data: {
                            title,
                            alt_title: altTitle,
                            description,
                            author,
                            artist,
                            tags,
                            content_rating: contentRating,
                            nsfw,
                            status,
                            language,
                            cover,
                        },
                    });
                }}
            >
                <div className="tabs w-full">
                    <nav role="tablist" aria-orientation="horizontal" className="w-full mb-6">
                        {sections.map((section) => (
                            <button
                                key={section.id}
                                className="tab tab-bordered"
                                type="button"
                                role="tab"
                                aria-selected={activeTab === section.id}
                                id={`tab-${section.id}`}
                                aria-controls={`tabpanel-${section.id}`}
                                onClick={() => setActiveTab(section.id)}
                            >
                                {section.label}
                            </button>
                        ))}
                    </nav>
                </div>
                {sections.map((section) => (
                    <div
                        key={section.id}
                        id={`tabpanel-${section.id}`}
                        role="tabpanel"
                        aria-labelledby={`tab-${section.id}`}
                        className={`grid gap-6 ${activeTab === section.id ? 'block' : 'hidden'}`}
                    >
                        {section.id === 'general' && (
                            <div className="form grid gap-6">
                                <div className="flex flex-col md:flex-row gap-3">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="title">
                                            {t('manga:edit_metadata_title')}
                                        </label>
                                        <input
                                            type="text"
                                            id="title"
                                            value={title}
                                            placeholder={manga.title}
                                            onChange={(e) => setTitle(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="alttitle">
                                            {t('manga:edit_metadata_alt_title')}
                                        </label>
                                        <input
                                            type="text"
                                            id="alttitle"
                                            placeholder={t('manga:edit_metadata_alt_title_example')}
                                            value={altTitle}
                                            onChange={(e) => setAltTitle(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-3">
                                    <label htmlFor="description">
                                        {t('manga:edit_metadata_description')}
                                    </label>
                                    <textarea
                                        id="description"
                                        className="textarea textarea-bordered w-full custom-scrollbar max-h-100"
                                        placeholder={t('manga:edit_metadata_description')}
                                        onChange={(e) => setDescription(e.target.value)}
                                        rows={5}
                                        value={description}
                                    />
                                </div>
                                <div className="flex flex-col md:flex-row gap-3">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="author">
                                            {t('manga:edit_metadata_author')}
                                        </label>
                                        <input
                                            type="text"
                                            id="author"
                                            value={author}
                                            placeholder={
                                                manga.author ||
                                                t('manga:edit_metadata_author_example')
                                            }
                                            onChange={(e) => setAuthor(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="artist">
                                            {t('manga:edit_metadata_artist')}
                                        </label>
                                        <input
                                            type="text"
                                            id="artist"
                                            placeholder={
                                                manga.artist ||
                                                t('manga:edit_metadata_artist_example')
                                            }
                                            value={artist}
                                            onChange={(e) => setArtist(e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                        {section.id === 'tags-content' && (
                            <div className="form grid gap-6">
                                <div className="grid gap-3">
                                    <label htmlFor="tags">{t('manga:edit_metadata_tags')}</label>
                                    <TagSelector tags={tags} onChange={setTags} />
                                </div>
                                <div className="flex flex-col md:flex-row gap-3 w-full">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="content-rating">
                                            {t('manga:edit_metadata_content_rating')}
                                        </label>
                                        <select
                                            className="select w-full"
                                            id="content-rating"
                                            value={contentRating}
                                            onChange={(e) =>
                                                setContentRating(e.target.value as ContentRating)
                                            }
                                        >
                                            <option value="safe">
                                                {t('common:content_rating_safe')}
                                            </option>
                                            <option value="suggestive">
                                                {t('common:content_rating_suggestive')}
                                            </option>
                                            <option value="erotica">
                                                {t('common:content_rating_erotica')}
                                            </option>
                                            <option value="pornographic">
                                                {t('common:content_rating_pornographic')}
                                            </option>
                                        </select>
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="nsfw">
                                            {t('manga:edit_metadata_nsfw')}
                                        </label>
                                        <select
                                            className="select w-full"
                                            id="nsfw"
                                            value={nsfw ? 'yes' : 'no'}
                                            onChange={(e) => setNsfw(e.target.value === 'yes')}
                                        >
                                            <option value="yes">{t('common:yes')}</option>
                                            <option value="no">{t('common:no')}</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="flex flex-col md:flex-row gap-3 w-full">
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="lang">
                                            {t('manga:edit_metadata_language')}
                                        </label>
                                        <input
                                            type="text"
                                            id="lang"
                                            placeholder={
                                                manga.language ||
                                                t('manga:edit_metadata_language_example')
                                            }
                                            value={language}
                                            onChange={(e) => setLanguage(e.target.value)}
                                        />
                                    </div>
                                    <div className="grid gap-3 grow">
                                        <label htmlFor="status">
                                            {t('manga:edit_metadata_status')}
                                        </label>
                                        <select
                                            className="select w-full"
                                            id="status"
                                            value={status}
                                            onChange={(e) =>
                                                setStatus(e.target.value as MangaStatus)
                                            }
                                        >
                                            <option value="ongoing">
                                                {t('common:status_ongoing')}
                                            </option>
                                            <option value="completed">
                                                {t('common:status_completed')}
                                            </option>
                                            <option value="hiatus">
                                                {t('common:status_hiatus')}
                                            </option>
                                            <option value="cancelled">
                                                {t('common:status_cancelled')}
                                            </option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        )}
                        {section.id === 'cover' && (
                            <div className="form grid gap-6">
                                <div className="grid gap-3">
                                    <label htmlFor="tags">{t('manga:edit_metadata_cover')}</label>
                                    <input
                                        type="text"
                                        id="tags"
                                        placeholder={
                                            manga.cover ||
                                            'e.g. https://example.com/cover.jpg, /path/to/cover.jpg'
                                        }
                                        defaultValue={cover}
                                        onChange={(e) => setCover(e.target.value)}
                                    />
                                </div>
                            </div>
                        )}
                        {section.id === 'rediscover' && (
                            <div className="grid gap-6">
                                <div className="flex gap-3">
                                    <input
                                        className="input"
                                        type="text"
                                        defaultValue={manga.title}
                                        onChange={(e) => setQuery(e.target.value)}
                                        placeholder="Enter manga title"
                                    />
                                    <select
                                        className="select"
                                        value={metadataProvider}
                                        onChange={(e) =>
                                            setMetadataProvider(e.target.value as MetadataProvider)
                                        }
                                    >
                                        <option value="mangabaka-local">mangabaka-local</option>
                                        <option value="mangabaka-api">mangabaka-api</option>
                                        <option value="mangadex">mangadex</option>
                                    </select>
                                </div>
                                {isLoading && !error && (
                                    <LoadingDisplay message={t('manga:edit_metadata_searching')} />
                                )}
                                {error && !isLoading && <ErrorDisplay error={error} />}
                                {!isLoading && !error && (!data || data.items.length === 0) && (
                                    <ErrorDisplay
                                        error={t('manga:edit_metadata_no_results')}
                                        icon={<></>}
                                    />
                                )}
                                {data && !isLoading && !error && data.items.length > 0 && (
                                    <div className="flex flex-col gap-6 max-h-96 overflow-y-auto custom-scrollbar">
                                        {data.items.map((result) => (
                                            <div
                                                key={result.mangabakaId || result.mangadexId}
                                                className="flex items-center group"
                                            >
                                                <img
                                                    src={result.coverUrl || ''}
                                                    alt={result.title}
                                                    className="w-24 h-32 object-cover rounded shadow-md mr-4"
                                                />
                                                <div className="flex flex-col gap-1.5 h-full mr-6">
                                                    <button
                                                        type="button"
                                                        className="font-bold text-xl text-start cursor-pointer"
                                                        onClick={() => {
                                                            setTitle(result.title);
                                                            setAltTitle(result.altTitle || '');
                                                            setAuthor(result.author || '');
                                                            setArtist(result.artist || '');
                                                            setDescription(
                                                                result.description || ''
                                                            );
                                                            setTags(result.tags || []);
                                                            setContentRating(
                                                                result.contentRating || 'safe'
                                                            );
                                                            setStatus(result.status || 'ongoing');
                                                            setActiveTab('general');
                                                        }}
                                                    >
                                                        {result.title}
                                                    </button>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {result.tags && result.tags.length > 0 ? (
                                                            result.tags.map((tag) => (
                                                                <Tag
                                                                    key={tag}
                                                                    name={tag}
                                                                    color="normal"
                                                                />
                                                            ))
                                                        ) : (
                                                            <span className="italic text-sm text-muted-foreground">
                                                                No tags
                                                            </span>
                                                        )}
                                                    </div>
                                                    {result.description && (
                                                        <p className="line-clamp-2 text-sm text-muted-foreground">
                                                            {result.description}
                                                        </p>
                                                    )}
                                                </div>
                                                {/* <button
                                                    type="button"
                                                    className="btn-sm mt-2 ml-auto"
                                                    onClick={() => {
                                                        setTitle(result.title);
                                                        setAltTitle(result.altTitle || '');
                                                        setAuthor(result.author || '');
                                                        setArtist(result.artist || '');
                                                        setDescription(result.description || '');
                                                        setTags(result.tags || []);
                                                        setContentRating(
                                                            result.contentRating || 'safe'
                                                        );
                                                        setStatus(result.status || 'ongoing');
                                                        setActiveTab('general');
                                                    }}
                                                >
                                                    {t('manga:edit_metadata_use_this')}
                                                </button> */}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                        <div className="flex items-center justify-end gap-3">
                            <button type="button" className="btn-ghost" onClick={onClose}>
                                {t('common:cancel')}
                            </button>
                            <button className="btn" type="submit" disabled={mutation.isPending}>
                                {mutation.isPending ? t('common:saving') : t('common:save_changes')}
                            </button>
                        </div>
                    </div>
                ))}
            </form>
        </Modal>
    );
};

export default EditMetaDataModal;
