import { VERSION } from '../../common/version.js';
import { DISABLE_WELCOME_BANNER, PORT } from './env.js';
import logger from './logging/logger.js';

export function printWelcomeBanner() {
    if (DISABLE_WELCOME_BANNER) return;

    logger.info('');
    logger.info('        ⠀⠀⠀⠀⠀⠀⠀⠀⠀⣸⣿⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀');
    logger.info('⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣿⣷⣦⡀⠀⠀⢰⣿⣿⣿⡄⠀⠀⠀⠀⠀⠀⠀⠀⠀ _____       _                   _ ');
    logger.info('⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⣿⣿⣿⣿⣿⣿⣿⣿⣿⣿⣷⠀⠀⠀⠀⠀⠀⠀⠀⠀|_   _|     | |                 (_)');
    logger.info('⠀⠀⠀⠀⠀⠀⣤⠀⠀⠀⢿⣿⣿⣿⣿⣿⣿⣿⠿⣿⣿⣦⡀⠀⠀⠀⠀⠀⠀⠀  | |  _ __ | | ____ _ _ __ ___  _ ');
    logger.info("⠀⠀⠀⠀⠀⠀⢿⡄⠀⢀⣾⣿⣷⣯⣿⣿⣿⣵⣿⣿⣿⠟⠁⠀⠀⠀⠀⠀⠀⠀  | | | '_ \\| |/ / _` | '_ ` _ \\| |");
    logger.info('⠀⠀⠀⠀⠀⠀⠸⣿⣄⡀⠙⠛⠿⣿⣿⣷⣾⣿⣿⡟⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀ _| |_| | | |   < (_| | | | | | | |');
    logger.info('⠀⠀⠀⠀⠀⠀⠀⠹⣿⣿⣷⣶⣤⡈⠻⣿⣿⣿⣿⣿⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀|_____|_| |_|_|\\_\\__,_|_| |_| |_|_|');
    logger.info(`⠀⠀⠀⠀⠀⠀⠀⠀⠈⠻⣿⣿⣿⣿⣦⢻⣿⣿⣿⠏.         v${VERSION} • http://localhost:${PORT}`);
    logger.info('⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠀⠉⠙⠛⠻⠿⠿⠛⠁⠀⠀⠀⠀⠀⠀⠀⠀⠀');
    logger.info('');
}
