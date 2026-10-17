// The app version lives in the root package.json
import pkg from '../../../package.json' with { type: 'json' };

export const VERSION = pkg.version;
