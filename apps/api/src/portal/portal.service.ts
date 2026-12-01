import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { VouchersService } from "../vouchers/vouchers.service";
import { PaymentsService } from "../payments/payments.service";
import { PaymentMethod } from "@mindeye/database";

/**
 * Public captive-portal / customer-portal endpoints.
 * Tenant is resolved from ?tenant=<slug> (or X-Tenant-Slug header).
 * No staff auth — voucher codes and customer phone+code act as credentials.
 */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly vouchers: VouchersService,
    private readonly payments: PaymentsService,
  ) {}

  private async tenant(slug: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug } });
    if (!tenant || tenant.deletedAt || tenant.status === "SUSPENDED") {
      throw new NotFoundException("Portal not available");
    }
    return tenant;
  }

  /** Portal bootstrap: branding + active packages. */
  async config(slug: string) {
    const t = await this.tenant(slug);
    const packages = await this.prisma.package.findMany({
      where: { tenantId: t.id, isActive: true, deletedAt: null },
      orderBy: { price: "asc" },
      select: {
        id: true, name: true, description: true, price: true, currency: true,
        durationMinutes: true, dataLimitBytes: true, downloadKbps: true, uploadKbps: true,
        deviceLimit: true, type: true,
      },
    });
    return {
      tenant: {
        name: t.name,
        slug: t.slug,
        currency: t.currency,
        branding: t.brandingJson,
        contactEmail: t.contactEmail,
        contactPhone: t.contactPhone,
      },
      packages: packages.map((p) => ({
        ...p,
        price: Number(p.price),
        dataLimitBytes: p.dataLimitBytes === null ? null : Number(p.dataLimitBytes),
      })),
    };
  }

  /** Public voucher redemption — the code itself is the credential. */
  async redeemVoucher(slug: string, code: string, phone?: string) {
    const t = await this.tenant(slug);
    let customerId: string | undefined;
    if (phone) {
      const customer = await this.prisma.customer.findFirst({
        where: { tenantId: t.id, phone, deletedAt: null },
      });
      customerId = customer?.id;
    }
    const result = await this.vouchers.redeem(
      code,
      { customerId, activateSubscription: true },
      null,
    );
    return { success: true, ...result };
  }

  /** Self-registration from the portal. */
  async register(
    slug: string,
    dto: { fullName: string; phone: string; email?: string; address?: string },
  ) {
    const t = await this.tenant(slug);
    const existing = await this.prisma.customer.findFirst({
      where: { tenantId: t.id, phone: dto.phone, deletedAt: null },
    });
    if (existing) throw new BadRequestException("Phone number already registered");

    const count = await this.prisma.customer.count({ where: { tenantId: t.id } });
    const customer = await this.prisma.customer.create({
      data: {
        tenantId: t.id,
        customerCode: `CUST-${String(count + 1).padStart(6, "0")}`,
        fullName: dto.fullName,
        phone: dto.phone,
        email: dto.email,
        address: dto.address,
      },
    });
    return {
      customerId: customer.id,
      customerCode: customer.customerCode,
      message: "Registration successful. Purchase a package or redeem a voucher to get online.",
    };
  }

  /** Account status lookup by phone (portal "check status"). */
  async status(slug: string, phone: string) {
    const t = await this.tenant(slug);
    const customer = await this.prisma.customer.findFirst({
      where: { tenantId: t.id, phone, deletedAt: null },
      include: {
        subscriptions: {
          orderBy: { createdAt: "desc" },
          take: 3,
          include: { package: { select: { name: true } } },
        },
      },
    });
    if (!customer) throw new NotFoundException("No account found for this phone number");
    return {
      customerCode: customer.customerCode,
      fullName: customer.fullName,
      status: customer.status,
      subscriptions: customer.subscriptions.map((s) => ({
        package: s.package.name,
        status: s.status,
        expiresAt: s.expiresAt,
      })),
    };
  }

  /**
   * Initiate a package purchase. Returns checkoutUrl for gateways or
   * instructions for manual MoMo/cash. Activation happens only after
   * verified payment (PaymentsService.applyPaymentEffects).
   */
  async purchase(
    slug: string,
    dto: { phone: string; packageId: string; method: PaymentMethod },
  ) {
    const t = await this.tenant(slug);
    const customer = await this.prisma.customer.findFirst({
      where: { tenantId: t.id, phone: dto.phone, deletedAt: null },
    });
    if (!customer) throw new NotFoundException("Register first or check your phone number");
    const pkg = await this.prisma.package.findFirst({
      where: { id: dto.packageId, tenantId: t.id, isActive: true, deletedAt: null },
    });
    if (!pkg) throw new NotFoundException("Package not available");

    const payment = await this.payments.create(
      t.id,
      {
        customerId: customer.id,
        method: dto.method,
        amount: Number(pkg.price),
        currency: pkg.currency ?? t.currency,
        description: `Package: ${pkg.name}`,
        metadata: { portalPurchase: true, packageId: pkg.id, packageName: pkg.name },
      },
      undefined,
    );
    return {
      paymentId: payment.id,
      status: payment.status,
      amount: Number(payment.amount),
      currency: payment.currency,
      checkoutUrl: "checkoutUrl" in payment ? payment.checkoutUrl : undefined,
      message:
        payment.status === "SUCCESS"
          ? "Payment confirmed — your package is being activated."
          : "Complete payment to activate your package.",
    };
  }
}
