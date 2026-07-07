"use client";

import { useEffect, useState } from "react";
import { SurchargePaymentElement } from "@/lib/surcharge/SurchargePaymentElement";
import { getProduct, DEMO_PRODUCT_ID } from "@/lib/surcharge/catalog";
import { SG_DEFAULT_FEES, netTakeHomeCents, paynowNetCents, computeCardTotalCents } from "@/lib/surcharge/fees";
import { formatMoney } from "@/lib/surcharge/money";

const product = getProduct(DEMO_PRODUCT_ID)!;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

type RegionKey = "SG" | "US" | "EU";
type FeeRow = { method: string; fee: string; net: string; tone: "high" | "mid" | "low" };

// `net` = what you keep on a 100-unit sale after that method's fee.
const FEE_TABLE: Record<RegionKey, { label: string; sym: string; rows: FeeRow[] }> = {
  SG: {
    label: "Singapore",
    sym: "S$",
    rows: [
      { method: "Card", fee: "3.4% + S$0.50", net: "S$96.10", tone: "high" },
      { method: "GrabPay", fee: "2.6%", net: "S$97.40", tone: "mid" },
      { method: "PayNow", fee: "1.3%", net: "S$98.70", tone: "low" },
    ],
  },
  US: {
    label: "United States",
    sym: "$",
    rows: [
      { method: "Card", fee: "2.9% + $0.30", net: "$96.80", tone: "high" },
      { method: "US bank account (ACH)", fee: "0.8%, max $5", net: "$99.20", tone: "low" },
    ],
  },
  EU: {
    label: "Europe",
    sym: "€",
    rows: [
      { method: "Card (EEA)", fee: "1.5% + €0.25", net: "€98.25", tone: "high" },
      { method: "SEPA Direct Debit", fee: "0.8%, max €6", net: "€99.20", tone: "low" },
    ],
  },
};

const INSTALL = `npm install stripe-surcharge-element`;

const CLIENT = `"use client";
import { SurchargePaymentElement } from "stripe-surcharge-element";
import "stripe-surcharge-element/styles.css";

export function Checkout() {
  return (
    <SurchargePaymentElement
      publishableKey={process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!}
      baseCents={10000}                 // your price, in cents
      currency="sgd"
      productId="fast-charger"          // server looks up the price by this
      confirmUrl="/api/pay/confirm"     // your route (below)
      feeConfig={{
        cardRatePct: 3.4,
        cardFixedCents: 50,
        paynowRatePct: 1.3,
        passOn: 1,                 // 0 = absorb, 1 = pass on fully
      }}
    />
  );
}`;

const SERVER = `// app/api/pay/confirm/route.ts  (your server, your secret key)
import Stripe from "stripe";
import { amountForMethod } from "stripe-surcharge-element/fees";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
const FEE_CONFIG = { cardRatePct: 3.4, cardFixedCents: 50, paynowRatePct: 1.3, passOn: 1 };

export async function POST(req: Request) {
  const { confirmationTokenId, productId } = await req.json();

  // Read the true method from the token. The client can't spoof it.
  const token = await stripe.confirmationTokens.retrieve(confirmationTokenId);
  const method = token.payment_method_preview.type;        // 'card' | 'paynow' | ...
  const amount = amountForMethod(getPrice(productId), method, FEE_CONFIG);

  const pi = await stripe.paymentIntents.create({
    amount, currency: "sgd", confirm: true,
    confirmation_token: confirmationTokenId,
    return_url: "https://you.com/return",
  });
  return Response.json({ status: pi.status, clientSecret: pi.client_secret, amountCents: amount });
}`;

