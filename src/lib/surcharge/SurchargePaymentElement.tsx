"use client";

import { useMemo, useState } from "react";
import { loadStripe, type Stripe, type StripePaymentElementChangeEvent } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import {
  type FeeConfig,
  type PayMethod,
  amountForMethod,
  surchargeCents,
  isSurchargedMethod,
} from "./fees";
import { formatMoney } from "./money";
import { appearance, elementsFonts } from "./appearance";
import { AnimatedAmount } from "./AnimatedAmount";
import type { ConfirmResponse } from "./types";

export interface SurchargePaymentElementProps {
  publishableKey: string;
  productId: string;
  baseCents: number;
  currency?: string;
  /** Fee config for the live preview. `passOn` also drives the demo charge. */
  feeConfig: FeeConfig;
  /** Methods to offer, in order. Defaults to card + PayNow. */
  enabledMethods?: string[];
  /** Line-item label shown in the price summary. */
  itemLabel?: string;
  onSuccess?: (paymentIntentId: string) => void;
}

// Cache the Stripe instance per publishable key across renders.
const stripeCache = new Map<string, Promise<Stripe | null>>();
function getStripe(pk: string): Promise<Stripe | null> {
  let p = stripeCache.get(pk);
  if (!p) {
    p = loadStripe(pk);
    stripeCache.set(pk, p);
  }
  return p;
}

export function SurchargePaymentElement(props: SurchargePaymentElementProps) {
  const { publishableKey, baseCents, feeConfig } = props;
  const currency = props.currency ?? "sgd";
  const methods = props.enabledMethods ?? ["card", "paynow"];
  const stripePromise = useMemo(() => getStripe(publishableKey), [publishableKey]);

  // Default to the card (surcharged) view: Stripe preselects a method, and card
  // is the conservative higher figure — if the payer picks PayNow it corrects
  // DOWN (a pleasant "save"), never surprising them upward.
  const [method, setMethod] = useState<PayMethod>("card");
  const displayAmount = amountForMethod(baseCents, method, feeConfig);

  return (
    <Elements
      stripe={stripePromise}
      options={{
        mode: "payment",
        amount: displayAmount,
        currency,
        paymentMethodTypes: methods,
        appearance,
        fonts: elementsFonts,
      }}
    >
      <CheckoutForm
        {...props}
        currency={currency}
        method={method}
        onMethod={setMethod}
        displayAmount={displayAmount}
      />
    </Elements>
  );
}

type Phase = "idle" | "submitting" | "action" | "success" | "pending" | "error";

