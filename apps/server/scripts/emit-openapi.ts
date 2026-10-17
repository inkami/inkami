import fs from 'node:fs';
import path from 'node:path';

import { openapiSpec } from '../src/apiDocs.js';

// Written to the repository root, where the release workflow picks it up.
const out = path.resolve(import.meta.dirname, '..', '..', '..', 'openapi.json');
fs.writeFileSync(out, JSON.stringify(openapiSpec, null, 2));
console.log(`Wrote ${out}`);
