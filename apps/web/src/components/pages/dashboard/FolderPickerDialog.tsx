import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    ArrowUp,
    ChevronRight,
    CircleAlert,
    CornerDownLeft,
    Folder,
    FolderPlus,
} from 'lucide-react';
import type { DirectoryListing } from '@inkami/shared/interfaces/ShelfAttributes';
import { useApiQuery } from '@/hooks/rq';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogPanel,
    DialogPopup,
    DialogTitle,
} from '@/components/ui/dialog';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { ErrorState, LoadingState } from '@/components/common/StateViews';

export function FolderPickerDialog({
    open,
    onOpenChange,
    shelfName,
    onSelect,
    pending,
    error,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    shelfName: string;
    onSelect: (path: string) => void;
    pending: boolean;
    error: Error | null;
}) {
    const { t } = useTranslation(['dashboard', 'common']);
    const [dir, setDir] = useState<string | undefined>();
    const [typedPath, setTypedPath] = useState('');
    const [lastGood, setLastGood] = useState<string | undefined>();

    const listing = useApiQuery<DirectoryListing>(
        ['shelves-browse', { path: dir }],
        '/api/v1/shelves/browse',
        { enabled: open, retry: false, staleTime: 0 }
    );
    const data = listing.data;

    useEffect(() => {
        if (!data) return;
        setTypedPath(data.path);
        setLastGood(data.path);
    }, [data]);

    const goTo = (path: string | undefined) => {
        if (path === undefined || path === data?.path) return;
        setDir(path);
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogPopup className="sm:max-w-xl">
                <DialogHeader>
                    <DialogTitle>{t('dashboard:choose_folder')}</DialogTitle>
                    <DialogDescription>
                        {t('dashboard:choose_folder_description', { name: shelfName })}
                    </DialogDescription>
                </DialogHeader>

                <div className="flex gap-2 px-6 pb-3">
                    <Button
                        variant="outline"
                        size="icon"
                        aria-label={t('dashboard:go_up')}
                        title={t('dashboard:go_up')}
                        disabled={!data?.parent}
                        onClick={() => goTo(data?.parent ?? undefined)}
                    >
                        <ArrowUp />
                    </Button>
                    <form
                        className="flex-1"
                        onSubmit={(e) => {
                            e.preventDefault();
                            const next = typedPath.trim();
                            if (next) goTo(next);
                        }}
                    >
                        <InputGroup>
                            <InputGroupInput
                                className="font-mono"
                                value={typedPath}
                                onChange={(e) => setTypedPath(e.target.value)}
                                aria-label={t('dashboard:folder')}
                                spellCheck={false}
                                autoCapitalize="off"
                                autoCorrect="off"
                            />
                            <InputGroupAddon align="inline-end">
                                <Button
                                    type="submit"
                                    variant="ghost"
                                    size="icon-xs"
                                    aria-label={t('dashboard:go_to_path')}
                                    title={t('dashboard:go_to_path')}
                                >
                                    <CornerDownLeft />
                                </Button>
                            </InputGroupAddon>
                        </InputGroup>
                    </form>
                </div>

                <DialogPanel className="h-80 pt-0! sm:h-96">
                    {listing.isLoading ? (
                        <LoadingState />
                    ) : listing.error || !data ? (
                        <ErrorState error={listing.error ?? t('common:something_went_wrong')}>
                            <Button variant="outline" onClick={() => setDir(lastGood)}>
                                {t('common:back')}
                            </Button>
                        </ErrorState>
                    ) : data.directories.length === 0 ? (
                        <p className="py-16 text-center text-muted-foreground text-sm">
                            {t('dashboard:no_subfolders')}
                        </p>
                    ) : (
                        <ul className="flex flex-col">
                            {data.directories.map((entry) => (
                                <li key={entry.path}>
                                    <button
                                        type="button"
                                        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                                        title={entry.unavailable ?? entry.path}
                                        onClick={() => goTo(entry.path)}
                                    >
                                        <Folder className="size-4 shrink-0 text-muted-foreground" />
                                        <span className="min-w-0 flex-1 truncate">
                                            {entry.name}
                                        </span>
                                        {entry.unavailable && (
                                            <Badge variant="outline" size="sm">
                                                {t('dashboard:folder_in_use')}
                                            </Badge>
                                        )}
                                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </DialogPanel>

                <DialogFooter className="flex-col! items-stretch! gap-3">
                    {(error || data?.unavailable) && (
                        <Alert variant="error">
                            <CircleAlert />
                            <AlertDescription>
                                {error?.message ?? data?.unavailable}
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <DialogClose render={<Button variant="ghost" />}>
                            {t('common:cancel')}
                        </DialogClose>
                        <Button
                            disabled={!data || !!data.unavailable || listing.isFetching}
                            loading={pending}
                            onClick={() => data && onSelect(data.path)}
                        >
                            <FolderPlus />
                            {t('dashboard:add_this_folder')}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogPopup>
        </Dialog>
    );
}
