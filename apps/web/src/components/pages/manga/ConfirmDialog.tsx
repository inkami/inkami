import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
    AlertDialog,
    AlertDialogClose,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogPopup,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

/**
 * Confirmation for destructive actions. With `fileOptionLabel`, it also offers
 * a checkbox to delete the files on disk and passes the choice to `onConfirm`.
 */
export function ConfirmDeleteDialog({
    open,
    onOpenChange,
    title,
    description,
    fileOptionLabel,
    onConfirm,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: ReactNode;
    fileOptionLabel?: string;
    onConfirm: (removeFiles: boolean) => void;
}) {
    const { t } = useTranslation(['common']);
    const [removeFiles, setRemoveFiles] = useState(false);

    return (
        <AlertDialog
            open={open}
            onOpenChange={(next) => {
                if (!next) setRemoveFiles(false);
                onOpenChange(next);
            }}
        >
            <AlertDialogPopup>
                <AlertDialogHeader>
                    <AlertDialogTitle>{title}</AlertDialogTitle>
                    <AlertDialogDescription>{description}</AlertDialogDescription>
                    {fileOptionLabel && (
                        <Label className="mt-2">
                            <Checkbox
                                checked={removeFiles}
                                onCheckedChange={(checked) => setRemoveFiles(checked === true)}
                            />
                            {fileOptionLabel}
                        </Label>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogClose render={<Button variant="ghost" />}>
                        {t('common:cancel')}
                    </AlertDialogClose>
                    <AlertDialogClose
                        render={<Button variant="destructive" />}
                        onClick={() => onConfirm(removeFiles)}
                    >
                        {t('common:confirm_delete')}
                    </AlertDialogClose>
                </AlertDialogFooter>
            </AlertDialogPopup>
        </AlertDialog>
    );
}
