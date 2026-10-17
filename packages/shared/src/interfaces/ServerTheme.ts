export interface ServerTheme {
    slug: string;
    meta: {
        version: string;
        name: string;
        description: string;
        author: string;
    };
    colors: {
        light: Record<string, string>;
        dark: Record<string, string>;
    };
    customCSS?: string;
}
