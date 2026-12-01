/** Result of initializing a gateway payment intent. */
export interface PaymentIntentResult {
  /** Gateway reference/transaction id */
  reference: string;
  /** URL the customer should be redirected to (checkout / USSD prompt / MoMo push) */
  authorizationUrl?: string;
  /** Raw provider payload for debugging (never contains secrets) */
  providerPayload?: unknown;
}

export interface PaymentVerification {
  verified: boolean;
  amount: number; // in major units (e.g. GHS)
  currency: string;
  reference: string;
  status: "success" | "failed" | "pending";
  raw?: unknown;
}

/**
 * Every payment gateway must implement this contract.
 * Verification MUST happen server-to-server — never trust client callbacks.
 */
export interface PaymentProvider {
  readonly code: string; // "PAYSTACK" | "HUBTEL" | "MANUAL"
  isConfigured(): boolean;
  initialize(input: {
    amount: number; // major units
    currency: string;
    email: string;
    reference: string;
    callbackUrl?: string;
    metadata?: Record<string, unknown>;
  }): Promise<PaymentIntentResult>;
  verify(reference: string): Promise<PaymentVerification>;
  /** Verify webhook signature; return parsed body or throw. */
  verifyWebhook(rawBody: Buffer | string, signature?: string): Promise<unknown>;
}
