import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import type { TagAttributes } from '@inkami/shared/interfaces/TagAttributes';
import { useApiQuery } from '@/hooks/rq';
import {
    Combobox,
    ComboboxChip,
    ComboboxChips,
    ComboboxChipsInput,
    ComboboxEmpty,
    ComboboxItem,
    ComboboxList,
    ComboboxPopup,
    ComboboxValue,
} from '@/components/ui/combobox';

/**
 * Multi-select for series tags. Suggests existing tags and offers to create
 * the typed text as a new tag when it doesn't exist yet.
 */
export function TagInput({
    value,
    onChange,
}: {
    value: string[];
    onChange: (tags: string[]) => void;
}) {
    const { t } = useTranslation(['common']);
    const [input, setInput] = useState('');
    const { data: tags = [] } = useApiQuery<TagAttributes[]>(['tags'], '/api/v1/tags');

    const typed = input.trim();
    const existing = tags.map((tag) => tag.name);
    const isNew =
        typed.length > 0 &&
        !existing.some((name) => name.toLowerCase() === typed.toLowerCase()) &&
        !value.includes(typed);
    const items = isNew ? [...existing, typed] : existing;

    return (
        <Combobox
            items={items}
            multiple
            autoHighlight
            value={value}
            onValueChange={(next) => {
                onChange(next as string[]);
                setInput('');
            }}
            inputValue={input}
            onInputValueChange={setInput}
        >
            <ComboboxChips>
                <ComboboxValue>
                    {(selected: string[]) => (
                        <>
                            {selected.map((tag) => (
                                <ComboboxChip key={tag} aria-label={tag}>
                                    {tag}
                                </ComboboxChip>
                            ))}
                            <ComboboxChipsInput
                                aria-label={t('common:tag_selector_placeholder')}
                                placeholder={
                                    selected.length > 0
                                        ? undefined
                                        : t('common:tag_selector_placeholder')
                                }
                            />
                        </>
                    )}
                </ComboboxValue>
            </ComboboxChips>
            <ComboboxPopup>
                <ComboboxEmpty>{t('common:no_matching_tags_found')}</ComboboxEmpty>
                <ComboboxList>
                    {(item: string) => (
                        <ComboboxItem key={item} value={item}>
                            {isNew && item === typed ? (
                                <span className="flex items-center gap-2">
                                    <Plus className="size-4 opacity-70" />
                                    {t('common:new_tag')}: “{item}”
                                </span>
                            ) : (
                                item
                            )}
                        </ComboboxItem>
                    )}
                </ComboboxList>
            </ComboboxPopup>
        </Combobox>
    );
}
