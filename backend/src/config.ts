import { assertMesigoDatabase } from '@mesigo/shared';

export type AppConfig = {
  databaseUrl: string;
  dataKey: Buffer;
  cookieSecure: boolean;
  webOrigin: string;
  port: number;
  nodeEnv: string;
  sessionMs: number;
};

const WEAK_KEYS = new Set(['1'.repeat(64), '0'.repeat(64)]);

let cached: AppConfig | undefined;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const databaseUrl = process.env.DATABASE_URL ?? '';
  assertMesigoDatabase(databaseUrl);
  const hex = (process.env.MESIGO_DATA_KEY ?? '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) {
    throw new Error('MESIGO_DATA_KEY must be 64 hex characters');
  }
  const nodeEnv = process.env.NODE_ENV ?? 'development';
  if (nodeEnv === 'production' && WEAK_KEYS.has(hex)) {
    throw new Error('Refusing a known test data key in production');
  }
  const cookieSecure = process.env.MESIGO_COOKIE_SECURE === 'true';
  if (nodeEnv === 'production' && !cookieSecure) {
    throw new Error('MESIGO_COOKIE_SECURE must be true in production');
  }
  const port = Number(process.env.PORT ?? 4100);
  if (!Number.isInteger(port) || port < 1) {
    throw new Error('PORT is not valid');
  }
  cached = {
    databaseUrl,
    dataKey: Buffer.from(hex, 'hex'),
    cookieSecure,
    webOrigin: process.env.WEB_ORIGIN ?? 'http://127.0.0.1:5173',
    port,
    nodeEnv,
    sessionMs: 8 * 60 * 60 * 1000,
  };
  return cached;
}

export function sessionCookieOptions(secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  };
}

export const SESSION_COOKIE = 'mesigo_session';
