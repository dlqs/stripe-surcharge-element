/** Format integer minor units (cents) as a currency string. */
export function formatMoney(cents: number, currency = "sgd", locale = "en-SG"): string {
  const s = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency.toUpperCase(),
    currencyDisplay: "narrowSymbol",
  }).format(cents / 100);
  // en-SG renders SGD as a bare "$"; disambiguate to the local "S$".
  if (currency.toLowerCase() === "sgd") return s.replace(/^\$/, "S$");
  return s;
}
