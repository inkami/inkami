import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleAlert } from 'lucide-react';
import type { ChapterAttributesWithProgress } from '@inkami/shared/interfaces/ChapterAttributes';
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
import { toastManager } from '@/components/ui/toast';

function toDateInput(date: string | Date | null | undefined) {
    if (!date) return '';
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function EditChapterForm({
    chapter,
    onDone,
}: {
    chapter: ChapterAttributesWithProgress;
    onDone: () => void;
}) {
    const { t } = useTranslation(['manga', 'common']);
    const queryClient = useQueryClient();
    const [title, setTitle] = useState(chapter.title || '');
    const [volume, setVolume] = useState(chapter.volume_number?.toString() ?? '');
    const [number, setNumber] = useState(chapter.chapter_number.toString());
    const [releaseDate, setReleaseDate] = useState(toDateInput(chapter.release_date));

    const save = useMutation({
        mutationFn: () =>
            api.patch(`/api/v1/chapters/${chapter.id}`, {
                title: title.trim() || null,
                volume_number: volume === '' ? null : Number(volume),
                chapter_number: number === '' ? undefined : Number(number),
                release_date: releaseDate || null,
            }),
        onSuccess: () => {
            void queryClient.invalidateQueries({ queryKey: ['mangaChapters', chapter.manga_id] });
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
                        <FieldLabel>{t('manga:edit_chapter_title')}</FieldLabel>
                        <Input
                            value={title}
                            placeholder={`Ch. ${chapter.chapter_number}`}
                            onChange={(e) => setTitle(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('manga:edit_chapter_release_date')}</FieldLabel>
                        <Input
                            type="date"
                            value={releaseDate}
                            onChange={(e) => setReleaseDate(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('manga:edit_chapter_volume_number')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="numeric"
                            value={volume}
                            placeholder={t('manga:edit_chapter_volume_number_placeholder')}
                            onChange={(e) => setVolume(e.target.value)}
                        />
                    </Field>
                    <Field>
                        <FieldLabel>{t('manga:edit_chapter_number')}</FieldLabel>
                        <Input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            value={number}
                            onChange={(e) => setNumber(e.target.value)}
                            required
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

export function EditChapterDialog({
    chapter,
    open,
    onOpenChange,
}: {
    chapter: ChapterAttributesWithProgress;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const { t } = useTranslation(['manga']);
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>{t('manga:edit_chapter_data')}</DialogTitle>
                </DialogHeader>
                <EditChapterForm chapter={chapter} onDone={() => onOpenChange(false)} />
            </DialogPopup>
        </Dialog>
    );
}
