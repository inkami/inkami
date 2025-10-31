import { ServerTheme } from '../../../common/interfaces/ServerTheme.js';
import fs from 'fs';
import { builtinThemesPath, themeSchemaPath, themesPath } from '../../util/paths.js';
import path from 'path';
import { Ajv } from 'ajv';
import addFormats from 'ajv-formats';
import logger from '../../util/logging/logger.js';

export class ThemeManager {
    private static ajvInstance: Ajv | null = null;
    private static schema: any;

    static {
        this.ajvInstance = new Ajv();
        addFormats.default(this.ajvInstance);
        this.schema = JSON.parse(fs.readFileSync(themeSchemaPath, 'utf-8'));
        if (!fs.existsSync(themesPath)) fs.mkdirSync(themesPath, { recursive: true });
    }

    public static getThemeSchema(): any {
        if (!this.schema) this.schema = JSON.parse(fs.readFileSync(themeSchemaPath, 'utf-8'));
        return this.schema;
    }

    public static validateThemeFile(filePath: string): boolean {
        if (!this.ajvInstance) return false;
        const themeData = fs.readFileSync(filePath, 'utf-8');
        const theme = JSON.parse(themeData);
        const validate = this.ajvInstance.compile(this.schema);
        const valid = validate(theme);
        return valid;
    }

    public static getThemes(): { builtin: ServerTheme[]; custom: ServerTheme[] } {
        const builtinThemes = fs
            .readdirSync(builtinThemesPath)
            .filter((file) => file.endsWith('.json'))
            .map((file) => {
                const themeData = fs.readFileSync(path.join(builtinThemesPath, file), 'utf-8');
                return JSON.parse(themeData) as any;
            })
            .filter((theme) => {
                if (!this.ajvInstance) return false;
                const validate = this.ajvInstance.compile(this.schema);
                const valid = validate(theme);
                if (!valid) {
                    logger.warn(
                        `Invalid theme schema for built-in theme ${theme.name}:`,
                        validate.errors
                    );
                }
                return valid;
            }) as ServerTheme[];

        const customThemes = fs
            .readdirSync(themesPath)
            .filter((file) => file.endsWith('.json'))
            .map((file) => {
                const themeData = fs.readFileSync(path.join(themesPath, file), 'utf-8');
                return JSON.parse(themeData) as any;
            })
            .filter((theme) => {
                if (!this.ajvInstance) return false;
                const validate = this.ajvInstance.compile(this.schema);
                const valid = validate(theme);
                if (!valid) {
                    logger.warn(
                        `Invalid theme schema for custom theme ${theme.name}:`,
                        validate.errors
                    );
                }
                return valid;
            }) as ServerTheme[];

        return {
            builtin: builtinThemes,
            custom: customThemes,
        };
    }
}
