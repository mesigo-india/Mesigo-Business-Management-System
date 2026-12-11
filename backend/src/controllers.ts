import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Put, Query, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  accountCreateSchema,
  bankLineSchema,
  bankLinkSchema,
  companyPatchSchema,
  currencyCreateSchema,
  currencyPatchSchema,
  fxCaptureSchema,
  journalCreateSchema,
  journalPatchSchema,
  loginSchema,
  pageQuerySchema,
  passwordChangeSchema,
  passwordResetSchema,
  postSchema,
  preferenceSchema,
  registrationPutSchema,
  reverseSchema,
  sequencePatchSchema,
  userCreateSchema,
  userPatchSchema,
} from '@mesigo/shared';
import { AccountingService } from './accounting.service';
import { AuditService } from './audit.service';
import { AuthService } from './auth.service';
import { parseBody } from './errors';
import { FoundationService } from './foundation.service';
import { Public, Require, type RequestWithUser } from './guards';
import { PdfService } from './pdf.service';
import { PrismaService } from './prisma.service';

function actor(req: RequestWithUser) {
  if (!req.user) throw new Error('missing user');
  return req.user;
}

@Controller('health')
export class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true, service: 'mesigo' };
  }
}

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const input = parseBody(loginSchema, body);
    return this.auth.login(input.email, input.password, res);
  }

  @Post('logout')
  logout(@Req() req: RequestWithUser, @Res({ passthrough: true }) res: Response) {
    return this.auth.logout(actor(req), res);
  }

  @Get('me')
  me(@Req() req: RequestWithUser) {
    return this.auth.profile(actor(req));
  }

  @Patch('preferences')
  preferences(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.auth.updatePreferences(actor(req), parseBody(preferenceSchema, body));
  }

  @Post('password')
  password(@Req() req: RequestWithUser, @Body() body: unknown) {
    const input = parseBody(passwordChangeSchema, body);
    return this.auth.changePassword(actor(req), input.currentPassword, input.newPassword);
  }
}

@Controller('company')
export class CompanyController {
  constructor(
    @Inject(FoundationService) private readonly foundation: FoundationService,
    @Inject(PdfService) private readonly pdf: PdfService,
  ) {}

  @Get()
  @Require('company.read')
  get(@Req() req: RequestWithUser) {
    return this.foundation.company(actor(req).companyId);
  }

  @Patch()
  @Require('company.write')
  patch(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.foundation.updateCompany(actor(req), parseBody(companyPatchSchema, body));
  }

  @Get('profile.pdf')
  @Require('company.read')
  async pdfProfile(@Req() req: RequestWithUser, @Res() res: Response) {
    const buffer = await this.pdf.companyProfile(actor(req).companyId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="mesigo-company-profile.pdf"');
    res.send(buffer);
  }
}

@Controller('registrations')
export class RegistrationController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get()
  @Require('registration.read')
  list(@Req() req: RequestWithUser) {
    return this.foundation.registrations(actor(req).companyId);
  }

  @Put(':kind')
  @Require('registration.write')
  put(@Req() req: RequestWithUser, @Param('kind') kind: string, @Body() body: unknown) {
    const input = parseBody(registrationPutSchema, body);
    return this.foundation.setRegistration(actor(req), kind, input.value);
  }
}

@Controller('users')
export class UserController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get()
  @Require('users.read')
  list() {
    return this.foundation.users();
  }

  @Post()
  @Require('users.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.foundation.createUser(actor(req), parseBody(userCreateSchema, body));
  }

  @Patch(':id')
  @Require('users.write')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.foundation.updateUser(actor(req), id, parseBody(userPatchSchema, body));
  }

  @Post(':id/password')
  @Require('users.write')
  resetPassword(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(passwordResetSchema, body);
    return this.foundation.resetPassword(actor(req), id, input.password);
  }
}

@Controller('roles')
export class RoleController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get()
  @Require('roles.read')
  list() {
    return this.foundation.roles();
  }
}

@Controller('audit')
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Get()
  @Require('audit.read')
  list(@Req() req: RequestWithUser, @Query() query: unknown) {
    const page = pageQuerySchema.parse(query);
    return this.audit.list(actor(req).companyId, page.page, page.pageSize);
  }
}

@Controller('currencies')
export class CurrencyController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get()
  @Require('currency.read')
  list() {
    return this.foundation.currencies();
  }

  @Post()
  @Require('currency.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.foundation.createCurrency(actor(req), parseBody(currencyCreateSchema, body));
  }

  @Patch(':code')
  @Require('currency.write')
  patch(@Req() req: RequestWithUser, @Param('code') code: string, @Body() body: unknown) {
    const input = parseBody(currencyPatchSchema, body);
    return this.foundation.updateCurrency(actor(req), code.toUpperCase(), input.active);
  }
}

