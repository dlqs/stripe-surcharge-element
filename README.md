# stripe-surcharge-element — demo

Live demo and integration guide for [`stripe-surcharge-element`](https://www.npmjs.com/package/stripe-surcharge-element),
a drop-in Stripe Elements component that surcharges the card fee to the customer and
keeps bank rails like PayNow flat.

**Demo:** https://dlqs.github.io/stripe-surcharge-element/

This is a static UI demo — the payment element renders and previews pricing (toggle
Card / PayNow), but there's no live charge (no server / secret key). To take real
payments you add one server route; see the guide on the page or the package README.

```bash
npm install stripe-surcharge-element
```

Built with Next.js (static export) and deployed to GitHub Pages via Actions.
