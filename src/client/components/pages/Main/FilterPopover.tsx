import { ButtonHTMLAttributes, FC, forwardRef, useState } from 'react';
import Popover from '../../common/Popover';
import { Funnel } from 'lucide-react';

interface FilterPopoverProps {
    filterBy: string;
    setFilterBy: (value: string) => void;
}

const FilterButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(
    (props, ref) => (
        <button ref={ref} type="button" className="btn-outline" {...props}>
            <Funnel />
        </button>
    )
);

FilterButton.displayName = 'FilterButton';

const FilterPopover: FC<FilterPopoverProps> = ({ filterBy, setFilterBy }) => {
    const [popoverOpen, setPopoverOpen] = useState(false);

    const filterable = [
        {
            value: 'all',
            label: 'All',
        },
        {
            value: 'completed',
            label: 'Completed',
        },
        {
            value: 'ongoing',
            label: 'Ongoing',
        },
        {
            value: 'hiatus',
            label: 'Hiatus',
        },
        {
            value: 'cancelled',
            label: 'Cancelled',
        },
    ];

    return (
        <Popover
            open={popoverOpen}
            setOpen={setPopoverOpen}
            ButtonComponent={FilterButton}
            align="right"
        >
            <div className="p-4 pt-2">
                <h3 className="text-lg font-semibold mb-3">Filter By</h3>
                <div className="grid gap-3">
                    {filterable.map((filter) => (
                        <label className="label" key={filter.value}>
                            <input
                                type="radio"
                                name="filterBy"
                                value={filter.value}
                                className="input"
                                checked={filterBy === filter.value}
                                onChange={() => setFilterBy(filter.value)}
                            />
                            {filter.label}
                        </label>
                    ))}
                </div>
            </div>
        </Popover>
    );
};

export default FilterPopover;
