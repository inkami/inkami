import { FC, useState, useRef, useEffect } from 'react';
import { useApiQuery } from '../../hooks/rq';
import { TagAttributes } from '../../../common/interfaces/TagAttributes';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface TagSelectorProps {
    tags: string[];
    onChange: (tags: string[]) => void;
    disabled?: boolean;
}

const TagSelector: FC<TagSelectorProps> = ({ tags, onChange, disabled = false }) => {
    const { t } = useTranslation(['common']);

    const [inputValue, setInputValue] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const inputRef = useRef<HTMLInputElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const { data: availableTags = [], isLoading } = useApiQuery<TagAttributes[]>(
        ['tags'],
        '/api/v1/tags'
    );

    const filteredTags = availableTags.filter(
        (tag) =>
            tag.name.toLowerCase().includes(inputValue.toLowerCase()) && !tags.includes(tag.name)
    );

    const isNewTag =
        inputValue.trim() &&
        !availableTags.some((tag) => tag.name.toLowerCase() === inputValue.toLowerCase()) &&
        !tags.includes(inputValue.trim());

    const allSuggestions = [
        ...filteredTags,
        ...(isNewTag
            ? [{ id: -1, name: inputValue.trim(), slug: '', color: 'normal' as const }]
            : []),
    ];

    const getTagColorClass = (color: string) => {
        switch (color) {
            case 'yellow':
                return 'badge-secondary border-orange-300 text-orange-300';
            case 'red':
                return 'badge-secondary border-red-500 text-red-500';
            default:
                return 'badge-secondary border-border';
        }
    };

    const getTagColor = (color: string) => {
        switch (color) {
            case 'yellow':
                return 'orange-300';
            case 'red':
                return 'red-500';
            default:
                return 'secondary';
        }
    };

    const addTag = (tagName: string) => {
        const trimmedTag = tagName.trim();
        if (trimmedTag && !tags.includes(trimmedTag)) {
            onChange([...tags, trimmedTag]);
        }
        setInputValue('');
        setIsDropdownOpen(false);
        setHighlightedIndex(-1);
    };

    const removeTag = (tagToRemove: string) => {
        onChange(tags.filter((tag) => tag !== tagToRemove));
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        setInputValue(value);
        setIsDropdownOpen(value.length > 0);
        setHighlightedIndex(-1);
    };

    const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        switch (e.key) {
            case 'Enter':
                e.preventDefault();
                if (highlightedIndex >= 0 && allSuggestions[highlightedIndex]) {
                    addTag(allSuggestions[highlightedIndex].name);
                } else if (inputValue.trim()) {
                    addTag(inputValue.trim());
                }
                break;
            case 'ArrowDown':
                e.preventDefault();
                setHighlightedIndex((prev) => (prev < allSuggestions.length - 1 ? prev + 1 : prev));
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : -1));
                break;
            case 'Escape':
                setIsDropdownOpen(false);
                setHighlightedIndex(-1);
                break;
            default:
                break;
        }
    };

    const handleSuggestionClick = (tag: TagAttributes) => {
        addTag(tag.name);
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                dropdownRef.current &&
                !dropdownRef.current.contains(event.target as Node) &&
                inputRef.current &&
                !inputRef.current.contains(event.target as Node)
            ) {
                setIsDropdownOpen(false);
                setHighlightedIndex(-1);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    return (
        <div className="relative">
            {/* Selected Tags */}
            <div className="flex flex-wrap gap-2 mb-2">
                {tags.map((tag) => {
                    const tagData = availableTags.find((t) => t.name === tag);
                    const colorClass = tagData
                        ? getTagColorClass(tagData.color)
                        : getTagColorClass('normal');

                    return (
                        <span key={tag} className={`flex items-center gap-1 ${colorClass}`}>
                            {tag}
                            {!disabled && (
                                <button
                                    type="button"
                                    onClick={() => removeTag(tag)}
                                    className="ml-1 text-gray-500 hover:text-gray-700 focus:outline-none"
                                    tabIndex={-1}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </span>
                    );
                })}
            </div>

            {/* Input Field */}
            <div className="relative">
                <input
                    ref={inputRef}
                    type="text"
                    value={inputValue}
                    onChange={handleInputChange}
                    onKeyDown={handleInputKeyDown}
                    onFocus={() => inputValue && setIsDropdownOpen(true)}
                    placeholder={t('common:tag_selector_placeholder')}
                    disabled={disabled}
                    className="input"
                />

                {/* Dropdown */}
                {isDropdownOpen && !disabled && (
                    <div
                        ref={dropdownRef}
                        className="absolute z-10 w-full mt-1 card block py-0 max-h-60 overflow-y-auto"
                    >
                        {isLoading && (
                            <div className="p-3 text-center text-muted-foreground">
                                {t('common:tags_loading')}
                            </div>
                        )}

                        {!isLoading && allSuggestions.length === 0 && inputValue && (
                            <div className="p-3 text-center text-muted-foreground">
                                {t('common:no_matching_tags_found')}
                            </div>
                        )}

                        {!isLoading &&
                            allSuggestions.map((tag, index) => (
                                <button
                                    key={tag.id === -1 ? `new-${tag.name}` : tag.id}
                                    type="button"
                                    onClick={() => handleSuggestionClick(tag)}
                                    className={`w-full px-3 py-2 text-left hover:bg-muted focus:bg-muted focus:outline-none flex items-center justify-between ${
                                        index === highlightedIndex ? 'bg-muted' : ''
                                    }`}
                                >
                                    <div className="flex items-center">
                                        {tag.id !== -1 && (
                                            <span
                                                className={`inline-block w-3 h-3 rounded-full mr-2 bg-${getTagColor(
                                                    tag.color
                                                )}`}
                                            />
                                        )}
                                        <span className="text-sm">{tag.name}</span>
                                    </div>
                                    {tag.id === -1 && (
                                        <span className="text-xs text-muted-foreground ml-1">
                                            {t('common:new_tag')}
                                        </span>
                                    )}
                                    {tag.id !== -1 && (
                                        <span className="text-xs text-muted-foreground">
                                            {t('common:existing_tag')}
                                        </span>
                                    )}
                                </button>
                            ))}
                    </div>
                )}
            </div>

            {/* Help text */}
            <div className="mt-1 text-xs text-gray-500">{t('common:tag_selector_help')}</div>
        </div>
    );
};

export default TagSelector;
