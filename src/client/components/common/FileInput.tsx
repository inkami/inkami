import { File, ImageIcon, ImagePlus, XIcon } from 'lucide-react';
import type { FC, ChangeEvent } from 'react';
import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

type DragAndDropFileInputProps = {
    onImageUpload: (e: ChangeEvent<HTMLInputElement>) => void;
    accept?: string;
    multiple?: boolean;
    label?: string;
    icon?: React.ReactNode;
    /** Whether to allow removing files from the upload list */
    allowRemove?: boolean;
};

const humanBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

interface FilePreview {
    url: string | null;
    name: string;
    size: string;
}

const FileInput: FC<DragAndDropFileInputProps> = ({
    onImageUpload,
    accept = 'image/*',
    multiple = false,
    label,
    icon,
    allowRemove = false,
}) => {
    const { t } = useTranslation('common');
    const [isDragging, setIsDragging] = useState(false);
    const [filePreviews, setFilePreviews] = useState<FilePreview[]>([]);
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
        if (!files || files.length === 0) return;

        const actualFiles = multiple ? files : [files[0]];

        const filteredFiles = Array.from(actualFiles).filter((file) => {
            if (accept) {
                return file.type.match(accept.replace('*', '.*'));
            }
            return true;
        });

        if (filteredFiles.length === 0) return;

        const newFilePreviews: FilePreview[] = [];

        filteredFiles.forEach((file) => {
            newFilePreviews.push({
                url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
                name: file.name,
                size: humanBytes(file.size),
            });
        });

        setFilePreviews(newFilePreviews);

        if (inputRef.current) {
            const dataTransfer = new DataTransfer();
            filteredFiles.forEach((file) => dataTransfer.items.add(file));
            inputRef.current.files = dataTransfer.files;
            onImageUpload({ target: inputRef.current } as ChangeEvent<HTMLInputElement>);
        }
    }, []);

    const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        const newFilePreviews: FilePreview[] = [];

        Array.from(files).forEach((file) => {
            newFilePreviews.push({
                url: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
                name: file.name,
                size: humanBytes(file.size),
            });
        });

        setFilePreviews(newFilePreviews);

        onImageUpload(e);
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
        // Cleanup preview URLs on unmount
        return () => {
            filePreviews.forEach((preview) => {
                if (preview.url) URL.revokeObjectURL(preview.url);
            });
        };
    }, [filePreviews]);

    const removeFileFromUpload = (fileName: string) => {
        setFilePreviews((prevPreviews) =>
            prevPreviews.filter((preview) => preview.name !== fileName)
        );

        if (inputRef.current) {
            const dataTransfer = new DataTransfer();
            Array.from(inputRef.current.files || []).forEach((file) => {
                if (file.name !== fileName) {
                    dataTransfer.items.add(file);
                }
            });
            inputRef.current.files = dataTransfer.files;
        }

        onImageUpload({ target: inputRef.current! } as ChangeEvent<HTMLInputElement>);
    };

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
                    multiple={multiple}
                />

                {filePreviews.length < 1 && (
                    <div
                        className={
                            'flex flex-col gap-1.5 items-center p-5 rounded-md bg-background/70 z-10'
                        }
                    >
                        {icon ?? <ImageIcon className="w-6 h-6 text-muted-foreground" />}
                        <span className="text-sm text-muted-foreground text-center">
                            {label ?? t('common:drop_image_anywhere_or_click_to_upload')}
                        </span>
                    </div>
                )}

                {filePreviews.length > 0 && (
                    <div className="w-full flex flex-col gap-3">
                        <span className="text-sm text-muted-foreground">
                            {label ?? t('common:drop_image_anywhere_or_click_to_upload')}
                        </span>
                        {filePreviews.map((preview, index) => (
                            <div
                                key={index}
                                className=" flex items-center gap-3 rounded-md bg-muted/10 border border-muted border-dashed p-4 text-center"
                            >
                                {preview.url ? (
                                    <img
                                        src={preview.url}
                                        alt="Preview"
                                        className="h-8 max-w-25 object-contain rounded-md"
                                    />
                                ) : (
                                    <File className="text-muted-foreground h-5 w-5" />
                                )}
                                <p className="text-sm text-muted-foreground">
                                    {preview.name} ({preview.size})
                                </p>
                                {allowRemove && (
                                    <button
                                        type="button"
                                        className="ml-auto text-muted-foreground hover:text-destructive cursor-pointer"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            removeFileFromUpload(preview.name);
                                        }}
                                    >
                                        <XIcon className="h-5 w-5" />
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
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
