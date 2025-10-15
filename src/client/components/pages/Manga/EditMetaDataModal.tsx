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
import RediscoverMetadataSection from './RediscoverMetadataSection';
import FileInput from '../../common/FileInput';

interface EditMetaDataModalProps {
    manga: MangaWithChapterCount;
    isOpen: boolean;
    onClose: () => void;
}

async function uploadMangaCover(
    id: string | number,
    file: File | null,
    coverUrl: string | null
): Promise<string | null> {
    let body = null;
    let contentType = undefined;
    if (file) {
        const form = new FormData();
        form.append('cover', file);
        body = form;
        // Let the browser set the correct Content-Type with boundary for multipart/form-data
    } else if (coverUrl) {
        body = JSON.stringify({ cover_url: coverUrl });
        contentType = 'application/json';
    } else {
        throw new Error('No file or cover URL provided');
    }

    const res = await fetch(`/api/v1/mangas/${id}/cover`, {
        method: 'PATCH',
        body,
        headers: {
            ...(contentType ? { 'Content-Type': contentType } : {}),
        },
    });

    if (!res.ok) {
        const errorJson = await res.json().catch(() => '');
        throw new Error(errorJson?.error || `Failed to upload cover for manga #${id}`);
    }

    if (res.status === 204) return null;

    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
        return res.json();
    }

    const text = await res.text();
    return text ? JSON.parse(text) : null;
}

const ButtonBar = ({
    resetForm,
    onClose,
    mutation,
}: {
    resetForm: () => void;
    onClose: () => void;
    mutation: any;
}) => {
    const { t } = useTranslation('common');

    return (
        <div className="flex items-center justify-end gap-3">
            <button
                type="button"
                className="btn-ghost"
                onClick={() => {
                    resetForm();
                    onClose();
                }}
            >
                {t('common:cancel')}
            </button>
            <button className="btn" type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? t('common:saving') : t('common:save_changes')}
            </button>
        </div>
    );
};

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

    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [coverUrl, setCoverUrl] = useState('');
    const [newCoverError, setNewCoverError] = useState<string | null>(null);
    const [coverSource, setCoverSource] = useState<'url' | 'upload'>('upload');

    const resetForm = () => {
        setTitle(manga.display_title || '');
        setAltTitle(manga.alt_title || '');
        setDescription(manga.description || '');
        setAuthor(manga.author || '');
        setArtist(manga.artist || '');
        setTags(manga.Tags.map((tag) => tag.name) || []);
        setContentRating(manga.content_rating || 'safe');
        setNsfw(manga.nsfw || false);
        setStatus(manga.status || 'ongoing');
        setLanguage(manga.language || '');
        setCover(manga.cover || '');
        setActiveTab('general');
        setSelectedFile(null);
        setNewCoverError(null);
    };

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

    const uploadMutation = useMutation({
        mutationFn: ({
            id,
            file,
        }: {
            id: string | number;
            file: File | null;
            coverUrl: string | null;
        }) => uploadMangaCover(id, file, coverUrl),
        onError: (error: Error) => {
            setNewCoverError(error.message);
            console.error(error);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({
                queryKey: ['manga', manga.id.toString()],
            });
            closeModal();
        },
    });

    function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            setNewCoverError(t('dashboard:only_images_allowed') || 'Please choose an image file.');
            return;
        }
        setNewCoverError(null);
        setSelectedFile(file);
    }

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

    const closeModal = () => {
        resetForm();
        onClose();
    };

    if (!isOpen) return null;

    return (
        <Modal isOpen={isOpen} onClose={closeModal}>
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
                            <>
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
                                                placeholder={t(
                                                    'manga:edit_metadata_alt_title_example'
                                                )}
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
                                <ButtonBar
                                    onClose={onClose}
                                    mutation={mutation}
                                    resetForm={resetForm}
                                />
                            </>
                        )}
                        {section.id === 'tags-content' && (
                            <>
                                <div className="form grid gap-6">
                                    <div className="grid gap-3">
                                        <label htmlFor="tags">
                                            {t('manga:edit_metadata_tags')}
                                        </label>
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
                                                    setContentRating(
                                                        e.target.value as ContentRating
                                                    )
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
                                <ButtonBar
                                    onClose={onClose}
                                    mutation={mutation}
                                    resetForm={resetForm}
                                />
                            </>
                        )}
                        {section.id === 'cover' && (
                            <>
                                <div className="form grid gap-6">
                                    <div className="tabs w-full">
                                        <nav
                                            role="tablist"
                                            aria-orientation="horizontal"
                                            className="w-full"
                                        >
                                            <button
                                                className="tab tab-bordered"
                                                type="button"
                                                role="tab"
                                                aria-selected={coverSource === 'upload'}
                                                id={`tab-upload`}
                                                aria-controls={`tabpanel-upload`}
                                                onClick={() => setCoverSource('upload')}
                                            >
                                                {t('manga:edit_metadata_upload_cover')}
                                            </button>
                                            <button
                                                className="tab tab-bordered"
                                                type="button"
                                                role="tab"
                                                aria-selected={coverSource === 'url'}
                                                id={`tab-url`}
                                                aria-controls={`tabpanel-url`}
                                                onClick={() => setCoverSource('url')}
                                            >
                                                {t('manga:edit_metadata_cover_url')}
                                            </button>
                                        </nav>
                                    </div>
                                    {coverSource === 'upload' && (
                                        <FileInput onImageUpload={onFileChange} />
                                    )}
                                    {coverSource === 'url' && (
                                        <div className="grid gap-3">
                                            <label htmlFor="cover-url">
                                                {t('manga:edit_metadata_cover_url')}
                                            </label>
                                            <input
                                                type="text"
                                                id="cover-url"
                                                value={coverUrl}
                                                placeholder={'https://...'}
                                                onChange={(e) => setCoverUrl(e.target.value)}
                                            />
                                        </div>
                                    )}
                                    {newCoverError && (
                                        <p className="text-red-500 text-sm">{newCoverError}</p>
                                    )}
                                </div>
                                <div className="flex items-center justify-end gap-3">
                                    <button
                                        type="button"
                                        className="btn-ghost"
                                        onClick={() => {
                                            resetForm();
                                            onClose();
                                        }}
                                    >
                                        {t('common:cancel')}
                                    </button>
                                    <button
                                        className="btn"
                                        type="button"
                                        disabled={
                                            uploadMutation.isPending || (!selectedFile && !coverUrl)
                                        }
                                        onClick={() => {
                                            if (!selectedFile && !coverUrl) return;
                                            setNewCoverError(null);
                                            uploadMutation.mutate({
                                                id: manga.id,
                                                file: selectedFile,
                                                coverUrl,
                                            });
                                        }}
                                    >
                                        {uploadMutation.isPending
                                            ? t('common:saving')
                                            : t('common:save_changes')}
                                    </button>
                                </div>
                            </>
                        )}
                        {section.id === 'rediscover' && (
                            <RediscoverMetadataSection
                                manga={manga}
                                onMetadataRediscovered={(result) => {
                                    setTitle(result.title);
                                    setAltTitle(result.altTitle || '');
                                    setAuthor(result.author || '');
                                    setArtist(result.artist || '');
                                    setDescription(result.description || '');
                                    setTags(result.tags || []);
                                    setContentRating(result.contentRating || 'safe');
                                    setStatus(result.status || 'ongoing');
                                    setActiveTab('general');
                                }}
                            />
                        )}
                    </div>
                ))}
            </form>
        </Modal>
    );
};

export default EditMetaDataModal;
