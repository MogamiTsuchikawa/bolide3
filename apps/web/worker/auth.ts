import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import type { Db } from "./db.ts";
import type { AppEnv } from "./env.ts";
import { sendMail } from "./mail.ts";

export const hasGoogle = (env: AppEnv) => Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

export const createAuth = (env: AppEnv, db: Db, waitUntil: (task: Promise<unknown>) => void) => {
  // 送信の成否で応答の速さが変わると、登録済みかどうかを推測されるため、待たずに返す
  const mail = (message: Parameters<typeof sendMail>[1]) =>
    waitUntil(sendMail(env, message).catch((error: unknown) => console.error("メールを送れませんでした", error)));

  return betterAuth({
    baseURL: env.APP_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: [env.APP_URL],
    database: prismaAdapter(db, { provider: "sqlite" }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) =>
        mail({ to: user.email, subject: "bolide3 パスワードの再設定", lead: "パスワードを決め直すには、1時間以内に下のボタンを押してください。", action: "パスワードを決め直す", url }),
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) =>
        mail({ to: user.email, subject: "bolide3 メールアドレスの確認", lead: "bolide3 に登録するには、1時間以内に下のボタンを押してください。", action: "メールアドレスを確認する", url }),
    },
    socialProviders: hasGoogle(env) ? { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET! } } : {},
    // 他人のアドレスで先に登録しておき、本人の Google ログインを待つ乗っ取りを防ぐ
    account: { encryptOAuthTokens: true, accountLinking: { enabled: true, requireLocalEmailVerified: true } },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await db.user.findUnique({ where: { id: session.userId }, select: { suspendedAt: true } });
            if (user?.suspendedAt) throw new APIError("FORBIDDEN", { code: "SUSPENDED", message: "suspended" });
          },
        },
      },
    },
    // 回数制限は Worker の Rate Limiting で行う
    rateLimit: { enabled: false },
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] } },
    telemetry: { enabled: false },
  });
};
export type Auth = ReturnType<typeof createAuth>;
