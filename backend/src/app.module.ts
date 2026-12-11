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
import {
  CountryController,
  DestinationRuleController,
  GradeController,
  IncotermController,
  PackController,
  PartyController,
  PaymentTermController,
  ProductController,
  SearchController,
  UnitController,
  VarietyController,
  WarehouseController,
} from './masters.controller';
import { MastersService } from './masters.service';
import {
  BuyerController,
  ComparisonController,
  ConversationController,
  FollowUpController,
  InquiryController,
  ProformaController,
  QuotationController,
  SalesOrderController,
} from './sales.controller';
import { SalesService } from './sales.service';
import {
  PurchaseBillController,
  PurchaseExpenseController,
  PurchaseNeedController,
  PurchaseOrderController,
  SupplierQuoteController,
} from './purchase.controller';
import { PurchaseService } from './purchase.service';
import { StockController } from './inventory.controller';
import { InventoryService } from './inventory.service';
import { InspectionController, ShipmentController } from './quality.controller';
import { QualityService } from './quality.service';
import { ExportService } from './export.service';
import { ChecklistController, ChecklistLineController, DocumentRuleController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { LogisticsController } from './logistics.controller';
import { LogisticsService } from './logistics.service';
import { PostingIntentController } from './posting-map.controller';
import { PostingMapService } from './posting-map.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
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
    PartyController,
    ProductController,
    GradeController,
    VarietyController,
    UnitController,
    PackController,
    WarehouseController,
    PaymentTermController,
    IncotermController,
    CountryController,
    DestinationRuleController,
    SearchController,
    BuyerController,
    InquiryController,
    ComparisonController,
    QuotationController,
    ProformaController,
    SalesOrderController,
    ConversationController,
    FollowUpController,
    PurchaseNeedController,
    SupplierQuoteController,
    PurchaseOrderController,
    PurchaseBillController,
    PurchaseExpenseController,
    StockController,
    ShipmentController,
    InspectionController,
    DocumentRuleController,
    ChecklistController,
    ChecklistLineController,
    LogisticsController,
    PostingIntentController,
    ReportsController,
  ],
  providers: [
    PrismaService,
    AuditService,
    AuthService,
    FoundationService,
    AccountingService,
    PdfService,
    MastersService,
    SalesService,
    PurchaseService,
    InventoryService,
    QualityService,
    ExportService,
    DocumentsService,
    LogisticsService,
    PostingMapService,
    ReportsService,
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
