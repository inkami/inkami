import { ImageIcon, ImagePlus } from 'lucide-react';
import type { FC, ChangeEvent } from 'react';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

type DragAndDropFileInputProps = {
    onImageUpload: (e: ChangeEvent<HTMLInputElement>) => void;
    accept?: string;
    label?: string;
    icon?: React.ReactNode;
};

const FileInput: FC<DragAndDropFileInputProps> = ({
    onImageUpload,
    accept = 'image/*',
    label,
    icon,
}) => {
    const { t } = useTranslation('common');
    const [isDragging, setIsDragging] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const handleGlobalDragOver = useCallback((e: DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleGlobalDragLeave = useCallback((e: DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    }, []);

    const handleGlobalDrop = useCallback((e: DragEvent) => {
        e.preventDefault();
        setIsDragging(false);

        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
            const file = files[0];

            if (inputRef.current) {
                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(file);
                inputRef.current.files = dataTransfer.files;

                const event = new Event('change', { bubbles: true });
                inputRef.current.dispatchEvent(event);
            }

            const url = URL.createObjectURL(file);
            setPreviewUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return url;
            });
        }
    }, []);

    const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const url = URL.createObjectURL(file);
            setPreviewUrl((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return url;
            });
        }

        onImageUpload(e);
        setIsDragging(false);
    };

    useEffect(() => {
        window.addEventListener('dragover', handleGlobalDragOver);
        window.addEventListener('dragleave', handleGlobalDragLeave);
        window.addEventListener('drop', handleGlobalDrop);

        return () => {
            window.removeEventListener('dragover', handleGlobalDragOver);
            window.removeEventListener('dragleave', handleGlobalDragLeave);
            window.removeEventListener('drop', handleGlobalDrop);
        };
    }, [handleGlobalDragOver, handleGlobalDragLeave, handleGlobalDrop]);

    useEffect(() => {
        // Cleanup preview URL on unmount
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    return (
        <>
            <label
                className={
                    'relative grow w-full rounded-md border border-input border-solid flex flex-col items-center justify-center gap-2 p-4 cursor-pointer transition-colors ' +
                    (isDragging ? ' border-primary border-dashed' : '')
                }
                htmlFor="file-input"
            >
                <input
                    ref={inputRef}
                    id="file-input"
                    className="hidden"
                    onChange={handleImageUpload}
                    type="file"
                    accept={accept}
                />

                <div className="flex flex-col gap-1.5 items-center p-5 rounded-md bg-background/70 z-10">
                    {icon ?? <ImageIcon className="w-6 h-6 text-muted-foreground" />}
                    <span className="text-sm text-muted-foreground text-center">
                        {label ?? t('common:drop_image_anywhere_or_click_to_upload')}
                    </span>
                </div>

                {previewUrl && (
                    <img
                        src={previewUrl}
                        alt="Preview"
                        className="absolute inset-6 w-[calc(100%-3rem)] h-[calc(100%-3rem)] object-cover rounded-md"
                    />
                )}
            </label>

            {isDragging && (
                <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center pointer-events-none border-primary border-4 rounded-md">
                    <div className="card flex flex-row items-center gap-3 p-6 text-center">
                        <ImagePlus className="w-6 h-6" />
                        <p className="text-lg font-medium">
                            {t('common:drop_image_anywhere_to_upload')}
                        </p>
                    </div>
                </div>
            )}
        </>
    );
};

export default FileInput;
