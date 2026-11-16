import { useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    BookCheck,
    BookX,
    Check,
    Download,
    EllipsisVertical,
    FileMinus2,
    Pen,
    Trash2,
} from 'lucide-react';
import type { BookAttributesWithProgress } from '@inkami/shared/interfaces/BookAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { bookLabel } from '@/lib/bookLabel';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { Button } from '@/components/ui/button';
import {
    Menu,
    MenuItem,
    MenuLinkItem,
    MenuPopup,
    MenuSeparator,
    MenuTrigger,
} from '@/components/ui/menu';
import {
    ContextMenu,
    ContextMenuItem,
    ContextMenuLinkItem,
    ContextMenuPopup,
    ContextMenuSeparator,
    ContextMenuTrigger,
} from '@/components/ui/context-menu';
import { toastManager } from '@/components/ui/toast';
import { Cover, CoverProgress } from '@/components/common/Cover';
import { EditBookDialog } from './EditBookDialog';
import { ConfirmDeleteDialog } from './ConfirmDialog';

interface ItemComponents {
    Item: ComponentType<{
        onClick?: () => void;
        disabled?: boolean;
        variant?: 'default' | 'destructive';
        children: ReactNode;
    }>;
    LinkItem: ComponentType<{ href: string; download?: boolean; children: ReactNode }>;
    Separator: ComponentType;
}

const menuItems: ItemComponents = {
    Item: MenuItem,
    LinkItem: MenuLinkItem,
    Separator: MenuSeparator,
};
const contextMenuItems: ItemComponents = {
    Item: ContextMenuItem,
    LinkItem: ContextMenuLinkItem,
    Separator: ContextMenuSeparator,
};

export function BookCard({
    book,
    upNext = false,
    blurred = false,
}: {
    book: BookAttributesWithProgress;
    upNext?: boolean;
    blurred?: boolean;
}) {
    const { t } = useTranslation(['series', 'common']);
    const queryClient = useQueryClient();
    const { data: user } = useCurrentUser();
    const isAdmin = user?.role === 'admin';

    const [editOpen, setEditOpen] = useState(false);
    const [deleteImageOpen, setDeleteImageOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: ['seriesBooks', book.series_id] });
    const onError = (err: Error) =>
        toastManager.add({
            type: 'error',
            title: t('common:something_went_wrong'),
            description: err.message,
        });

    const setProgress = useMutation({
        mutationFn: (completed: boolean) =>
            api.put('/api/v1/reading/progress', {
                bookId: book.id,
                page: completed ? book.total_pages : 0,
                completed,
            }),
        onSuccess: () => {
            void refresh();
            void queryClient.invalidateQueries({ queryKey: ['nextBook', book.series_id] });
            void queryClient.invalidateQueries({ queryKey: ['continueReading'] });
            void queryClient.invalidateQueries({ queryKey: ['series', 'home'] });
        },
        onError,
    });
    const deleteFirstImage = useMutation({
        mutationFn: () => api.delete(`/api/v1/books/${book.id}/cover`),
        onSuccess: () => void refresh(),
        onError,
    });
    const deleteBook = useMutation({
        mutationFn: (removeFiles: boolean) =>
            api.delete(`/api/v1/books/${book.id}?removeFiles=${removeFiles}`),
        onSuccess: () => void refresh(),
        onError,
    });

    const progress = book.progression * 100;
    const isRead = book.completed;
    const label = bookLabel(t, book);
    const title = book.title || label;
    const readerUrl = `/reader/${book.id}?startPage=${book.page || 0}&from=series`;

    const renderActions = ({ Item, LinkItem, Separator }: ItemComponents) => (
        <>
            <LinkItem href={`/api/v1/books/${book.id}/download`} download>
                <Download />
                {t('series:download_chapter')}
            </LinkItem>
            <Item onClick={() => setProgress.mutate(true)}>
                <BookCheck />
                {t('series:mark_as_read')}
            </Item>
            <Item onClick={() => setProgress.mutate(false)}>
                <BookX />
                {t('series:mark_as_unread')}
            </Item>
            {isAdmin && (
                <>
                    <Separator />
                    <Item onClick={() => setEditOpen(true)}>
                        <Pen />
                        {t('series:edit_metadata')}
                    </Item>
                    <Item onClick={() => setDeleteImageOpen(true)}>
                        <FileMinus2 />
                        {t('series:delete_first_image')}
                    </Item>
                    <Item variant="destructive" onClick={() => setDeleteOpen(true)}>
                        <Trash2 />
                        {t('series:delete_chapter')}
                    </Item>
                </>
            )}
        </>
    );

    return (
        <ContextMenu>
            <ContextMenuTrigger className="group relative flex flex-col gap-2">
                <Link
                    to={readerUrl}
                    className="flex flex-col gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                    <Cover
                        src={`/api/v1/books/${book.id}/cover?v=${book.cover_version}`}
                        alt={title}
                        blurred={blurred}
                        className={cn(
                            isRead && 'opacity-55 saturate-50',
                            upNext && 'ring-2 ring-primary ring-offset-2 ring-offset-background'
                        )}
                    >
                        {isRead ? (
                            <span
                                className="absolute top-1.5 inset-e-1.5 flex size-5 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm backdrop-blur-sm"
                                title={t('series:read')}
                            >
                                <Check className="size-3.5" strokeWidth={3} />
                            </span>
                        ) : (
                            upNext && (
                                <span className="absolute top-1.5 inset-s-1.5 rounded-full bg-primary px-2 py-0.5 font-semibold text-[0.625rem] text-primary-foreground uppercase tracking-wide shadow-sm">
                                    {t('series:up_next')}
                                </span>
                            )
                        )}
                        <CoverProgress value={progress} />
                    </Cover>
                    <div className="min-w-0 px-0.5 pe-7">
                        <p className="truncate text-sm font-semibold" title={title}>
                            {title}
                        </p>
                        {book.title && (
                            <p className="truncate text-xs text-muted-foreground">{label}</p>
                        )}
                    </div>
                </Link>

                <Menu>
                    <MenuTrigger
                        render={
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className={cn(
                                    'absolute inset-e-0 text-muted-foreground',
                                    book.title
                                        ? 'bottom-2.5 sm:bottom-3'
                                        : '-bottom-1.5 sm:-bottom-1'
                                )}
                                aria-label={t('series:chapter_options')}
                            />
                        }
                    >
                        <EllipsisVertical />
                    </MenuTrigger>
                    <MenuPopup align="end">{renderActions(menuItems)}</MenuPopup>
                </Menu>
            </ContextMenuTrigger>
            <ContextMenuPopup side="bottom" align="end">
                {renderActions(contextMenuItems)}
            </ContextMenuPopup>

            {isAdmin && (
                <>
                    <EditBookDialog book={book} open={editOpen} onOpenChange={setEditOpen} />
                    <ConfirmDeleteDialog
                        open={deleteImageOpen}
                        onOpenChange={setDeleteImageOpen}
                        title={t('series:confirm_delete_first_image')}
                        description={t('series:confirm_delete_first_image_description')}
                        onConfirm={() => deleteFirstImage.mutate()}
                    />
                    <ConfirmDeleteDialog
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        title={t('series:delete_chapter')}
                        description={t('series:confirm_delete_chapter_description')}
                        fileOptionLabel={t('series:delete_local_files_when_deleting_chapter')}
                        onConfirm={(removeFiles) => deleteBook.mutate(removeFiles)}
                    />
                </>
            )}
        </ContextMenu>
    );
}
