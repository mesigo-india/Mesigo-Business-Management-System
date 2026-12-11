import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccountingService } from './accounting.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import {
  AccountController,
  AuditController,
  AuthController,
  BankController,
  CommercialController,
  CompanyController,
  CurrencyController,
  FxController,
  HealthController,
  JournalController,
  LedgerController,
  PeriodController,
  PolicyController,
  PostingController,
  RegistrationController,
  RoleController,
  SequenceController,
  UserController,
} from './controllers';
import { FoundationService } from './foundation.service';
import { AuthGuard, PermissionGuard } from './guards';
import { PdfService } from './pdf.service';
import { PrismaService } from './prisma.service';

@Module({
  controllers: [
    HealthController,
    AuthController,
    CompanyController,
    RegistrationController,
    UserController,
    RoleController,
    AuditController,
    CurrencyController,
    SequenceController,
    CommercialController,
    AccountController,
    PeriodController,
    JournalController,
    LedgerController,
    FxController,
    BankController,
    PolicyController,
    PostingController,
  ],
  providers: [
    PrismaService,
    AuditService,
    AuthService,
    FoundationService,
    AccountingService,
    PdfService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
