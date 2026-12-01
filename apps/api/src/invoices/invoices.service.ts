import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InvoiceStatus, Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";

/** Invoices — sequential numbering, line items, tenant tax rate, status flow. */
@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  private async nextNumber(tenantId: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const last = await this.prisma.invoice.findFirst({
      where: { tenantId, invoiceNumber: { startsWith: prefix } },
      orderBy: { invoiceNumber: "desc" },
    });
    const seq = last ? parseInt(last.invoiceNumber.slice(prefix.length), 10) + 1 : 1;
    return `${prefix}${String(seq).padStart(5, "0")}`;
  }

  async create(
    tenantId: string,
    dto: {
      customerId: string;
      subscriptionId?: string;
      dueDate?: Date;
      notes?: string;
      items: { description: string; quantity?: number; unitPrice: number; total?: number }[];
    },
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, tenantId, deletedAt: null },
    });
    if (!customer) throw new NotFoundException("Customer not found");
    if (!dto.items?.length) throw new BadRequestException("Invoice requires at least one item");

    const tenant = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const taxRate = Number(tenant.taxRate ?? 0);

    const items = dto.items.map((i) => {
      const qty = i.quantity ?? 1;
      const amount = +(qty * i.unitPrice).toFixed(2);
      return { description: i.description, quantity: qty, unitPrice: i.unitPrice, amount };
    });
    const subtotal = +items.reduce((s, i) => s + i.amount, 0).toFixed(2);
    const taxAmount = +(subtotal * (taxRate / 100)).toFixed(2);
    const total = +(subtotal + taxAmount).toFixed(2);

    const invoiceNumber = await this.nextNumber(tenantId);

    return this.prisma.invoice.create({
      data: {
        tenantId,
        customerId: customer.id,
        invoiceNumber,
        status: InvoiceStatus.DRAFT,
        subtotal,
        taxAmount,
        total,
        currency: "GHS",
        dueDate: dto.dueDate ?? new Date(Date.now() + 7 * 86400_000),
        notes: dto.notes,
        items: { create: items },
      },
      include: { items: true, customer: { select: { fullName: true, customerCode: true } } },
    });
  }

  async list(tenantId: string, query: { status?: InvoiceStatus; customerId?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, query.pageSize ?? 20);
    const where: Prisma.InvoiceWhereInput = {
      tenantId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.customerId ? { customerId: query.customerId } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        include: { customer: { select: { fullName: true, customerCode: true, phone: true } }, items: true },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.invoice.count({ where }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async findOne(tenantId: string, id: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, tenantId },
      include: {
        items: true,
        customer: true,
        payments: true,
      },
    });
    if (!invoice) throw new NotFoundException("Invoice not found");
    return invoice;
  }

  async issue(tenantId: string, id: string) {
    const invoice = await this.findOne(tenantId, id);
    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException("Only draft invoices can be issued");
    }
    void invoice;
    return this.prisma.invoice.update({
      where: { id },
      data: { status: InvoiceStatus.ISSUED, issuedAt: new Date() },
    });
  }

  async markPaid(tenantId: string, id: string, paymentId: string) {
    const invoice = await this.findOne(tenantId, id);
    if (invoice.status === InvoiceStatus.PAID) return invoice;
    const paidTotal = await this.prisma.payment.aggregate({
      where: { invoiceId: id, tenantId, status: "SUCCESS" },
      _sum: { amount: true },
    });
    const newStatus =
      Number(paidTotal._sum.amount ?? 0) >= Number(invoice.total)
        ? InvoiceStatus.PAID
        : InvoiceStatus.PARTIALLY_PAID;
    return this.prisma.invoice.update({
      where: { id },
      data: { status: newStatus, paidAt: newStatus === InvoiceStatus.PAID ? new Date() : null },
    });
  }

  async void(tenantId: string, id: string) {
    const invoice = await this.findOne(tenantId, id);
    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException("Paid invoices cannot be voided — issue a credit note instead");
    }
    return this.prisma.invoice.update({ where: { id }, data: { status: InvoiceStatus.VOID } });
  }
}
