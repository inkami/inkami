import { useTranslation } from 'react-i18next';
import { useApiQuery } from '../../../hooks/rq';
import { ServerTheme } from '../../../../common/interfaces/ServerTheme';
import { LoadingDisplay } from '../../common/LoadingDisplay';
import { ErrorDisplay } from '../../common/ErrorDisplay';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { File, Paintbrush, Plus } from 'lucide-react';
import { useState } from 'react';
import Modal from '../../common/Modal';
import FileInput from '../../common/FileInput';
import { FormErrorBox } from '../../common/FormErrorBox';

async function setActiveTheme(themeSlug: string) {
    const res = await fetch('/api/v1/themes/activeTheme', {
        method: 'PUT',
        headers: {
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ slug: themeSlug }),
    });

    if (!res.ok) {
        const text = await res.json().catch(() => '');
        throw new Error(
            text.error || `Failed to set active theme: ${res.status} ${res.statusText} ${text}`
        );
    }

    return (await res.json()) as ServerTheme | null;
}

async function uploadCustomTheme(file: File) {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch('/api/v1/themes', {
        method: 'POST',
        body: formData,
    });

    if (!res.ok) {
        const text = await res.json().catch(() => '');
        throw new Error(
            text.error ?? `Failed to upload custom theme: ${res.status} ${res.statusText} ${text}`
        );
    }

    return (await res.json()) as { message: string };
}

const BrandingSection = () => {
    const { t } = useTranslation(['dashboard', 'common']);
    const queryClient = useQueryClient();

    const [addThemeModalOpen, setAddThemeModalOpen] = useState(false);
    const [themeSelectError, setThemeSelectError] = useState<string | null>(null);
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const {
        data: themes,
        isLoading: themesLoading,
        error: themesError,
    } = useApiQuery<{ builtin: ServerTheme[]; custom: ServerTheme[] }>(
        ['themes'],
        '/api/v1/themes'
    );

    const { data: activeTheme } = useApiQuery<ServerTheme | null>(
        ['activeTheme'],
        '/api/v1/themes/activeTheme'
    );

    const handleThemeSelect = useMutation<ServerTheme | null, Error, string>({
        mutationFn: (themeSlug: string) => setActiveTheme(themeSlug),
        onMutate: () => {
            setThemeSelectError(null);
        },
        onSuccess: () => {
            setThemeSelectError(null);
            queryClient.invalidateQueries({ queryKey: ['activeTheme'] });
            try {
                window.dispatchEvent(new Event('themechange'));
            } catch (err) {
                console.warn('Could not dispatch themechange event', err);
            }
        },
        onError: (error) => {
            setThemeSelectError(error.message);
        },
    });

    const handleThemeUpload = useMutation<{ message: string }, Error, File>({
        mutationFn: (file: File) => uploadCustomTheme(file),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['themes'] });
            setUploadFile(null);
            setAddThemeModalOpen(false);
            setUploadError(null);
        },
        onError: (error) => {
            setUploadError(error.message);
        },
    });

    const closeUploadModal = () => {
        setUploadFile(null);
        setUploadError(null);
        setAddThemeModalOpen(false);
    };

    return (
        <section>
            <h2 className="text-2xl font-semibold pb-3 mb-6 border-b-2 divider-color w-full">
                {t('dashboard:section_branding')}
            </h2>
            <section>
                <h3 className="text-xl font-semibold mb-4 flex items-center gap-2">
                    <Paintbrush />
                    {t('dashboard:available_themes')}
                </h3>
                {themesLoading && <LoadingDisplay />}
                {themesError && <ErrorDisplay error={themesError} />}
                {themeSelectError && <FormErrorBox className="mb-4" error={themeSelectError} />}
                {themes && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        {themes.builtin.map((theme) => (
                            <button
                                key={theme.slug}
                                className={`card p-4 gap-0 flex flex-col items-start text-start cursor-pointer ${activeTheme && activeTheme.slug === theme.slug ? 'border-primary' : 'hover:border-accent'}`}
                                onClick={() => handleThemeSelect.mutate(theme.slug)}
                            >
                                <h4 className="text-lg font-semibold mb-0.5">{theme.meta.name}</h4>
                                <p className="text-sm text-muted-foreground">
                                    {theme.meta.description}
                                </p>
                            </button>
                        ))}
                        {themes.custom.map((theme) => (
                            <button
                                key={theme.slug}
                                className={`card p-4 gap-0 flex flex-col items-start text-start cursor-pointer ${activeTheme && activeTheme.slug === theme.slug ? 'border-primary' : 'hover:border-accent'}`}
                                onClick={() => handleThemeSelect.mutate(theme.slug)}
                            >
                                <h4 className="text-lg font-medium">{theme.meta.name}</h4>
                                <p className="text-sm text-muted-foreground">
                                    {theme.meta.description}
                                </p>
                            </button>
                        ))}
                        <button
                            className="card p-4 py-6 gap-0 flex flex-col items-center justify-center border-dashed cursor-pointer text-muted-foreground hover:border-accent"
                            onClick={() => setAddThemeModalOpen(true)}
                        >
                            <Plus />
                            {t('dashboard:add_custom_theme')}
                        </button>
                    </div>
                )}
            </section>

            <Modal isOpen={addThemeModalOpen} onClose={closeUploadModal}>
                <h2 className="text-2xl font-semibold">{t('dashboard:add_custom_theme')}</h2>
                {uploadError && <FormErrorBox className="mb-4" error={uploadError} />}
                <FileInput
                    onImageUpload={async (e) => {
                        const f = e.target.files?.[0] || null;
                        setUploadFile(f);
                    }}
                    accept="application/json"
                    label={t('dashboard:upload_theme_label')}
                    icon={<File className="text-muted-foreground" />}
                />
                <div className="flex items-center justify-end gap-2">
                    <button className="btn-secondary" onClick={closeUploadModal}>
                        {t('common:cancel')}
                    </button>
                    <button
                        className="btn-primary"
                        disabled={!uploadFile}
                        onClick={() => {
                            if (uploadFile) handleThemeUpload.mutate(uploadFile);
                        }}
                    >
                        {t('dashboard:upload')}
                    </button>
                </div>
            </Modal>
        </section>
    );
};

export default BrandingSection;
