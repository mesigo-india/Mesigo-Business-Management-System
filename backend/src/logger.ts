import path from 'node:path';
import { Writable } from 'node:stream';
import pino from 'pino';

export const logBuffer: string[] = [];

const capture = new Writable({
  write(chunk, _encoding, callback) {
    logBuffer.push(String(chunk));
    callback();
  },
});

function destination() {
  if ((process.env.NODE_ENV ?? '') === 'test') return capture;
  const file = path.resolve(__dirname, '../../logs/mesigo.log');
  return pino.multistream([
    { stream: process.stdout },
    { stream: pino.destination({ dest: file, mkdir: true, sync: false }) },
  ]);
}

export const logger = pino(
  {
    level: 'info',
    base: { service: 'mesigo' },
    redact: {
      paths: [
        'password',
        'passwordHash',
        'currentPassword',
        'newPassword',
        'value',
        'valueEnc',
        'cookie',
        'authorization',
        'dataKey',
        'DATABASE_URL',
        'req.headers.cookie',
        'req.headers.authorization',
      ],
      censor: '[redacted]',
    },
  },
  destination(),
);
