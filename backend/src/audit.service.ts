import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';

type AuditDb = Prisma.TransactionClient | PrismaService;

@Injectable()
export class AuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async append(
    db: AuditDb,
    event: { actorId?: string | null; action: string; entityType: string; entityId: string; summary: string },
  ) {
    await db.auditEvent.create({
      data: {
        actorId: event.actorId ?? null,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        summary: event.summary.slice(0, 500),
      },
    });
  }

  async list(companyId: string, page: number, pageSize: number) {
    const where = { OR: [{ actor: { companyId } }, { actorId: null }] };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditEvent.count({ where }),
      this.prisma.auditEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { actor: { select: { name: true, email: true } } },
      }),
    ]);
    return {
      page,
      pageSize,
      total,
      items: rows.map((row) => ({
        id: row.id,
        action: row.action,
        entityType: row.entityType,
        entityId: row.entityId,
        summary: row.summary,
        createdAt: row.createdAt.toISOString(),
        actor: row.actor ? { name: row.actor.name, email: row.actor.email } : null,
      })),
    };
  }
}
