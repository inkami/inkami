import { FC, useState } from 'react';
import { MangaWithChapterCount } from '../../../../common/interfaces/MangaAttributes';
import {
    MangaMetadata,
    MetadataProvider,
} from '../../../../common/interfaces/MetadataSevriceAttributes';
import useDebounce from '../../../hooks/useDebounce';
import { useApiQuery } from '../../../hooks/rq';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { useTranslation } from 'react-i18next';
import Tag from '../../common/Tag';

interface RediscoverMetadataSectionProps {
    manga: MangaWithChapterCount;
    onMetadataRediscovered: (metadata: MangaMetadata) => void;
}

const RediscoverMetadataSection: FC<RediscoverMetadataSectionProps> = ({
    manga,
    onMetadataRediscovered,
}) => {
    const { t } = useTranslation(['manga', 'common']);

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

    return (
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
                    onChange={(e) => setMetadataProvider(e.target.value as MetadataProvider)}
                >
                    <option value="mangabaka-local">mangabaka-local</option>
                    <option value="mangabaka-api">mangabaka-api</option>
                    <option value="mangadex">mangadex</option>
                </select>
            </div>
            {isLoading && !error && <LoadingDisplay message={t('manga:edit_metadata_searching')} />}
            {error && !isLoading && <ErrorDisplay error={error} />}
            {!isLoading && !error && (!data || data.items.length === 0) && (
                <ErrorDisplay error={t('manga:edit_metadata_no_results')} icon={<></>} />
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
                                    onClick={() => onMetadataRediscovered(result)}
                                >
                                    {result.title}
                                </button>
                                <div className="flex flex-wrap gap-1.5">
                                    {result.tags && result.tags.length > 0 ? (
                                        result.tags.map((tag) => (
                                            <Tag key={tag} name={tag} color="normal" />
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
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default RediscoverMetadataSection;