@Controller('sequences')
export class SequenceController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get()
  @Require('sequence.read')
  list() {
    return this.foundation.sequences();
  }

  @Patch(':documentType')
  @Require('sequence.write')
  patch(@Req() req: RequestWithUser, @Param('documentType') documentType: string, @Body() body: unknown) {
    return this.foundation.updateSequence(actor(req), documentType, parseBody(sequencePatchSchema, body));
  }
}

@Controller('commercial')
export class CommercialController {
  constructor(@Inject(FoundationService) private readonly foundation: FoundationService) {}

  @Get('margin')
  @Require('margin.read')
  margin() {
    return this.foundation.marginGate();
  }
}

@Controller('accounts')
export class AccountController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('account.read')
  list(@Req() req: RequestWithUser) {
    return this.accounting.accounts(actor(req).companyId);
  }

  @Post()
  @Require('account.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.accounting.createAccount(actor(req), parseBody(accountCreateSchema, body));
  }
}

@Controller('periods')
export class PeriodController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('journal.read')
  list(@Req() req: RequestWithUser) {
    return this.accounting.periods(actor(req).companyId);
  }

  @Post()
  @Require('journal.post')
  create() {
    return this.accounting.createPeriod();
  }

  @Post(':id/close')
  @Require('journal.post')
  close(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.accounting.closePeriod(actor(req), id);
  }
}

@Controller('journals')
export class JournalController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('journal.read')
  list(@Req() req: RequestWithUser, @Query() query: unknown) {
    const page = pageQuerySchema.parse(query);
    return this.accounting.journals(actor(req).companyId, page.page, page.pageSize);
  }

  @Post()
  @Require('journal.create')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.accounting.createJournal(actor(req), parseBody(journalCreateSchema, body));
  }

  @Get(':id')
  @Require('journal.read')
  get(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.accounting.journal(actor(req).companyId, id);
  }

  @Patch(':id')
  @Require('journal.create')
  patch(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    return this.accounting.updateJournal(actor(req), id, parseBody(journalPatchSchema, body));
  }

  @Delete(':id')
  @Require('journal.create')
  remove(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.accounting.deleteDraft(actor(req), id);
  }

  @Post(':id/post')
  @Require('journal.post')
  post(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(postSchema, body);
    return this.accounting.post(actor(req), id, input.idempotencyKey);
  }

  @Post(':id/reverse')
  @Require('journal.reverse')
  reverse(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(reverseSchema, body);
    return this.accounting.reverse(actor(req), id, input.reason, input.idempotencyKey);
  }
}

@Controller('ledger')
export class LedgerController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get('trial-balance')
  @Require('ledger.read')
  trial(@Req() req: RequestWithUser) {
    return this.accounting.trialBalance(actor(req).companyId);
  }
}

@Controller('fx-captures')
export class FxController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('fx.read')
  list() {
    return this.accounting.fxCaptures();
  }

  @Post()
  @Require('fx.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.accounting.createFxCapture(actor(req), parseBody(fxCaptureSchema, body));
  }
}

@Controller('bank-lines')
export class BankController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('bank.read')
  list(@Req() req: RequestWithUser) {
    return this.accounting.bankLines(actor(req).companyId);
  }

  @Post()
  @Require('bank.write')
  create(@Req() req: RequestWithUser, @Body() body: unknown) {
    return this.accounting.createBankLine(actor(req), parseBody(bankLineSchema, body));
  }

  @Post(':id/link')
  @Require('bank.write')
  link(@Req() req: RequestWithUser, @Param('id') id: string, @Body() body: unknown) {
    const input = parseBody(bankLinkSchema, body);
    return this.accounting.linkBankLine(actor(req), id, input.journalLineId);
  }

  @Post(':id/unlink')
  @Require('bank.write')
  unlink(@Req() req: RequestWithUser, @Param('id') id: string) {
    return this.accounting.unlinkBankLine(actor(req), id);
  }
}

@Controller('policies')
export class PolicyController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Get()
  @Require('policy.read')
  list() {
    return this.accounting.policies();
  }
}

@Controller('posting')
export class PostingController {
  constructor(@Inject(AccountingService) private readonly accounting: AccountingService) {}

  @Post(':policyKey')
  @Require('journal.post')
  block(@Param('policyKey') policyKey: string) {
    this.accounting.blockPosting(policyKey);
  }
}
