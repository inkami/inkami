import React, { ReactNode, useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';

interface PageProps {
    title?: string;
    children: ReactNode;
}

const Page: React.FC<PageProps> = ({ title, children }) => {
    useEffect(() => {
        if (!title) return;
        document.title = title;
    }, [title]);

    useTheme();

    return <>{children}</>;
};

export default Page;
