import type { Appearance } from "@stripe/stripe-js";

/**
 * Theme the Stripe Payment Element (rendered in an iframe) to match the host
 * checkout: enamel surfaces, jade accent, Inter type, matching radii.
 */
export const appearance: Appearance = {
  theme: "stripe",
  variables: {
    colorPrimary: "#0e7a66",
    colorBackground: "#ffffff",
    colorText: "#181712",
    colorTextSecondary: "#6e6b60",
    colorDanger: "#c63a22",
    fontFamily: "Inter, system-ui, sans-serif",
    fontSizeBase: "15px",
    borderRadius: "10px",
    spacingUnit: "3.4px",
  },
  rules: {
    ".Input": {
      border: "1px solid #ece9e0",
      boxShadow: "none",
      padding: "11px 12px",
    },
    ".Input:focus": {
      border: "1px solid #0e7a66",
      boxShadow: "0 0 0 3px rgba(14,122,102,0.14)",
    },
    ".Tab, .Block": {
      border: "1px solid #ece9e0",
      boxShadow: "none",
    },
    ".Tab:hover": {
      border: "1px solid #ddd9cd",
    },
    ".Tab--selected": {
      border: "1px solid #0e7a66",
      boxShadow: "0 0 0 1px #0e7a66",
    },
    ".Label": {
      fontWeight: "500",
      color: "#6e6b60",
    },
  },
};

/** Load Inter inside the Elements iframe so the themed fontFamily resolves. */
export const elementsFonts = [
  {
    cssSrc:
      "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&display=swap",
  },
];
