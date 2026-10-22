import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import {
    BookKinds,
    type BookAttributesWithProgress,
    type BookKind,
} from '@inkami/shared/interfaces/BookAttributes';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Form } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectItem,
    SelectPopup,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { toastManager } from '@/components/ui/toast';
import { bookLabel } from '@/lib/bookLabel';

function toDateInput(date: string | Date | null | undefined) {
    if (!date) return '';
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const toNumber = (value: string) => (value === '' ? null : Number(value));

function EditBookForm({ book, onDone }: { book: BookAttributesWithProgress; onDone: () => void }) {
    const { t } = useTranslation(['series', 'common']);
    const queryClient = useQueryClient();
    const [title, setTitle] = useState(book.title || '');
    const [kind, setKind] = useState<BookKind>(book.kind);
    const [volume, setVolume] = useState(book.volume_number?.toString() ?? '');
    const [chapterStart, setChapterStart] = useState(book.chapter_start?.toString() ?? '');
    const [chapterEnd, setChapterEnd] = useState(
        book.chapter_end != null && book.chapter_end !== book.chapter_start
            ? book.chapter_end.toString()
            : ''
    );
    const [releaseDate, setReleaseDate] = useState(toDateInput(book.release_date));
    const kindItems = BookKinds.map((value) => ({
        value,
        label: t(`common:book_kind_${value}`),
    }));

    const save = useMutation({
        mutationFn: () =>
            api.patch(`/api/v1/books/${book.id}`, {
                title: title.trim() || null,
                kind,
                volume_number: toNumber(volume),
                chapter_start: toNumber(chapterStart),
                chapter_end: toNumber(chapterEnd) ?? toNumber(chapterStart),
                release_date: releaseDate || null,
            }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['seriesBooks', book.series_id] });
            void queryClient.invalidateQueries({ queryKey: ['nextBook', book.series_id] });
            toastManager.add({ type: 'success', title: t('common:saved') });
            onDone();
        },
    });

    return (
        <Form
            className="contents"
            onSubmit={(e) => {
                e.preventDefault();
                save.mutate();
            }}
        >
            <DialogPanel className="grid gap-4">
                {save.error && (
                    <Alert variant="error">
                        <CircleAlert />
                        <AlertDescription>{save.error.message}</AlertDescription>
                    </Alert>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field>
                        <FieldLabel>{t('series:edit_chapter_title')}</FieldLabel>
                        <Input
                            value={title}
                            placeholder={bookLabel(t, book)}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('series:edit_chapter_release_date')}</FieldLabel>
                        <Input
                            type="date"
                            value={releaseDate}
                            onChange={(e) => setReleaseDate(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('series:edit_book_kind')}</FieldLabel>
                        <Select
                            items={kindItems}
                            value={kind}
                            onValueChange={(v) => v != null && setKind(v as BookKind)}
                        >
                            <SelectTrigger className="w-full">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectPopup>
                                {kindItems.map((item) => (
                                    <SelectItem key={item.value} value={item.value}>
                                        {item.label}
                                    </SelectItem>
                                ))}
                            </SelectPopup>
                        </Select>
                    </Field>
                    <Field>
                        <FieldLabel>{t('series:edit_chapter_volume_number')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={volume}
                            placeholder={t('series:edit_chapter_volume_number_placeholder')}
                            onChange={(e) => setVolume(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('series:edit_chapter_start')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={chapterStart}
                            onChange={(e) => setChapterStart(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('series:edit_chapter_end')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={chapterEnd}
                            placeholder={t('series:edit_chapter_end_placeholder')}
                            onChange={(e) => setChapterEnd(e.target.value)}
                        />
                    </Field>
                </div>
            </DialogPanel>
            <DialogFooter>
                <DialogClose render={<Button variant="ghost" />}>{t('common:cancel')}</DialogClose>
                <Button type="submit" loading={save.isPending}>
                    {t('common:save_changes')}
                </Button>
            </DialogFooter>
        </Form>
    );
}

export function EditBookDialog({
    book,
    open,
    onOpenChange,
}: {
    book: BookAttributesWithProgress;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['series']);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{t('series:edit_chapter_data')}</DialogTitle>
                </DialogHeader>
                <EditBookForm book={book} onDone={() => onOpenChange(false)} />
            </DialogPopup>
        </Dialog>
    );
}
