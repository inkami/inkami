import { useEffect } from 'react';

/** Sets the browser tab title, suffixed with the app name. */
export function useDocumentTitle(title: string | undefined) {
    useEffect(() => {
        document.title = title ? `${title} · Inkami` : 'Inkami';
    }, [title]);
}
