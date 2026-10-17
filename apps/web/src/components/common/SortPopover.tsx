import { ButtonHTMLAttributes, FC, forwardRef, useState } from 'react';
import Popover from './Popover.js';
import { ArrowDownUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface SortPopoverProps {
    sortBy: string;
    setSortBy: (value: string) => void;
    sortOrder: 'asc' | 'desc';
    setSortOrder: (value: 'asc' | 'desc') => void;
    allowSortByScore?: boolean;
}

const SortByButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    (props, ref) => (
        <button ref={ref} type="button" className="btn-secondary" {...props}>
            <ArrowDownUp />
        </button>
    )
);

SortByButton.displayName = 'SortByButton';

const SortPopover: FC<SortPopoverProps> = ({
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    allowSortByScore,
}) => {
    const { t } = useTranslation(['main']);
    const [popoverOpen, setPopoverOpen] = useState(false);

    return (
        <Popover
            open={popoverOpen}
            setOpen={setPopoverOpen}
            ButtonComponent={SortByButton}
            align="right"
        >
            <div className="p-4 pt-2">
                <h3 className="text-lg font-bold mb-3">{t('main:sort_by')}</h3>
                <div className="grid gap-3">
                    {allowSortByScore && (
                        <label className="label">
                            <input
                                type="radio"
                                name="sortBy"
                                value="score"
                                className="input"
                                checked={sortBy === 'score'}
                                onChange={() => setSortBy('score')}
                            />
                            {t('main:sort_score')}
                        </label>
                    )}
                    <label className="label">
                        <input
                            type="radio"
                            name="sortBy"
                            value="title"
                            className="input"
                            checked={sortBy === 'title'}
                            onChange={() => setSortBy('title')}
                        />
                        {t('main:sort_title')}
                    </label>
                    <label className="label">
                        <input
                            type="radio"
                            name="sortBy"
                            value="chapterCount"
                            className="input"
                            checked={sortBy === 'chapterCount'}
                            onChange={() => setSortBy('chapterCount')}
                        />
                        {t('main:sort_chapter_count')}
                    </label>
                    <label className="label">
                        <input
                            type="radio"
                            name="sortBy"
                            value="last_updated"
                            className="input"
                            checked={sortBy === 'last_updated'}
                            onChange={() => setSortBy('last_updated')}
                        />
                        {t('main:sort_last_updated')}
                    </label>
                </div>
                <h3 className="text-lg font-semibold mb-3 mt-5">{t('main:sort_order')}</h3>
                <div className="grid gap-3">
                    <label className="label">
                        <input
                            type="radio"
                            name="sortOrder"
                            value="default"
                            className="input"
                            checked={sortOrder === 'asc'}
                            onChange={() => setSortOrder('asc')}
                        />
                        {t('main:sort_ascending')}
                    </label>
                    <label className="label">
                        <input
                            type="radio"
                            name="sortOrder"
                            value="comfortable"
                            className="input"
                            checked={sortOrder === 'desc'}
                            onChange={() => setSortOrder('desc')}
                        />
                        {t('main:sort_descending')}
                    </label>
                </div>
            </div>
        </Popover>
    );
};

export default SortPopover;
