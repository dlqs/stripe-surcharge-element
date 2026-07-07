/** Shared request/response contracts between the element and the server. */

export interface ConfirmRequest {
  confirmationTokenId: string;
  productId: string;
  /**
   * DEMO ONLY: lets the config panel drive the pass-through so the charge
   * matches the preview. Production servers ignore client input here and use
   * their own merchant setting. Clamped to 0..1 server-side.
   */
  passOn?: number;
}

export interface ConfirmResponse {
  status: string; // PaymentIntent.status (succeeded | requires_action | processing | ...)
  clientSecret: string | null;
  paymentIntentId: string;
  amountCents: number; // the authoritative amount actually charged
  method: string; // the true method read from the confirmation token
}

export interface ConfirmError {
  error: string;
}
