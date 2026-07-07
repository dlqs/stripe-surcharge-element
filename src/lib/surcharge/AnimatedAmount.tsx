"use client";

import NumberFlow from "@number-flow/react";

/**
 * The signature figure: a **number ticker** (rolling digits) so the price change
 * on card <-> PayNow is obvious and satisfying. Tabular by construction, so the
 * digits don't jump around as they roll.
 */
function symbolFor(currency: string): string {
  if (currency.toLowerCase() === "sgd") return "S$"; // disambiguate from bare "$"
  const part = new Intl.NumberFormat("en", {
    style: "currency",
    currency: currency.toUpperCase(),
    currencyDisplay: "narrowSymbol",
  })
    .formatToParts(0)
    .find((p) => p.type === "currency");
  return part?.value ?? "";
}

export function AnimatedAmount({
  cents,
  currency,
  className,
}: {
  cents: number;
  currency: string;
  className?: string;
}) {
  return (
    <NumberFlow
      value={cents / 100}
      prefix={symbolFor(currency)}
      format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
      className={className}
      willChange
    />
  );
}
