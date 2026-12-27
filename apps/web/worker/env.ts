import type { GuardObject } from "./guard-object.ts";
import type { RoomObject } from "./room-object.ts";

export type AppEnv = {
  DB: D1Database;
  ROOMS: DurableObjectNamespace<RoomObject>;
  GUARDS: DurableObjectNamespace<GuardObject>;
  EMAIL: SendEmail;
  AUTH_LIMIT: RateLimit;
  POST_LIMIT: RateLimit;
  APP_URL: string;
  MAIL_FROM: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  BETTER_AUTH_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** localhost のときだけ有効 */
  DEV_ADMIN_EMAIL?: string;
};
