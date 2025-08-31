import fs from 'node:fs';
import path from 'node:path';

import { openapiSpec } from '../src/server/apiDocs.js';

const out = path.resolve(process.cwd(), 'openapi.json');
fs.writeFileSync(out, JSON.stringify(openapiSpec, null, 2));
console.log(`Wrote ${out}`);
