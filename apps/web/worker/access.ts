import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { AppEnv } from "./env.ts";

const keys = new Map<string, JWTVerifyGetKey>();
const LOCAL = new Set(["localhost", "127.0.0.1"]);

/** Cloudflare Access が付けた署名を確かめ、管理者のメールアドレスを返す。設定がなければ誰も通さない */
export const verifyAdmin = async (request: Request, env: AppEnv, getKeys?: JWTVerifyGetKey): Promise<string | null> => {
  if (env.DEV_ADMIN_EMAIL && LOCAL.has(new URL(env.APP_URL).hostname) && LOCAL.has(new URL(request.url).hostname)) return env.DEV_ADMIN_EMAIL;
  const issuer = env.ACCESS_TEAM_DOMAIN.replace(/\/$/, "");
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!issuer || !env.ACCESS_AUD || !token) return null;
  if (!keys.has(issuer)) keys.set(issuer, createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`)));
  try {
    const { payload } = await jwtVerify(token, getKeys ?? keys.get(issuer)!, { issuer, audience: env.ACCESS_AUD, algorithms: ["RS256"] });
    return typeof payload.email === "string" ? payload.email : null;
  } catch {
    return null;
  }
};
