import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NotificationChannel } from "@mindeye/database";

export interface OutboundMessage {
  channel: NotificationChannel;
  recipient: string; // phone / email / wa_id
  subject?: string;
  body: string;
}

/**
 * Channel providers. Each returns providerRef on success or throws.
 * Without credentials they throw a clear "not configured" error — the
 * Notification row is then marked FAILED, never fake-sent.
 */
@Injectable()
export class NotificationDispatcher {
  private readonly logger = new Logger(NotificationDispatcher.name);

  constructor(private readonly config: ConfigService) {}

  private smsUrl() { return this.config.get<string>("SMS_API_URL") ?? ""; }
  private smsKey() { return this.config.get<string>("SMS_API_KEY") ?? ""; }
  private waToken() { return this.config.get<string>("WHATSAPP_TOKEN") ?? ""; }
  private waPhoneId() { return this.config.get<string>("WHATSAPP_PHONE_ID") ?? ""; }
  private emailHook() { return this.config.get<string>("EMAIL_WEBHOOK_URL") ?? ""; }

  async send(msg: OutboundMessage): Promise<string> {
    switch (msg.channel) {
      case NotificationChannel.SMS: return this.sendSms(msg);
      case NotificationChannel.EMAIL: return this.sendEmail(msg);
      case NotificationChannel.WHATSAPP: return this.sendWhatsApp(msg);
      default: throw new Error(`Unsupported channel ${msg.channel}`);
    }
  }

  private async sendSms(msg: OutboundMessage): Promise<string> {
    if (!this.smsUrl() || !this.smsKey()) throw new Error("SMS provider not configured (SMS_API_URL/SMS_API_KEY)");
    const res = await fetch(this.smsUrl(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.smsKey()}` },
      body: JSON.stringify({ to: msg.recipient, message: msg.body, sender_id: this.config.get("SMS_SENDER_ID") ?? "MINDEYE" }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`SMS gateway HTTP ${res.status}`);
    const data = (await res.json().catch(() => ({}))) as { id?: string; messageId?: string };
    return String(data.id ?? data.messageId ?? `sms-${Date.now()}`);
  }

  private async sendEmail(msg: OutboundMessage): Promise<string> {
    if (!this.emailHook()) throw new Error("Email provider not configured (EMAIL_WEBHOOK_URL)");
    const res = await fetch(this.emailHook(), {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.config.get("EMAIL_API_KEY") ?? ""}` },
      body: JSON.stringify({ to: msg.recipient, subject: msg.subject ?? "MindsEYE ISP Billing", text: msg.body }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Email gateway HTTP ${res.status}`);
    return `email-${Date.now()}`;
  }

  private async sendWhatsApp(msg: OutboundMessage): Promise<string> {
    if (!this.waToken() || !this.waPhoneId()) throw new Error("WhatsApp not configured (WHATSAPP_TOKEN/WHATSAPP_PHONE_ID)");
    const res = await fetch(`https://graph.facebook.com/v19.0/${this.waPhoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.waToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: msg.recipient.replace(/^\+/, ""),
        type: "text",
        text: { body: msg.body },
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await res.json().catch(() => ({}))) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
    if (!res.ok || data.error) throw new Error(data.error?.message ?? `WhatsApp HTTP ${res.status}`);
    return data.messages?.[0]?.id ?? `wa-${Date.now()}`;
  }
}
