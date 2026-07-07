import { describe, it, expect } from "vitest";
import {
  SG_DEFAULT_FEES,
  type FeeConfig,
  effectiveCardRate,
  paynowNetCents,
  fullCardTotalCents,
  computeCardTotalCents,
  surchargeCents,
  amountForMethod,
  netTakeHomeCents,
  quote,
} from "./fees";

const cfg = (over: Partial<FeeConfig> = {}): FeeConfig => ({ ...SG_DEFAULT_FEES, ...over });

describe("effectiveCardRate", () => {
  it("is the domestic rate as a fraction by default", () => {
    expect(effectiveCardRate(cfg())).toBeCloseTo(0.034, 10);
  });
  it("adds cross-border when configured", () => {
    expect(effectiveCardRate(cfg({ crossBorderPct: 1.5 }))).toBeCloseTo(0.049, 10);
  });
});

describe("gross-up (full pass-through => indifference)", () => {
  it("grosses up so the fee on the surcharge is itself recovered", () => {
    const base = 10_000; // S$100.00
    const c = cfg();
    const full = fullCardTotalCents(base, c);
    const pnNet = paynowNetCents(base, c); // 9870, the target net

    // There IS a surcharge.
    expect(full).toBeGreaterThan(base);

    // A NON-grossed-up total (target net + fixed, i.e. not dividing by 1-rate)
    // would leave the merchant short of the target once Stripe takes its cut...
    const ungrossed = pnNet + c.cardFixedCents;
    expect(netTakeHomeCents(ungrossed, "card", c)).toBeLessThan(pnNet);
    // ...whereas the grossed-up total actually recovers the target net.
    expect(netTakeHomeCents(full, "card", c)).toBeGreaterThanOrEqual(pnNet);
  });

  it("makes the merchant net (card) equal the PayNow net at passOn=1", () => {
    for (const base of [500, 1_999, 5_000, 10_000, 12_345, 250_000]) {
      const c = cfg({ passOn: 1 });
      const cardTotal = computeCardTotalCents(base, c);
      const cardNet = netTakeHomeCents(cardTotal, "card", c);
      const pnNet = paynowNetCents(base, c);
      // Within a couple of cents of rounding, the merchant is indifferent.
      expect(Math.abs(cardNet - pnNet)).toBeLessThanOrEqual(2);
      // And rounding never leaves the merchant short vs PayNow.
      expect(cardNet).toBeGreaterThanOrEqual(pnNet - 1);
    }
  });
});

describe("passOn dial", () => {
  const base = 10_000;
  it("absorbs entirely at 0 (consumer pays base)", () => {
    expect(computeCardTotalCents(base, cfg({ passOn: 0 }))).toBe(base);
    expect(surchargeCents(base, cfg({ passOn: 0 }))).toBe(0);
  });
  it("is monotonic across the dial", () => {
    const s0 = surchargeCents(base, cfg({ passOn: 0 }));
    const s50 = surchargeCents(base, cfg({ passOn: 0.5 }));
    const s100 = surchargeCents(base, cfg({ passOn: 1 }));
    expect(s0).toBeLessThan(s50);
    expect(s50).toBeLessThan(s100);
  });
  it("passes ~half the full surcharge at 0.5", () => {
    const full = surchargeCents(base, cfg({ passOn: 1 }));
    const half = surchargeCents(base, cfg({ passOn: 0.5 }));
    expect(half).toBe(Math.round(full * 0.5));
  });
  it("clamps out-of-range dial values", () => {
    expect(computeCardTotalCents(base, cfg({ passOn: -1 }))).toBe(base);
    expect(computeCardTotalCents(base, cfg({ passOn: 2 }))).toBe(
      computeCardTotalCents(base, cfg({ passOn: 1 })),
    );
  });
});

describe("amountForMethod", () => {
  const base = 10_000;
  it("keeps PayNow flat", () => {
    expect(amountForMethod(base, "paynow", cfg())).toBe(base);
  });
  it("surcharges card and any other card-backed method (closes the Link hole)", () => {
    const total = computeCardTotalCents(base, cfg());
    expect(amountForMethod(base, "card", cfg())).toBe(total);
    // 'link' is card-backed; it must be surcharged, not treated as flat.
    expect(amountForMethod(base, "link", cfg())).toBe(total);
    expect(amountForMethod(base, "grabpay", cfg())).toBe(total);
  });
});

describe("cross-border pricing", () => {
  it("charges more when cross-border is baked in", () => {
    const base = 10_000;
    const domestic = computeCardTotalCents(base, cfg());
    const intl = computeCardTotalCents(base, cfg({ crossBorderPct: 1.5 }));
    expect(intl).toBeGreaterThan(domestic);
  });
});

describe("quote", () => {
  it("exposes a consistent consumer/merchant view", () => {
    const base = 4_999;
    const q = quote(base, cfg());
    expect(q.baseCents).toBe(base);
    expect(q.surchargeCents).toBe(q.cardTotalCents - base);
    expect(q.consumerSavesWithPaynowCents).toBe(q.surchargeCents);
    expect(q.cardTotalCents).toBeGreaterThan(base);
  });
});
