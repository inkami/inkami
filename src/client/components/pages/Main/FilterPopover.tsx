import { ButtonHTMLAttributes, FC, forwardRef, useState, useRef, useEffect } from 'react';
import Popover from '../../common/Popover';
import { ChevronDown, Funnel } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';

interface FilterPopoverProps {
    filters: {
        status?: string;
        setStatus: (value: string | undefined) => void;
        content_rating?: string;
        setContentRating: (value: string | undefined) => void;
        nsfw?: boolean;
        setNsfw: (value: boolean | undefined) => void;
        language?: string;
        setLanguage: (value: string | undefined) => void;
        author?: string;
        setAuthor: (value: string | undefined) => void;
        artist?: string;
        setArtist: (value: string | undefined) => void;
    };
}

const FilterButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    (props, ref) => (
        <button ref={ref} type="button" className="btn-outline" {...props}>
            <Funnel />
        </button>
    )
);

FilterButton.displayName = 'FilterButton';

interface AccordionSectionProps {
    title: string;
    isOpen: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}

const AccordionSection: FC<AccordionSectionProps> = ({ title, isOpen, onToggle, children }) => {
    const contentRef = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState<number | undefined>(isOpen ? undefined : 0);

    useEffect(() => {
        if (contentRef.current) {
            const scrollHeight = contentRef.current.scrollHeight;
            setHeight(isOpen ? scrollHeight : 0);
        }
    }, [isOpen]);

    return (
        <div className="group">
            <button
                className="flex items-center justify-between gap-5 w-full text-left cursor-pointer"
                onClick={onToggle}
                type="button"
            >
                <h4 className="font-medium">{title}</h4>
                <ChevronDown
                    className={`h-4 w-4 text-muted-foreground transition-transform duration-300 ease-in-out ${
                        isOpen ? 'rotate-180' : ''
                    }`}
                />
            </button>
            <div
                className="overflow-hidden transition-all duration-300 ease-in-out"
                style={{ height: height !== undefined ? `${height}px` : undefined }}
            >
                <div ref={contentRef} className="grid gap-3 py-2">
                    {children}
                </div>
            </div>
        </div>
    );
};

