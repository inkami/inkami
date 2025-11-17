import os from 'os';
import path from 'path';
import { mkdirSync, writeFileSync } from 'fs';

// Create isolated temp dirs for tests and expose them via env vars
const base = path.join(os.tmpdir(), `inkami-test-${Date.now()}`);
const dataPath = path.join(base, 'data');
const configPath = path.join(base, 'config');

mkdirSync(dataPath, { recursive: true });
mkdirSync(configPath, { recursive: true });
mkdirSync(path.join(configPath, 'logs'), { recursive: true });

writeFileSync(path.join(configPath, 'logs', 'combined.log'), '');

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.DATA_PATH = process.env.DATA_PATH || dataPath;
process.env.CONFIG_PATH = process.env.CONFIG_PATH || configPath;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

process.env.DISABLE_WELCOME_BANNER = 'true';
