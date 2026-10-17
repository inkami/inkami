import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

// https://vitejs.dev/config/
export default defineConfig({
    // The server starts Vite from apps/server, so the root has to be explicit.
    root: fileURLToPath(new URL('.', import.meta.url)),
    plugins: [tailwindcss(), react()],
    server: {
        allowedHosts: ['mbjan.local', 'mbjan-2.local'],
    },
});
