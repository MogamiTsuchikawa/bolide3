import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { expect, test } from "vitest";
import { verifyAdmin } from "../worker/access.ts";
import type { AppEnv } from "../worker/env.ts";

const TEAM = "https://team.cloudflareaccess.com";
const env = (over: Partial<AppEnv> = {}) => ({ APP_URL: "https://bolide3.mogami.dev", ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: "aud", ...over }) as AppEnv;
const { privateKey, publicKey } = await generateKeyPair("RS256");
const other = await generateKeyPair("RS256");
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: "RS256" }] });
const token = (aud = "aud", iss = TEAM, exp = "5m", key = privateKey) => new SignJWT({ email: "me@example.com" }).setProtectedHeader({ alg: "RS256" }).setIssuer(iss).setAudience(aud).setExpirationTime(exp).sign(key);
const request = (jwt?: string, url = "https://bolide3.mogami.dev/api/admin/me") => new Request(url, { headers: jwt ? { "cf-access-jwt-assertion": jwt } : {} });

test("正しい署名だけを通す", async () => {
  expect(await verifyAdmin(request(await token()), env(), keys)).toBe("me@example.com");
  for (const bad of [await token("other"), await token("aud", "https://evil.example"), await token("aud", TEAM, "-1m"), await token("aud", TEAM, "5m", other.privateKey), "x.y.z", undefined])
    expect(await verifyAdmin(request(bad), env(), keys)).toBeNull();
});
test("Access の設定がなければ誰も通さない", async () => {
  expect(await verifyAdmin(request(await token()), env({ ACCESS_AUD: "" }), keys)).toBeNull();
  expect(await verifyAdmin(request(await token()), env({ ACCESS_TEAM_DOMAIN: "" }), keys)).toBeNull();
});
test("開発用の抜け道は localhost だけで効く", async () => {
  const dev = { DEV_ADMIN_EMAIL: "dev@example.com" };
  expect(await verifyAdmin(request(undefined, "http://localhost:5193/api/admin/me"), env({ ...dev, APP_URL: "http://localhost:5193" }))).toBe("dev@example.com");
  expect(await verifyAdmin(request(), env(dev))).toBeNull();
  expect(await verifyAdmin(request(undefined, "http://localhost/api/admin/me"), env(dev))).toBeNull();
});
