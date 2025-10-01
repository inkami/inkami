import { FC } from 'react';
import { TagColor } from '../../../common/interfaces/TagAttributes';

interface TagProps {
    name: string;
    color: TagColor;
}

export const Tag: FC<TagProps> = ({ name, color }) => {
    const colorClasses = {
        normal: 'badge-secondary border-border',
        yellow: 'badge-secondary border-orange-300 text-orange-300',
        red: 'badge-secondary border-red-500 text-red-500',
    };

    return <span className={`${colorClasses[color] || colorClasses.normal}`}>{name}</span>;
};

export default Tag;
