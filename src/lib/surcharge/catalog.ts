/**
 * Demo product catalog. This is the integrator's replacement seam: the server
 * looks up the authoritative base price here, so the client can never dictate
 * the amount. Swap this for your own product/price lookup.
 */
export interface Product {
  id: string;
  name: string;
  description: string;
  baseCents: number;
  currency: string;
}

const CATALOG: Record<string, Product> = {
  "fast-charger": {
    id: "fast-charger",
    name: "Fast Charger",
    description: "65W USB-C GaN charger. Charges most laptops and phones.",
    baseCents: 10000,
    currency: "sgd",
  },
};

export function getProduct(id: string): Product | undefined {
  return CATALOG[id];
}

export function getBaseAmountCents(id: string): number {
  const p = getProduct(id);
  if (!p) throw new Error(`unknown product: ${id}`);
  return p.baseCents;
}

/** The demo's single product id. */
export const DEMO_PRODUCT_ID = "fast-charger";
