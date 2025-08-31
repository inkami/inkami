import { ButtonHTMLAttributes, FC, forwardRef, useState } from 'react';
import Popover from '../../common/Popover';
import { ArrowDownUp } from 'lucide-react';

interface SortPopoverProps {
    sortBy: string;
    setSortBy: (value: string) => void;
    sortOrder: 'asc' | 'desc';
    setSortOrder: (value: 'asc' | 'desc') => void;
}

const SortByButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    (props, ref) => (
        <button ref={ref} type="button" className="btn-outline" {...props}>
            <ArrowDownUp />
        </button>
    )
);

SortByButton.displayName = 'SortByButton';

const SortPopover: FC<SortPopoverProps> = ({ sortBy, setSortBy, sortOrder, setSortOrder }) => {
    const [popoverOpen, setPopoverOpen] = useState(false);

    return (
        <Popover
            open={popoverOpen}
            setOpen={setPopoverOpen}
            ButtonComponent={SortByButton}
            align="right"
        >
            <div className="p-4 pt-2">
                <h3 className="text-lg font-semibold mb-3">Sort By</h3>
                <div className="grid gap-3">
                    <label className="label">
                        <input
                            type="radio"
                            name="sortBy"
                            value="title"
                            className="input"
                            checked={sortBy === 'title'}
                            onChange={() => setSortBy('title')}
                        />
                        Title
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
                        Chapter Count
                    </label>
                    <label className="label">
                        <input
                            type="radio"
                            name="sortBy"
                            value="lastUpdated"
                            className="input"
                            checked={sortBy === 'lastUpdated'}
                            onChange={() => setSortBy('lastUpdated')}
                        />
                        Last Updated
                    </label>
                </div>
                <h3 className="text-lg font-semibold mb-3 mt-5">Sort Order</h3>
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
                        Ascending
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
                        Descending
                    </label>
                </div>
            </div>
        </Popover>
    );
};

export default SortPopover;
