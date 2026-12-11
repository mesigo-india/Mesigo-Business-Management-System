import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

export async function resetDatabase(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "BankLine",
      "JournalLine",
      "Journal",
      "FxCapture",
      "Account",
      "FiscalPeriod",
      "AuditEvent",
      "Session",
      "LoginThrottle",
      "UserRole",
      "Registration",
      "User",
      "RolePermission",
      "Role",
      "Permission",
      "Currency",
      "NumberSequence",
      "PostingPolicy",
      "Company"
    RESTART IDENTITY CASCADE
  `);
}
