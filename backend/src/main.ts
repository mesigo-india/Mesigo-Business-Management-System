import dotenv from 'dotenv';
import 'reflect-metadata';

dotenv.config({ override: true });
import { createApp } from './create-app';
import { getConfig } from './config';
import { logger } from './logger';

async function main() {
  const app = await createApp();
  const config = getConfig();
  await app.listen(config.port, '127.0.0.1');
  logger.info({ port: config.port }, 'mesigo api listening');
}

main().catch((error: unknown) => {
  logger.error({ name: error instanceof Error ? error.name : 'Error' }, 'mesigo api failed to start');
  process.exit(1);
});
