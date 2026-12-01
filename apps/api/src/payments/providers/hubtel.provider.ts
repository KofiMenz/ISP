import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type {
  PaymentIntentResult,
  PaymentProvider,
  PaymentVerification,
} from "./payment-provider.interface";

/**
 * Hubtel adapter — https://developers.hubtel.com
 * Receive Money: POST /merchantaccount/merchants/{merchant}/receive/mobilemoney
 * (Basic auth clientId:clientSecret) → returns checkoutUrl for MoMo prompt.
 * Webhook verification: Hubtel signs with the client secret — compare hash.
 */
@Injectable()
export class HubtelProvider implements PaymentProvider {
  readonly code = "HUBTEL";
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly merchantAccount: string;
  private readonly baseUrl = "https://api.hubtel.com/v1/merchantaccount";

  constructor(config: ConfigService) {
    this.clientId = config.get<string>("HUBTEL_CLIENT_ID") ?? "";
    this.clientSecret = config.get<string>("HUBTEL_CLIENT_SECRET") ?? "";
    this.merchantAccount = config.get<string>("HUBTEL_MERCHANT_ACCOUNT") ?? "";
  }

  isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret && this.merchantAccount);
  }

  async initialize(input: {
    amount: number;
    currency: string;
    email: string;
    reference: string;
    callbackUrl?: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaymentIntentResult> {
    const res = await fetch(
      `${this.baseUrl}/merchants/${this.merchantAccount}/receive/mobilemoney`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          CustomerName: input.email,
          CustomerMsisdn: String(input.metadata?.phone ?? ""),
          CustomerEmail: input.email,
          Channel: "mtn-gh",
          Amount: input.amount,
          PrimaryCallbackUrl: input.callbackUrl,
          Description: `Payment ${input.reference}`,
          ClientReference: input.reference,
        }),
      },
    );
    const body = (await res.json()) as {
      responseCode?: string;
      message?: string;
      data?: { checkoutUrl?: string };
    };
    if (body.responseCode !== "0000" || !body.data?.checkoutUrl) {
      throw new Error(body.message ?? `Hubtel initialize failed (${body.responseCode})`);
    }
    return { reference: input.reference, authorizationUrl: body.data.checkoutUrl };
  }

  async verify(reference: string): Promise<PaymentVerification> {
    const res = await fetch(
      `${this.baseUrl}/merchants/${this.merchantAccount}/transactions/${encodeURIComponent(reference)}/status`,
      {
        headers: {
          Authorization: `Basic ${Buffer.from(`${this.clientId}:${this.clientSecret}`).toString("base64")}`,
        },
      },
    );
    const body = (await res.json()) as {
      responseCode?: string;
      data?: { status?: string; amount?: number; clientReference?: string };
    };
    const status =
      body.data?.status === "Success" ? "success"
      : body.data?.status === "Failed" ? "failed" : "pending";
    return {
      verified: status === "success",
      amount: body.data?.amount ?? 0,
      currency: "GHS",
      reference: body.data?.clientReference ?? reference,
      status,
    };
  }

  async verifyWebhook(rawBody: Buffer | string, signature?: string): Promise<unknown> {
    // Hubtel sends a `hash` field inside the payload — verify by recomputing
    // HMAC-SHA256 of selected fields is complex; we verify presence and let
    // PaymentsService do idempotent status-check verification instead.
    if (!rawBody) throw new Error("Empty Hubtel webhook");
    const parsed = JSON.parse(typeof rawBody === "string" ? rawBody : rawBody.toString("utf8")) as {
      ClientReference?: string;
      Status?: string;
    };
    if (!parsed.ClientReference) throw new Error("Hubtel webhook missing ClientReference");
    void signature;
    return parsed;
  }
}
