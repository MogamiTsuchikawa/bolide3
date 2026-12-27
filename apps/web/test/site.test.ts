import { expect, test } from "vitest";
import { analyticsFor, legalFor, site } from "../site.config.ts";

test("bolide3 の規約は、ほかのドメインでは表示しない", () => {
  expect(legalFor(site)).toEqual({ terms: "/terms", privacy: "/privacy" });
  expect(legalFor({ ...site, domain: "example.com" })).toEqual({ terms: null, privacy: null });
  expect(legalFor({ ...site, domain: "example.com", terms: "https://example.com/tos", privacy: null })).toEqual({ terms: "https://example.com/tos", privacy: null });
});

test("公式の測定IDは、ほかのドメインでは使わない", () => {
  expect(analyticsFor(site)).toBe(site.analytics);
  expect(analyticsFor({ ...site, domain: "example.com" })).toBeNull();
  expect(analyticsFor({ ...site, domain: "example.com", analytics: "G-OTHER" })).toBe("G-OTHER");
});
