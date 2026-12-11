import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config({ override: true });
import { seed } from './seed-data';

const prisma = new PrismaClient();

seed(prisma)
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error: unknown) => {
    console.error(error instanceof Error ? error.name : 'seed failed');
    await prisma.$disconnect();
    process.exit(1);
  });