export default function Page() {
  const [region, setRegion] = useState<RegionKey>("SG");
  const [passOn, setPassOn] = useState(1);

  useEffect(() => {
    const l = navigator.language || "";
    if (/[-_]US/i.test(l)) setRegion("US");
    else if (/^(de|fr|es|it|nl|pt|fi|sv|da|pl)/i.test(l)) setRegion("EU");
    else if (/[-_]SG/i.test(l)) setRegion("SG");
  }, []);

  const feeConfig = { ...SG_DEFAULT_FEES, passOn };
  const cur = product.currency;
  const base = product.baseCents;
  const cardTotal = computeCardTotalCents(base, feeConfig);
  const cardNet = netTakeHomeCents(cardTotal, "card", feeConfig);
  const paynowNet = paynowNetCents(base, feeConfig);
  const paynowFee = base - paynowNet; // Stripe still takes 1.3% on PayNow
  const cardFee = cardTotal - cardNet;
  const loss = Math.max(0, paynowNet - cardNet);

  const table = FEE_TABLE[region];

  return (
    <main className="page">
      <div className="doc">
        <header className="doc-head">
          <p className="doc-pkg">stripe-surcharge-element</p>
          <h1>Stop eating Stripe&apos;s card fees.</h1>
          <p className="doc-tagline">
            A drop-in Stripe Elements component that charges the card fee to the customer and
            keeps PayNow flat. You net the same on every sale.
          </p>
          <p className="doc-links">
            <a href="https://github.com/dlqs/stripe-surcharge-element" target="_blank" rel="noreferrer">
              GitHub
            </a>
            <span aria-hidden>·</span>
            <a href="https://www.npmjs.com/package/stripe-surcharge-element" target="_blank" rel="noreferrer">
              npm
            </a>
          </p>
        </header>

        {/* ---- Why ---- */}
        <section className="sec">
          <h2>Why</h2>
          <p className="sec-lead sec-lead--strong">
            Stripe charges you <b>2 to 3 times more for card payments</b> than for other methods
            like PayNow.
          </p>

          <div className="fees-wrap">
            <div className="fees-bar">
              <span className="fees-cap">Stripe fees</span>
              <label className="region">
                Region
                <select value={region} onChange={(e) => setRegion(e.target.value as RegionKey)}>
                  {(Object.keys(FEE_TABLE) as RegionKey[]).map((k) => (
                    <option key={k} value={k}>
                      {FEE_TABLE[k].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <table className="fees">
              <thead>
                <tr>
                  <th>Method</th>
                  <th>Stripe fee</th>
                  <th>You keep on {table.sym}100</th>
                </tr>
              </thead>
              <tbody>
                {table.rows.map((r) => (
                  <tr key={r.method}>
                    <td>{r.method}</td>
                    <td className={`fee fee--${r.tone}`}>{r.fee}</td>
                    <td className={`net net--${r.tone}`}>{r.net}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ---- How (primary) ---- */}
        <section className="sec">
          <h2>How</h2>
          <p className="sec-lead sec-lead--strong">
            We built a drop-in element on Stripe deferred Elements that automatically surcharges
            the card fee, the fee you would have paid, to the customer.
          </p>
          <p>
            The element shows the customer exactly what each method costs: card adds the fee,
            PayNow stays flat. Your server sets the real amount at charge time, so no one games
            it.
          </p>

          <pre className="code code--sh">
            <code>{INSTALL}</code>
          </pre>

          <p className="step">
            <b>Client:</b> render the element in your checkout.
          </p>
          <pre className="code">
            <code>{CLIENT}</code>
          </pre>

          <p className="step">
            <b>Server:</b> one route creates the PaymentIntent and reads the true method from the
            confirmation token, so a card payer can&apos;t dodge the surcharge.
          </p>
          <pre className="code">
            <code>{SERVER}</code>
          </pre>

          <p className="note">
            The client only needs your publishable key, already there if you use Elements. Your
            secret key never leaves your server. We never see it.
          </p>
        </section>

        {/* ---- Example (secondary) ---- */}
        <section className="sec">
          <h2>Example</h2>
          <p className="sec-lead">
            Move the surcharge dial, then toggle Card and PayNow.
          </p>

          <div className="demo-grid">
            <div className="side">
              <div className="side-label side-label--lg">Merchant (you) configures</div>
              <aside className="panel" aria-label="Merchant settings">
                <div className="dial-head">
                  <span className="k">Surcharge</span>
                  <span className="v">{Math.round(passOn * 100)}%</span>
                </div>
                <input
                  className="dial"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={passOn}
                  onChange={(e) => setPassOn(Number(e.target.value))}
                  aria-label="Card fee surcharge"
                />
                <div className="dial-legend">
                  <span>Absorb</span>
                  <span>Nudge</span>
                  <span>Full</span>
                </div>

                <div className="mledger">
                  <table className="mtable">
                    <thead>
                      <tr>
                        <th></th>
                        <th>
                          PayNow<span className="mrate">1.3%</span>
                        </th>
                        <th>
                          Card<span className="mrate">3.4% +50¢</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="ml">You charge</td>
                        <td className="mn">{formatMoney(base, cur)}</td>
                        <td className="mn">{formatMoney(cardTotal, cur)}</td>
                      </tr>
                      <tr className="mrow-fee">
                        <td className="ml">Stripe fee</td>
                        <td className="mn">−{formatMoney(paynowFee, cur)}</td>
                        <td className="mn">−{formatMoney(cardFee, cur)}</td>
                      </tr>
                      <tr className="mrow-keep">
                        <td className="ml">You keep</td>
                        <td className="mn">{formatMoney(paynowNet, cur)}</td>
                        <td className={`mn ${loss > 0 ? "mn-loss" : ""}`}>
                          {formatMoney(cardNet, cur)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className={`mledger-note ${loss > 0 ? "mledger-note--loss" : ""}`}>
                    {loss > 0 ? (
                      <>You lose {formatMoney(loss, cur)} on card.</>
                    ) : (
                      <>Same take-home, either way.</>
                    )}
                  </div>
                </div>
              </aside>
            </div>

            <div className="side">
              <div className="side-label">Customer sees</div>
              <section className="checkout" aria-label="Checkout">
                <div className="product">
                  <div className="product-figure" aria-hidden>
                    🔌
                  </div>
                  <div className="product-body">
                    <h1>{product.name}</h1>
                  </div>
                </div>

                {PUBLISHABLE_KEY ? (
                  <SurchargePaymentElement
                    publishableKey={PUBLISHABLE_KEY}
                    productId={product.id}
                    baseCents={base}
                    currency={product.currency}
                    feeConfig={feeConfig}
                    itemLabel={product.name}
                  />
                ) : (
                  <div className="pt-body">
                    <p className="pt-status pt-status--error">
                      Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY in .env.local to load the element.
                    </p>
                  </div>
                )}
              </section>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
