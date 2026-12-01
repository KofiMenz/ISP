import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { TicketStatus, TicketPriority } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

@Injectable()
export class SupportService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: { page?: number; limit?: number; status?: string; priority?: string; search?: string }, actor: AuthPrincipal) {
    const { page = 1, limit = 20, status, priority, search } = query;
    const tenantId = this.requireTenant(actor);
    const where = {
      tenantId,
      ...(status ? { status: status as TicketStatus } : {}),
      ...(priority ? { priority: priority as TicketPriority } : {}),
      ...(search
        ? {
            OR: [
              { subject: { contains: search, mode: "insensitive" as const } },
              { customer: { fullName: { contains: search, mode: "insensitive" as const } } },
              { customer: { customerCode: { contains: search, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };
    const [data, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          customer: { select: { id: true, customerCode: true, fullName: true, phone: true } },
        },
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async getById(id: string, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id, tenantId },
      include: {
        customer: { select: { id: true, customerCode: true, fullName: true, phone: true, email: true } },
      },
    });
    if (!ticket) throw new NotFoundException("Ticket not found");
    return ticket;
  }

  async create(dto: { customerId: string; subject: string; description: string; priority?: string }, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const customer = await this.prisma.customer.findFirst({ where: { id: dto.customerId, tenantId } });
    if (!customer) throw new NotFoundException("Customer not found");
    return this.prisma.supportTicket.create({
      data: {
        tenantId,
        customerId: dto.customerId,
        subject: dto.subject.trim(),
        description: dto.description,
        priority: (dto.priority as TicketPriority) ?? "NORMAL",
      },
      include: { customer: { select: { id: true, customerCode: true, fullName: true } } },
    });
  }

  async update(id: string, dto: { status?: string; priority?: string; assignedToId?: string }, actor: AuthPrincipal) {
    const tenantId = this.requireTenant(actor);
    const existing = await this.prisma.supportTicket.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException("Ticket not found");
    return this.prisma.supportTicket.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status as TicketStatus } : {}),
        ...(dto.priority ? { priority: dto.priority as TicketPriority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId || null } : {}),
      },
      include: { customer: { select: { id: true, customerCode: true, fullName: true } } },
    });
  }

  private requireTenant(actor: AuthPrincipal): string {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    return actor.tenantId;
  }
}
