import { Inject, Injectable } from '@nestjs/common';
import { AppError } from './errors';
import { renderCompanyProfile } from './pdf';
import { PrismaService } from './prisma.service';

@Injectable()
export class PdfService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async companyProfile(companyId: string): Promise<Buffer> {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { legalName: true, city: true, state: true, country: true },
    });
    if (!company) throw new AppError(404, 'NOT_FOUND', 'કંપની મળી નથી.', 'Company was not found.');
    return renderCompanyProfile(company);
  }
}
