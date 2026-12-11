import { Inject, Injectable } from '@nestjs/common';
import type { PostingIntentKind } from '@prisma/client';
import { AppError } from './errors';
import { PrismaService } from './prisma.service';
import type { AuthUser } from './types';

@Injectable()
export class PostingMapService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list(companyId: string) {
    const items = await this.prisma.postingIntent.findMany({ where: { companyId }, orderBy: { createdAt: 'asc' } });
    return {
      items: items.map((row) => ({
        id: row.id,
        kind: row.kind,
        sourceType: row.sourceType,
        sourceId: row.sourceId,
        status: 'DISABLED' as const,
        journalId: null,
      })),
    };
  }

  async record(actor: AuthUser, input: { kind: PostingIntentKind; sourceType: string; sourceId: string; idempotencyKey: string }) {
    const existing = await this.prisma.postingIntent.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (!existing) {
      await this.prisma.postingIntent.create({
        data: {
          companyId: actor.companyId,
          kind: input.kind,
          sourceType: input.sourceType,
          sourceId: input.sourceId,
          status: 'DISABLED',
          journalId: null,
          idempotencyKey: input.idempotencyKey,
        },
      });
    }
    throw new AppError(409, 'POLICY_PENDING', 'આ પોસ્ટિંગ બંધ છે. નીતિ હજુ મંજૂર નથી.', `Posting for ${input.kind} is disabled until that policy is approved.`);
  }
}
