import { useState, type ComponentType, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
    BookCheck,
    BookX,
    Check,
    Copy,
    Download,
    EllipsisVertical,
    FileMinus2,
    Pen,
    Trash2,
} from 'lucide-react';
import type { ChapterAttributesWithProgress } from '@inkami/shared/interfaces/ChapterAttributes';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import useDeveloperMode from '@/hooks/useDeveloperMode';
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
import { EditChapterDialog } from './EditChapterDialog';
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

export function ChapterCard({
    chapter,
    upNext = false,
    blurred = false,
}: {
    chapter: ChapterAttributesWithProgress;
    upNext?: boolean;
    blurred?: boolean;
}) {
    const { t } = useTranslation(['manga', 'common']);
    const queryClient = useQueryClient();
    const { data: user } = useCurrentUser();
    const [isDeveloperMode] = useDeveloperMode();
    const isAdmin = user?.role === 'admin';

    const [editOpen, setEditOpen] = useState(false);
    const [deleteImageOpen, setDeleteImageOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    const refresh = () =>
        queryClient.invalidateQueries({ queryKey: ['mangaChapters', chapter.manga_id] });
    const onError = (err: Error) =>
        toastManager.add({
            type: 'error',
            title: t('common:something_went_wrong'),
            description: err.message,
        });

    const setProgress = useMutation({
        mutationFn: (currentPage: number) =>
            api.put('/api/v1/reading/chapterProgress', { chapterId: chapter.id, currentPage }),
        onSuccess: () => {
            void refresh();
            void queryClient.invalidateQueries({
                queryKey: ['nextChapterToRead', chapter.manga_id],
            });
            void queryClient.invalidateQueries({ queryKey: ['continueReading'] });
        },
        onError,
    });
    const deleteFirstImage = useMutation({
        mutationFn: () => api.delete(`/api/v1/chapters/${chapter.id}/firstpage`),
        onSuccess: () => void refresh(),
        onError,
    });
    const deleteChapter = useMutation({
        mutationFn: (removeFiles: boolean) =>
            api.delete(`/api/v1/chapters/${chapter.id}?removeFiles=${removeFiles}`),
        onSuccess: () => void refresh(),
        onError,
    });

    const progress =
        chapter.total_pages > 0 ? (chapter.current_page / chapter.total_pages) * 100 : 0;
    const isRead = chapter.total_pages > 0 && chapter.current_page >= chapter.total_pages;
    const title = chapter.title || t('manga:untitled_chapter');
    const readerUrl = `/reader/${chapter.id}?startPage=${chapter.current_page || 0}&from=manga`;

    const renderActions = ({ Item, LinkItem, Separator }: ItemComponents) => (
        <>
            <LinkItem href={`/api/v1/chapters/${chapter.id}/download`} download>
                <Download />
                {t('manga:download_chapter')}
            </LinkItem>
            <Item
                disabled={!chapter.total_pages}
                onClick={() => setProgress.mutate(chapter.total_pages)}
            >
                <BookCheck />
                {t('manga:mark_as_read')}
            </Item>
            <Item onClick={() => setProgress.mutate(0)}>
                <BookX />
                {t('manga:mark_as_unread')}
            </Item>
            {isDeveloperMode && (
                <Item onClick={() => void navigator.clipboard.writeText(chapter.id)}>
                    <Copy />
                    {t('manga:copy_chapter_id')}
                </Item>
            )}
            {isAdmin && (
                <>
                    <Separator />
                    <Item onClick={() => setEditOpen(true)}>
                        <Pen />
                        {t('manga:edit_metadata')}
                    </Item>
                    <Item onClick={() => setDeleteImageOpen(true)}>
                        <FileMinus2 />
                        {t('manga:delete_first_image')}
                    </Item>
                    <Item variant="destructive" onClick={() => setDeleteOpen(true)}>
                        <Trash2 />
                        {t('manga:delete_chapter')}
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
                        src={`/api/v1/chapters/${chapter.id}/cover?v=${chapter.cover_version}`}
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
                                title={t('manga:read')}
                            >
                                <Check className="size-3.5" strokeWidth={3} />
                            </span>
                        ) : (
                            upNext && (
                                <span className="absolute top-1.5 inset-s-1.5 rounded-full bg-primary px-2 py-0.5 font-semibold text-[0.625rem] text-primary-foreground uppercase tracking-wide shadow-sm">
                                    {t('manga:up_next')}
                                </span>
                            )
                        )}
                        <CoverProgress value={progress} />
                    </Cover>
                    <div className="min-w-0 px-0.5 pe-7">
                        <p className="truncate text-sm font-semibold" title={title}>
                            {title}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                            {chapter.chapter_number
                                ? t('manga:chapter_num', { num: chapter.chapter_number })
                                : t('manga:no_chapter_num')}
                        </p>
                    </div>
                </Link>

                <Menu>
                    <MenuTrigger
                        render={
                            <Button
                                variant="ghost"
                                size="icon-sm"
                                className="absolute inset-e-0 bottom-0.5 text-muted-foreground"
                                aria-label={t('manga:chapter_options')}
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
                    <EditChapterDialog
                        chapter={chapter}
                        open={editOpen}
                        onOpenChange={setEditOpen}
                    />
                    <ConfirmDeleteDialog
                        open={deleteImageOpen}
                        onOpenChange={setDeleteImageOpen}
                        title={t('manga:confirm_delete_first_image')}
                        description={t('manga:confirm_delete_first_image_description')}
                        onConfirm={() => deleteFirstImage.mutate()}
                    />
                    <ConfirmDeleteDialog
                        open={deleteOpen}
                        onOpenChange={setDeleteOpen}
                        title={t('manga:delete_chapter')}
                        description={t('manga:confirm_delete_chapter_description')}
                        fileOptionLabel={t('manga:delete_local_files_when_deleting_chapter')}
                        onConfirm={(removeFiles) => deleteChapter.mutate(removeFiles)}
                    />
                </>
            )}
        </ContextMenu>
    );
}
