import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { NotificationChannel, NotificationStatus, Prisma } from "@mindeye/database";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationDispatcher } from "./dispatcher";

/** Built-in message templates — tenant branding can override via settings later. */
export const TEMPLATES: Record<string, { subject?: string; body: string }> = {
  "payment.receipt": {
    subject: "Payment received",
    body: "Hi {{name}}, we received your payment of {{currency}} {{amount}} (ref {{reference}}). Your service is being activated. — {{tenant}}",
  },
  "subscription.activated": {
    body: "Hi {{name}}, your {{package}} subscription is now ACTIVE until {{expiresAt}}. Enjoy! — {{tenant}}",
  },
  "subscription.expiring": {
    body: "Hi {{name}}, your {{package}} expires on {{expiresAt}}. Renew to stay connected. — {{tenant}}",
  },
  "voucher.redeemed": {
    body: "Hi {{name}}, voucher {{code}} redeemed for {{package}}. Valid until {{expiresAt}}. — {{tenant}}",
  },
  "account.registered": {
    body: "Welcome {{name}}! Your account {{customerCode}} is registered with {{tenant}}. Purchase a package or redeem a voucher to get online.",
  },
};

function render(tpl: string, vars: Record<string, string | number | undefined>): string {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ""));
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: NotificationDispatcher,
  ) {}

  /** Send (or queue-and-attempt) a notification. Returns the Notification row. */
  async send(
    tenantId: string,
    input: {
      channel: NotificationChannel;
      recipient: string;
      templateKey?: string;
      subject?: string;
      body?: string;
      vars?: Record<string, string | number | undefined>;
    },
  ) {
    const tpl = input.templateKey ? TEMPLATES[input.templateKey] : undefined;
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    const vars = { tenant: tenant?.name ?? "", ...(input.vars ?? {}) };
    const body = input.body ?? (tpl ? render(tpl.body, vars) : "");
    const subject = input.subject ?? (tpl?.subject ? render(tpl.subject, vars) : undefined);

    const notification = await this.prisma.notification.create({
      data: {
        tenantId,
        channel: input.channel,
        recipient: input.recipient,
        subject,
        body,
        templateKey: input.templateKey,
        status: NotificationStatus.PENDING,
      },
    });

    // Attempt immediate dispatch; failures are recorded, not hidden.
    try {
      const ref = await this.dispatcher.send({
        channel: input.channel,
        recipient: input.recipient,
        subject,
        body,
      });
      return this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.SENT, providerRef: ref, sentAt: new Date() },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Notification ${notification.id} failed: ${msg}`);
      return this.prisma.notification.update({
        where: { id: notification.id },
        data: { status: NotificationStatus.FAILED, error: msg },
      });
    }
  }

  /** Convenience: notify a customer on their reachable channels. */
  async notifyCustomer(
    tenantId: string,
    customerId: string,
    templateKey: keyof typeof TEMPLATES | string,
    vars: Record<string, string | number | undefined> = {},
    channels: NotificationChannel[] = [NotificationChannel.SMS],
  ) {
    const customer = await this.prisma.customer.findFirst({ where: { id: customerId, tenantId } });
    if (!customer) throw new NotFoundException("Customer not found");
    const results: unknown[] = [];
    for (const channel of channels) {
      const recipient =
        channel === NotificationChannel.EMAIL ? customer.email
        : channel === NotificationChannel.WHATSAPP ? customer.phone
        : customer.phone;
      if (!recipient) continue;
      results.push(await this.send(tenantId, {
        channel,
        recipient,
        templateKey,
        vars: { name: customer.fullName, customerCode: customer.customerCode, ...vars },
      }));
    }
    return results;
  }

  async list(tenantId: string, q?: { status?: NotificationStatus; channel?: NotificationChannel; page?: number }) {
    const page = Math.max(1, q?.page ?? 1);
    const pageSize = 50;
    const where: Prisma.NotificationWhereInput = {
      tenantId,
      ...(q?.status ? { status: q.status } : {}),
      ...(q?.channel ? { channel: q.channel } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.notification.count({ where }),
    ]);
    return { items, total, page, totalPages: Math.ceil(total / pageSize) };
  }

  /** Retry a failed/pending notification. */
  async retry(tenantId: string, id: string) {
    const n = await this.prisma.notification.findFirst({ where: { id, tenantId } });
    if (!n) throw new NotFoundException("Notification not found");
    return this.send(tenantId, {
      channel: n.channel,
      recipient: n.recipient,
      subject: n.subject ?? undefined,
      body: n.body,
      templateKey: n.templateKey ?? undefined,
    });
  }

  templates() {
    return Object.entries(TEMPLATES).map(([key, t]) => ({ key, ...t }));
  }
}
