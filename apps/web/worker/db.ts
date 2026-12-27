import { PrismaD1 } from "@prisma/adapter-d1";
import type { AppEnv } from "./env.ts";
import { PrismaClient } from "./generated/prisma/client.ts";

/** D1 では対話型トランザクションが使えず、$transaction([...]) も途中で失敗すると巻き戻らない。1文で済む更新にすること */
export const createDb = (env: Pick<AppEnv, "DB">) => new PrismaClient({ adapter: new PrismaD1(env.DB) });
export type Db = ReturnType<typeof createDb>;
