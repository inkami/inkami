import { useEffect } from 'react';
import { useBranding } from './useBranding';

/** Sets the browser tab title, suffixed with the server name. */
export function useDocumentTitle(title: string | undefined) {
    const { name } = useBranding();
    useEffect(() => {
        document.title = [title, name].filter(Boolean).join(' · ') || 'Inkami';
    }, [title, name]);
}