const FilterPopover: FC<FilterPopoverProps> = ({ filters }) => {
    const { t } = useTranslation(['main']);
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [openAccordion, setOpenAccordion] = useState<string | null>(null);

    const { data: filterLanguages } = useApiQuery<{ code: string; name: string }[]>(
        ['filter_languages'],
        '/api/v1/mangas/filters/languages'
    );

    const { data: filterAuthors } = useApiQuery<{ name: string }[]>(
        ['filter_authors'],
        '/api/v1/mangas/filters/authors'
    );

    const { data: filterArtists } = useApiQuery<{ name: string }[]>(
        ['filter_artists'],
        '/api/v1/mangas/filters/artists'
    );

    const statusFilterable = [
        { label: t('main:filter_status_all'), value: undefined },
        { label: t('main:filter_status_ongoing'), value: 'ongoing' },
        { label: t('main:filter_status_completed'), value: 'completed' },
        { label: t('main:filter_status_hiatus'), value: 'hiatus' },
        { label: t('main:filter_status_cancelled'), value: 'cancelled' },
    ];

    const contentRatingFilterable = [
        { label: t('main:filter_content_rating_all'), value: undefined },
        { label: t('main:filter_content_rating_safe'), value: 'safe' },
        { label: t('main:filter_content_rating_suggestive'), value: 'suggestive' },
        { label: t('main:filter_content_rating_erotica'), value: 'erotica' },
        { label: t('main:filter_content_rating_pornographic'), value: 'pornographic' },
    ];

    const nsfwFilterable = [
        { label: t('main:filter_nsfw_all'), value: undefined },
        { label: t('main:filter_nsfw_hide_nsfw'), value: false },
        { label: t('main:filter_nsfw_only_nsfw'), value: true },
    ];

    const border = <div className="w-full h-0.25 my-1 bg-border rounded-lg" />;

    return (
        <Popover
            open={popoverOpen}
            setOpen={setPopoverOpen}
            ButtonComponent={FilterButton}
            align="right"
        >
            <section className="accordion grid gap-1 p-4 pt-2">
                <h3 className="text-lg font-bold mb-1">{t('main:filter_by')}</h3>

                <AccordionSection
                    title={t('main:filter_status')}
                    isOpen={openAccordion === 'status'}
                    onToggle={() => setOpenAccordion(openAccordion === 'status' ? null : 'status')}
                >
                    {statusFilterable.map((filter) => (
                        <label className="label" key={filter.value}>
                            <input
                                type="radio"
                                name="filter_status"
                                value={filter.value}
                                className="input"
                                checked={filters.status === filter.value}
                                onChange={() => filters.setStatus(filter.value)}
                            />
                            {filter.label}
                        </label>
                    ))}
                </AccordionSection>

                {border}

                <AccordionSection
                    title={t('main:filter_content_rating')}
                    isOpen={openAccordion === 'content_rating'}
                    onToggle={() =>
                        setOpenAccordion(
                            openAccordion === 'content_rating' ? null : 'content_rating'
                        )
                    }
                >
                    {contentRatingFilterable.map((filter) => (
                        <label className="label" key={filter.value}>
                            <input
                                type="radio"
                                name="filter_content_rating"
                                value={filter.value}
                                className="input"
                                checked={filters.content_rating === filter.value}
                                onChange={() => filters.setContentRating(filter.value)}
                            />
                            {filter.label}
                        </label>
                    ))}
                </AccordionSection>

                {border}

                <AccordionSection
                    title={t('main:filter_nsfw')}
                    isOpen={openAccordion === 'nsfw'}
                    onToggle={() => setOpenAccordion(openAccordion === 'nsfw' ? null : 'nsfw')}
                >
                    {nsfwFilterable.map((filter) => (
                        <label className="label" key={String(filter.value)}>
                            <input
                                type="radio"
                                name="filter_nsfw"
                                value={String(filter.value)}
                                className="input"
                                checked={filters.nsfw === filter.value}
                                onChange={() => filters.setNsfw(filter.value)}
                            />
                            {filter.label}
                        </label>
                    ))}
                </AccordionSection>

                {border}

                <AccordionSection
                    title={t('main:filter_language')}
                    isOpen={openAccordion === 'language'}
                    onToggle={() =>
                        setOpenAccordion(openAccordion === 'language' ? null : 'language')
                    }
                >
                    <label className="label" key={'all'}>
                        <input
                            type="radio"
                            name="filter_language"
                            value={undefined}
                            className="input"
                            checked={filters.language === undefined}
                            onChange={() => filters.setLanguage(undefined)}
                        />
                        All
                    </label>
                    {filterLanguages?.map((lang) => (
                        <label className="label" key={lang.code}>
                            <input
                                type="radio"
                                name="filter_language"
                                value={lang.code}
                                className="input"
                                checked={filters.language === lang.code}
                                onChange={() => filters.setLanguage(lang.code)}
                            />
                            {lang.name} ({lang.code})
                        </label>
                    ))}
                </AccordionSection>

                {border}

                <AccordionSection
                    title={t('main:filter_author')}
                    isOpen={openAccordion === 'author'}
                    onToggle={() => setOpenAccordion(openAccordion === 'author' ? null : 'author')}
                >
                    <select
                        className="select w-full"
                        value={filters.author || ''}
                        onChange={(e) =>
                            filters.setAuthor(e.target.value === '' ? undefined : e.target.value)
                        }
                    >
                        <option value="">All</option>
                        {filterAuthors?.map((author) => (
                            <option key={author.name} value={author.name}>
                                {author.name}
                            </option>
                        ))}
                    </select>
                </AccordionSection>

                {border}

                <AccordionSection
                    title={t('main:filter_artist')}
                    isOpen={openAccordion === 'artist'}
                    onToggle={() => setOpenAccordion(openAccordion === 'artist' ? null : 'artist')}
                >
                    <select
                        className="select w-full"
                        value={filters.artist || ''}
                        onChange={(e) =>
                            filters.setArtist(e.target.value === '' ? undefined : e.target.value)
                        }
                    >
                        <option value="">All</option>
                        {filterArtists?.map((artist) => (
                            <option key={artist.name} value={artist.name}>
                                {artist.name}
                            </option>
                        ))}
                    </select>
                </AccordionSection>
            </section>
        </Popover>
    );
};

export default FilterPopover;
