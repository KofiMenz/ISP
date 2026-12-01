import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PaymentMethod, PaymentStatus, RefundStatus, TransactionType } from "@mindeye/database";
import { randomBytes } from "crypto";
import { PrismaService } from "../prisma/prisma.service";
import { VouchersService } from "../vouchers/vouchers.service";
import { SubscriptionsService } from "../subscriptions/subscriptions.service";
import { NotificationsService } from "../notifications/notifications.service";
import { PaystackProvider } from "./providers/paystack.provider";
import { HubtelProvider } from "./providers/hubtel.provider";
import type { PaymentProvider } from "./providers/payment-provider.interface";
import type { AuthPrincipal } from "../common/decorators/current-user.decorator";

/** Payment method → gateway provider. Manual methods need staff confirmation. */
const METHOD_PROVIDER: Partial<Record<PaymentMethod, string>> = {
  CARD: "PAYSTACK",
  MOBILE_MONEY: "HUBTEL", // falls back to PAYSTACK if Hubtel not configured
};
const MANUAL_METHODS = new Set<PaymentMethod>([
  PaymentMethod.CASH,
  PaymentMethod.BANK_TRANSFER,
  PaymentMethod.OTHER,
  PaymentMethod.WALLET,
  PaymentMethod.VOUCHER,
]);

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly providers = new Map<string, PaymentProvider>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchers: VouchersService,
    private readonly subscriptions: SubscriptionsService,
    private readonly notifications: NotificationsService,
    private readonly paystack: PaystackProvider,
    private readonly hubtel: HubtelProvider,
  ) {
    this.providers.set("PAYSTACK", paystack);
    this.providers.set("HUBTEL", hubtel);
  }

  private providerFor(method: PaymentMethod): PaymentProvider | undefined {
    const code = METHOD_PROVIDER[method];
    if (!code) return undefined;
    const primary = this.providers.get(code);
    if (primary?.isConfigured()) return primary;
    // MOBILE_MONEY falls back to Paystack (supports GH MoMo)
    const fallback = this.providers.get("PAYSTACK");
    return fallback?.isConfigured() ? fallback : undefined;
  }

  private async audit(
    tenantId: string,
    actor: AuthPrincipal | undefined,
    action: string,
    entityId: string,
    metadata?: Record<string, unknown>,
  ) {
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        userId: actor?.userId,
        action,
        entityType: "Payment",
        entityId,
        metadata: { actorEmail: actor?.email, ...(metadata ?? {}) } as never,
      },
    });
  }

  /**
   * Record/initiate a payment.
   * - Gateway methods (CARD, MOBILE_MONEY): creates PENDING payment + returns
   *   checkout URL; access activates ONLY after verifyAndSettle succeeds.
   * - Manual methods: require confirm=true (staff collected cash/bank transfer).
   */
  async create(
    tenantId: string,
    dto: {
      customerId: string;
      method: PaymentMethod;
      amount: number;
      currency?: string;
      description?: string;
      invoiceId?: string;
      metadata?: Record<string, unknown>;
      confirm?: boolean;
    },
    actor?: AuthPrincipal,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: dto.customerId, tenantId, deletedAt: null },
    });
    if (!customer) throw new NotFoundException("Customer not found");
    if (!dto.amount || dto.amount <= 0) throw new BadRequestException("Amount must be positive");

    const providerRef = `PAY-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString("hex").toUpperCase()}`;
    const provider = this.providerFor(dto.method);
    const currency = dto.currency ?? "GHS";

    if (provider) {
      const intent = await provider.initialize({
        amount: dto.amount,
        currency,
        email: customer.email ?? `${customer.phone}@pay.local`,
        reference: providerRef,
        metadata: { ...dto.metadata, customerId: customer.id, phone: customer.phone },
      });
      const payment = await this.prisma.payment.create({
        data: {
          tenantId,
          customerId: customer.id,
          invoiceId: dto.invoiceId,
          method: dto.method,
          amount: dto.amount,
          currency,
          status: PaymentStatus.PENDING,
          provider: provider.code,
          providerRef: intent.reference,
          idempotencyKey: `${provider.code}:${intent.reference}`,
          metadata: (dto.metadata ?? {}) as never,
        },
      });
      await this.audit(tenantId, actor, "PAYMENT_INITIATED", payment.id, {
        method: dto.method, provider: provider.code, amount: dto.amount,
      });
      return { ...payment, checkoutUrl: intent.authorizationUrl };
    }

    if (!MANUAL_METHODS.has(dto.method)) {
      throw new BadRequestException(`No gateway configured for method ${dto.method}`);
    }
    if (!dto.confirm) {
      throw new BadRequestException("Manual payments require confirm=true after collecting payment");
    }

    const payment = await this.prisma.payment.create({
      data: {
        tenantId,
        customerId: customer.id,
        invoiceId: dto.invoiceId,
        method: dto.method,
        amount: dto.amount,
        currency,
        status: PaymentStatus.SUCCESS,
        provider: "manual",
        providerRef,
        idempotencyKey: `manual:${providerRef}`,
        paidAt: new Date(),
        confirmedById: actor?.userId,
        metadata: (dto.metadata ?? {}) as never,
      },
    });
    await this.applyPaymentEffects(tenantId, payment.id, actor);
    await this.audit(tenantId, actor, "PAYMENT_RECORDED", payment.id, {
      method: dto.method, amount: dto.amount,
    });
    return payment;
  }

  /**
   * Server-side verify + settle a pending gateway payment.
   * Idempotent — only transitions PENDING→SUCCESS once; amount/currency
   * mismatches fail the payment rather than crediting it.
   */
  async verifyAndSettle(tenantId: string, paymentId: string, actor?: AuthPrincipal) {
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, tenantId },
    });
    if (!payment) throw new NotFoundException("Payment not found");
    if (payment.status !== PaymentStatus.PENDING) return payment;
    if (!payment.provider || payment.provider === "manual") {
      throw new BadRequestException("Only gateway payments can be verified");
    }

    const provider = this.providers.get(payment.provider);
    if (!provider) throw new BadRequestException("Unknown payment provider");
    if (!payment.providerRef) throw new BadRequestException("Payment has no provider reference");

    const result = await provider.verify(payment.providerRef);
    if (result.status === "failed") {
      return this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          metadata: {
            ...((payment.metadata ?? {}) as Record<string, unknown>),
            failureReason: "Gateway verification failed",
          } as never,
        },
      });
    }
    if (!result.verified) return payment; // still pending at gateway

    if (
      Math.abs(result.amount - Number(payment.amount)) > 0.01 ||
      result.currency.toUpperCase() !== payment.currency.toUpperCase()
    ) {
      this.logger.error(
        `Payment ${payment.id} mismatch: expected ${payment.amount} ${payment.currency}, got ${result.amount} ${result.currency}`,
      );
      return this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          metadata: {
            ...((payment.metadata ?? {}) as Record<string, unknown>),
            failureReason: "Amount/currency mismatch",
          } as never,
        },
      });
    }

    const settled = await this.prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.SUCCESS, paidAt: new Date() },
    });
    await this.applyPaymentEffects(tenantId, settled.id, actor);
    await this.audit(tenantId, actor, "PAYMENT_SETTLED", settled.id, { provider: payment.provider });
    return settled;
  }

  /**
   * Idempotent webhook handler. Signature is verified by the provider, then
   * settlement ALWAYS goes through server-side verify — webhook payload
   * amounts/statuses are never trusted directly.
   */
  async handleWebhook(providerCode: string, rawBody: Buffer | string, signature?: string) {
    const provider = this.providers.get(providerCode);
    if (!provider) throw new BadRequestException(`Unknown provider ${providerCode}`);

    const parsed = (await provider.verifyWebhook(rawBody, signature)) as Record<string, unknown>;
    const reference =
      (parsed.reference as string) ??
      ((parsed.data as Record<string, unknown> | undefined)?.reference as string) ??
      (parsed.ClientReference as string);
    if (!reference) throw new BadRequestException("Webhook missing payment reference");

    const eventType = `${String(parsed.event ?? parsed.Event ?? "payment")}:${reference}`;

    // Idempotency: skip if we already processed this exact event
    const existing = await this.prisma.webhookEvent.findFirst({
      where: { provider: providerCode, eventType, processedAt: { not: null } },
    });
    if (existing) return { received: true, duplicate: true };

    const event = await this.prisma.webhookEvent.create({
      data: {
        provider: providerCode,
        eventType,
        payload: parsed as never,
        signature,
      },
    });

    try {
      const payment = await this.prisma.payment.findFirst({
        where: { providerRef: reference },
      });
      if (payment?.tenantId) {
        await this.verifyAndSettle(payment.tenantId, payment.id);
      }
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: { processedAt: new Date() },
      });
      return { received: true, duplicate: false };
    } catch (err) {
      await this.prisma.webhookEvent.update({
        where: { id: event.id },
        data: { processingError: err instanceof Error ? err.message : String(err) },
      });
      throw err;
    }
  }

  async list(
    tenantId: string,
    query: { customerId?: string; status?: PaymentStatus; page?: number; pageSize?: number },
  ) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, query.pageSize ?? 20);
    const where = {
      tenantId,
      ...(query.customerId ? { customerId: query.customerId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: { customer: { select: { id: true, fullName: true, customerCode: true, phone: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.payment.count({ where }),
    ]);
    return { items, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }

  async findOne(tenantId: string, id: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, tenantId },
      include: { customer: true, invoice: true },
    });
    if (!payment) throw new NotFoundException("Payment not found");
    return payment;
  }

  async refund(
    tenantId: string,
    id: string,
    dto: { amount?: number; reason?: string },
    actor?: AuthPrincipal,
  ) {
    const payment = await this.findOne(tenantId, id);
    if (payment.status !== PaymentStatus.SUCCESS) {
      throw new BadRequestException("Only successful payments can be refunded");
    }
    const refundAmount = dto.amount ?? Number(payment.amount);
    if (refundAmount <= 0 || refundAmount > Number(payment.amount)) {
      throw new BadRequestException("Refund amount must be between 0 and payment amount");
    }
    const refund = await this.prisma.refund.create({
      data: {
        tenantId,
        paymentId: payment.id,
        invoiceId: payment.invoiceId,
        amount: refundAmount,
        currency: payment.currency,
        reason: dto.reason,
        status: RefundStatus.PROCESSED,
        processedById: actor?.userId,
        processedAt: new Date(),
      },
    });
    await this.audit(tenantId, actor, "PAYMENT_REFUNDED", payment.id, {
      refundId: refund.id, amount: refundAmount,
    });
    return refund;
  }

  /**
   * Side effects of a successful payment: ledger Transaction row, optional
   * invoice status refresh, voucher auto-redemption, subscription activation.
   * Never grant access without reaching this point (verified payment only).
   */
  private async applyPaymentEffects(
    tenantId: string,
    paymentId: string,
    actor?: AuthPrincipal,
  ) {
    const payment = await this.prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    const meta = (payment.metadata ?? {}) as Record<string, unknown>;

    await this.prisma.transaction.create({
      data: {
        tenantId,
        customerId: payment.customerId,
        paymentId: payment.id,
        type: TransactionType.PAYMENT,
        amount: payment.amount,
        currency: payment.currency,
        description: `Payment ${payment.providerRef ?? payment.id} via ${payment.method}`,
        reference: payment.providerRef ?? payment.id,
      },
    });

    if (payment.invoiceId) {
      const paid = await this.prisma.payment.aggregate({
        where: { invoiceId: payment.invoiceId, tenantId, status: PaymentStatus.SUCCESS },
        _sum: { amount: true },
      });
      const invoice = await this.prisma.invoice.findUnique({ where: { id: payment.invoiceId } });
      if (invoice) {
        const newStatus =
          Number(paid._sum.amount ?? 0) >= Number(invoice.total)
            ? "PAID"
            : "PARTIALLY_PAID";
        await this.prisma.invoice.update({
          where: { id: invoice.id },
          data: { status: newStatus as never, paidAt: newStatus === "PAID" ? new Date() : null },
        });
      }
    }

    if (typeof meta.voucherCode === "string") {
      try {
        await this.vouchers.redeem(
          meta.voucherCode,
          { customerId: payment.customerId ?? undefined, activateSubscription: true },
          actor ?? null,
        );
      } catch (err) {
        this.logger.warn(`Voucher auto-redeem failed for ${meta.voucherCode}: ${err}`);
      }
    }

    if (payment.customerId) {
      this.notifications
        .notifyCustomer(tenantId, payment.customerId, "payment.receipt", {
          amount: Number(payment.amount),
          currency: payment.currency,
          reference: payment.providerRef ?? payment.id,
        })
        .catch((err) => this.logger.warn(`Receipt notification failed: ${err}`));
    }

    if (typeof meta.subscriptionId === "string") {
      try {
        await this.subscriptions.activate(meta.subscriptionId, actor ?? null, "activated by verified payment");
      } catch (err) {
        this.logger.warn(`Subscription activation failed for ${meta.subscriptionId}: ${err}`);
      }
    }
  }
}
