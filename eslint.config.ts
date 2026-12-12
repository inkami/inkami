import { defineConfig } from 'eslint/config';
import { fixupPluginRules } from '@eslint/compat';
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import prettier from 'eslint-plugin-prettier';
import configPrettier from 'eslint-config-prettier';

// eslint-plugin-react still calls context methods that ESLint 10 removed
const compatReact = fixupPluginRules(react);

export default defineConfig([
    {
        ignores: [
            '**/dist/**',
            'build/**',
            '.vscode/**',
            '.idea/**',
            '.github/**',
            'pnpm-lock.yaml',
            'packages/shared/locales/**',
            'apps/web/src/components/ui/**',
        ],
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        ...react.configs.flat.recommended,
        plugins: { react: compatReact },
    },

    {
        files: ['**/*.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
        languageOptions: {
            globals: { ...globals.browser, ...globals.node },
            parserOptions: { ecmaFeatures: { jsx: true } },
        },
        settings: { react: { version: 'detect' } },
        plugins: { prettier, react: compatReact },
        rules: {
            'react/react-in-jsx-scope': 'off',
            'react/jsx-uses-react': 'off',
            'react/prop-types': 'off',
            'prettier/prettier': 'error',
            '@typescript-eslint/no-explicit-any': 'off',
        },
    },
    configPrettier,
]);
