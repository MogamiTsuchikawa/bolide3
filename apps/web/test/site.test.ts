import { expect, test } from "vitest";
import { legalFor, site } from "../site.config.ts";

test("bolide3 の規約は、ほかのドメインでは表示しない", () => {
  expect(legalFor(site)).toEqual({ terms: "/terms", privacy: "/privacy" });
  expect(legalFor({ ...site, domain: "example.com" })).toEqual({ terms: null, privacy: null });
  expect(legalFor({ ...site, domain: "example.com", terms: "https://example.com/tos", privacy: null })).toEqual({ terms: "https://example.com/tos", privacy: null });
});
