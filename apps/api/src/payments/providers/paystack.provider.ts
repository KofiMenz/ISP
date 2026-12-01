import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { createHmac, timingSafeEqual } from "crypto";
import type {
  PaymentIntentResult,
  PaymentProvider,
  PaymentVerification,
} from "./payment-provider.interface";

/**
 * Paystack adapter — https://paystack.com/docs
 * Server-side initialize + verify only; webhook signature = HMAC-SHA512 of
 * raw body with secret key.
 */
@Injectable()
export class PaystackProvider implements PaymentProvider {
  readonly code = "PAYSTACK";
  private readonly secretKey: string;
  private readonly baseUrl = "https://api.paystack.co";

  constructor(config: ConfigService) {
    this.secretKey =
      config.get<string>("PAYSTACK_SECRET_KEY") ??
      (config.get<string>("PAYSTACK_SECRET_KEY_LIVE") ?? "");
  }

  isConfigured(): boolean {
    return this.secretKey.length > 0;
  }

  async initialize(input: {
    amount: number;
    currency: string;
    email: string;
    reference: string;
    callbackUrl?: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaymentIntentResult> {
    const res = await fetch(`${this.baseUrl}/transaction/initialize`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.secretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: input.email,
        amount: Math.round(input.amount * 100), // kobo
        currency: input.currency,
        reference: input.reference,
        callback_url: input.callbackUrl,
        metadata: input.metadata,
      }),
    });
    const body = (await res.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; reference?: string };
    };
    if (!res.ok || !body.status || !body.data) {
      throw new Error(body.message ?? `Paystack initialize failed (${res.status})`);
    }
    return {
      reference: body.data.reference ?? input.reference,
      authorizationUrl: body.data.authorization_url,
    };
  }

  async verify(reference: string): Promise<PaymentVerification> {
    const res = await fetch(`${this.baseUrl}/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${this.secretKey}` },
    });
    const body = (await res.json()) as {
      status?: boolean;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        reference?: string;
      };
    };
    const d = body.data ?? {};
    const status =
      d.status === "success" ? "success" : d.status === "failed" ? "failed" : "pending";
    return {
      verified: status === "success",
      amount: (d.amount ?? 0) / 100,
      currency: d.currency ?? "GHS",
      reference: d.reference ?? reference,
      status,
      raw: body,
    };
  }

  async verifyWebhook(rawBody: Buffer | string, signature?: string): Promise<unknown> {
    if (!signature) throw new Error("Missing Paystack signature");
    const expected = createHmac("sha512", this.secretKey)
      .update(rawBody)
      .digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new Error("Invalid Paystack webhook signature");
    }
    return JSON.parse(typeof rawBody === "string" ? rawBody : rawBody.toString("utf8"));
  }
}
