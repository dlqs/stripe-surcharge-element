/**
 * stripe-surcharge-element — fee math.
 *
 * The merchant pays very different processing costs by method (Singapore):
 *   - PayNow: ~1.3% (no fixed fee)
 *   - Card:   ~3.4% + S$0.50 (plus ~1.5% cross-border on international cards)
 *
 * Goal: let the merchant pass the *card* cost on to the consumer so that, at
 * full pass-through, the merchant's net take-home is IDENTICAL whether the
 * consumer pays by card or PayNow ("indifference"). A `passOn` dial from
 * 0..1 scales the surcharge, so the merchant can instead absorb it (0) or only
 * nudge the consumer toward PayNow (somewhere between).
 *
 * Key subtlety: Stripe's percentage fee applies to the TOTAL charged amount,
 * including the surcharge itself. So recovering the fee requires a gross-up
 * (`total = (net + fixed) / (1 - rate)`), not a naive `base * (1 + rate)`.
 *
 * This module is pure and shared by client (live preview) and server
 * (authoritative charge amount). All money is integer minor units (cents).
 */

export interface FeeConfig {
  /** Card percentage rate, e.g. 3.4 for 3.4%. Domestic. */
  cardRatePct: number;
  /** Card fixed fee in cents, e.g. 50 for S$0.50. */
  cardFixedCents: number;
  /** PayNow percentage rate, e.g. 1.3 for 1.3%. No fixed fee. */
  paynowRatePct: number;
  /**
   * Optional extra percentage added to the card rate to bake in the
   * international-card cost (e.g. 1.5). Merchants who want to be indifferent
   * even on cross-border cards set this; omit to price for domestic cards.
   */
  crossBorderPct?: number;
  /**
   * Pass-through dial, 0..1.
   *   0   = absorb entirely (card consumer pays the flat base price)
   *   1   = full indifference (merchant nets the same as PayNow)
   *   0.5 = pass on half the surcharge (a nudge toward PayNow)
   */
  passOn: number;
}

/** Sensible Singapore defaults (verify against your Stripe account pricing). */
export const SG_DEFAULT_FEES: FeeConfig = {
  cardRatePct: 3.4,
  cardFixedCents: 50,
  paynowRatePct: 1.3,
  passOn: 1,
};

export type PayMethod = "card" | "paynow" | (string & {});

/**
 * Low-cost rails that are NOT surcharged (the flat price). Everything else is
 * treated as card-cost and gets the surcharge — this is what closes the
 * evasion hole: a card-backed method reported as `link` (or any other type)
 * still gets surcharged, only genuine PayNow stays flat. Extend this set if you
 * enable other cheap rails.
 */
export const FLAT_METHODS = new Set<string>(["paynow"]);

/** Whether a method incurs the card surcharge (anything not in FLAT_METHODS). */
export function isSurchargedMethod(method: PayMethod): boolean {
  return !FLAT_METHODS.has(method);
}

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

/** Card rate as a fraction, including cross-border if configured. */
export function effectiveCardRate(cfg: FeeConfig): number {
  return (cfg.cardRatePct + (cfg.crossBorderPct ?? 0)) / 100;
}

/** Merchant net if the consumer pays `baseCents` via PayNow. */
export function paynowNetCents(baseCents: number, cfg: FeeConfig): number {
  return Math.round(baseCents * (1 - cfg.paynowRatePct / 100));
}

/**
 * Fully grossed-up card total: the amount to charge a card so the merchant's
 * net equals the PayNow net (indifference). Rounded to the nearest cent so the
 * card net matches the PayNow net exactly, rather than sitting a cent above it.
 */
export function fullCardTotalCents(baseCents: number, cfg: FeeConfig): number {
  const rate = effectiveCardRate(cfg);
  // Target the PayNow net (kept unrounded here for precision).
  const targetNet = baseCents * (1 - cfg.paynowRatePct / 100);
  return Math.round((targetNet + cfg.cardFixedCents) / (1 - rate));
}

/**
 * Card total after applying the pass-through dial. The dial scales the FULL
 * surcharge, so 0 -> base (absorb) and 1 -> full indifference.
 */
export function computeCardTotalCents(baseCents: number, cfg: FeeConfig): number {
  const fullSurcharge = fullCardTotalCents(baseCents, cfg) - baseCents;
  const applied = Math.round(fullSurcharge * clamp01(cfg.passOn));
  return baseCents + Math.max(0, applied);
}

/** The surcharge (card total minus base) at the configured pass-through. */
export function surchargeCents(baseCents: number, cfg: FeeConfig): number {
  return computeCardTotalCents(baseCents, cfg) - baseCents;
}

/**
 * Authoritative charge amount for a method. This is the ONE function the server
 * calls: surcharged methods get the (grossed-up, dial-scaled) total, flat rails
 * (PayNow) pay the base. Never trust an amount computed on the client.
 */
export function amountForMethod(baseCents: number, method: PayMethod, cfg: FeeConfig): number {
  return isSurchargedMethod(method) ? computeCardTotalCents(baseCents, cfg) : baseCents;
}

/** Merchant net take-home given the actually-charged amount and method. */
export function netTakeHomeCents(chargedCents: number, method: PayMethod, cfg: FeeConfig): number {
  if (isSurchargedMethod(method)) {
    return Math.round(chargedCents * (1 - effectiveCardRate(cfg)) - cfg.cardFixedCents);
  }
  return Math.round(chargedCents * (1 - cfg.paynowRatePct / 100));
}

export interface Quote {
  /** Flat price (what a PayNow consumer pays). */
  baseCents: number;
  /** What a card consumer pays at the configured pass-through. */
  cardTotalCents: number;
  /** cardTotalCents - baseCents. */
  surchargeCents: number;
  /** Merchant net if paid by PayNow. */
  paynowNetCents: number;
  /** Merchant net if paid by card at this pass-through. */
  cardNetCents: number;
  /** What the consumer saves by choosing PayNow (== surchargeCents). */
  consumerSavesWithPaynowCents: number;
}

/** Everything the UI needs to render the card-vs-PayNow comparison. */
export function quote(baseCents: number, cfg: FeeConfig): Quote {
  const cardTotalCents = computeCardTotalCents(baseCents, cfg);
  return {
    baseCents,
    cardTotalCents,
    surchargeCents: cardTotalCents - baseCents,
    paynowNetCents: paynowNetCents(baseCents, cfg),
    cardNetCents: netTakeHomeCents(cardTotalCents, "card", cfg),
    consumerSavesWithPaynowCents: cardTotalCents - baseCents,
  };
}