function CheckoutForm({
  productId,
  baseCents,
  currency,
  feeConfig,
  method,
  onMethod,
  displayAmount,
  itemLabel = "Item",
  onSuccess,
}: SurchargePaymentElementProps & {
  currency: string;
  method: PayMethod;
  onMethod: (m: PayMethod) => void;
  displayAmount: number;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const surcharged = isSurchargedMethod(method);
  const surcharge = surchargeCents(baseCents, feeConfig);
  const showFee = surcharged && surcharge > 0;
  const busy = phase === "submitting" || phase === "action";

  function onChange(e: StripePaymentElementChangeEvent) {
    if (e.value.type && e.value.type !== method) onMethod(e.value.type as PayMethod);
  }

  async function pay() {
    if (!stripe || !elements) return;
    setPhase("submitting");
    setMessage(null);

    const submit = await elements.submit();
    if (submit.error) {
      setPhase("error");
      setMessage(submit.error.message ?? "Please check your payment details.");
      return;
    }

    const ct = await stripe.createConfirmationToken({ elements });
    if (ct.error || !ct.confirmationToken) {
      setPhase("error");
      setMessage(ct.error?.message ?? "Could not prepare payment.");
      return;
    }

    let res: Response;
    try {
      res = await fetch("/api/surcharge/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          confirmationTokenId: ct.confirmationToken.id,
          productId,
          passOn: feeConfig.passOn,
        }),
      });
    } catch {
      setPhase("error");
      setMessage("Network error. Please try again.");
      return;
    }

    const data = (await res.json()) as ConfirmResponse & { error?: string };
    if (!res.ok || data.error) {
      setPhase("error");
      setMessage(data.error ?? "Payment failed.");
      return;
    }

    let status = data.status;
    if (status === "requires_action" && data.clientSecret) {
      setPhase("action");
      const next = await stripe.handleNextAction({ clientSecret: data.clientSecret });
      if (next.error) {
        setPhase("error");
        setMessage(next.error.message ?? "Authentication failed.");
        return;
      }
      status = next.paymentIntent?.status ?? status;
    }

    finalize(status, data.amountCents);
  }

  function finalize(status: string, amountCents: number) {
    if (status === "succeeded") {
      setPhase("success");
      setMessage(`Paid ${formatMoney(amountCents, currency)}. Thank you.`);
      onSuccess?.("");
    } else if (status === "processing" || status === "requires_action") {
      // PayNow settles out-of-band; the webhook confirms it.
      setPhase("pending");
      setMessage("Waiting for PayNow. Approve in your banking app to finish.");
    } else {
      setPhase("error");
      setMessage("Payment was not completed. Please try another method.");
    }
  }

  return (
    <div className="pt-body">
      {/* Price summary — sits ABOVE the payment fields, so the re-price is the
          first thing the eye lands on when the method changes. */}
      <div className="summary" data-method={surcharged ? "card" : "flat"}>
        <div className="summary-line">
          <span>{itemLabel}</span>
          <span className="summary-num">{formatMoney(baseCents, currency)}</span>
        </div>
        {/* Accordion: the card fee row expands/collapses on method change. */}
        <div className={`summary-fee${showFee ? " summary-fee--open" : ""}`}>
          <div className="summary-line summary-line--fee">
            <span>Card processing fee</span>
            <span className="summary-num">+{formatMoney(surcharge, currency)}</span>
          </div>
        </div>
        <div className="summary-total">
          <span className="summary-total-label">
            Total <span className="summary-method">{surcharged ? "by card" : "by PayNow"}</span>
          </span>
          <AnimatedAmount cents={displayAmount} currency={currency} className="amt" />
        </div>

        {surcharged && (
          <div className="nudge nudge--save" key="save">
            <span className="nudge-badge">Tip</span>
            <span>
              Select a <strong>non-card payment method</strong> to skip the card fee.
            </span>
          </div>
        )}
      </div>

      <p className="section-label">Payment method</p>
      <div className="pt-element">
        <PaymentElement
          onChange={onChange}
          options={{
            layout: { type: "tabs", defaultCollapsed: false },
            defaultValues: { billingDetails: { address: { country: "SG" } } },
            // Disable Apple/Google Pay and Link's inline "save your info" signup,
            // which otherwise doubles the height of the card form. `link` isn't in
            // the public typings but Stripe.js honors it.
            wallets: { applePay: "never", googlePay: "never", link: "never" } as {
              applePay: "never";
              googlePay: "never";
            },
          }}
        />
      </div>

      <button className="pay" onClick={pay} disabled={busy || phase === "success"}>
        {busy ? (
          <>
            <span className="spinner" aria-hidden />
            {phase === "action" ? "Authenticating…" : "Processing…"}
          </>
        ) : phase === "success" ? (
          "Paid"
        ) : (
          `Pay ${formatMoney(displayAmount, currency)}`
        )}
      </button>

      {message && (
        <p
          className={`pt-status ${
            phase === "error"
              ? "pt-status--error"
              : phase === "success"
                ? "pt-status--ok"
                : "pt-status--pending"
          }`}
          role={phase === "error" ? "alert" : "status"}
        >
          {message}
        </p>
      )}

    </div>
  );
}
