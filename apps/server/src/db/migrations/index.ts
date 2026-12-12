import type { Migration } from './types.js';
import { baseline } from './0001-baseline.js';

export const migrations: Migration[] = [baseline];
