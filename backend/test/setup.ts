import { readFileSync } from 'node:fs';
import path from 'node:path';
import 'reflect-metadata';

const envFile = readFileSync(path.resolve(__dirname, '../.env.test'), 'utf8');
for (const line of envFile.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const index = trimmed.indexOf('=');
  if (index === -1) continue;
  process.env[trimmed.slice(0, index)] = trimmed.slice(index + 1);
}
process.env.NODE_ENV = 'test';
