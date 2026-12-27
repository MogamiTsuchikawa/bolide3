import { DAY_MS, generateRoomId, RETENTION_DAYS, roomSettingsSchema, type RoomSettings } from "@bolide3/shared";
import type { Db } from "./db.ts";
import type { AppEnv } from "./env.ts";

export const MAX_ROOMS_PER_USER = 50;
const HOUR_MS = 3_600_000;
export const IDLE_MS = RETENTION_DAYS * DAY_MS;

export const roomStub = (env: AppEnv, roomId: string) => env.ROOMS.get(env.ROOMS.idFromName(roomId));

export const readSettings = (json: string): RoomSettings => {
  try {
    return roomSettingsSchema.parse(JSON.parse(json));
  } catch {
    return roomSettingsSchema.parse({});
  }
};

const isCodeTaken = (error: unknown) => /UNIQUE constraint failed: Room\.code|P2002/.test(String(error) + JSON.stringify(error));

/**
 * 受付を始める。受付中の数の確認と更新を1文で行い、同時に押されても上限を超えないようにする。
 * IDを持っていなければ新しく割り当てる。
 */
export const openRoom = async (db: Db, roomId: string, ownerId: string): Promise<boolean> => {
  for (let attempt = 0; ; attempt++) {
    const now = new Date();
    try {
      const updated = await db.$executeRaw`
        UPDATE "Room" SET "open" = 1, "code" = COALESCE("code", ${generateRoomId()}), "lastActivityAt" = ${now}, "updatedAt" = ${now}
        WHERE "id" = ${roomId} AND "ownerId" = ${ownerId} AND "open" = 0 AND "suspendedAt" IS NULL
          AND (SELECT COUNT(*) FROM "Room" AS r WHERE r."ownerId" = ${ownerId} AND r."open" = 1)
            < (SELECT "maxOpenRooms" FROM "User" WHERE "id" = ${ownerId} AND "suspendedAt" IS NULL)`;
      return updated === 1;
    } catch (error) {
      if (attempt >= 5 || !isCodeTaken(error)) throw error;
    }
  }
};

/** IDを新しいものに替える。古いIDはすぐに使えなくなる */
export const renewCode = async (db: Db, roomId: string, ownerId: string): Promise<string | null> => {
  for (let attempt = 0; ; attempt++) {
    const code = generateRoomId();
    try {
      const { count } = await db.room.updateMany({ where: { id: roomId, ownerId, code: { not: null } }, data: { code } });
      return count ? code : null;
    } catch (error) {
      if (attempt >= 5 || !isCodeTaken(error)) throw error;
    }
  }
};

/** 投稿のたびに D1 へ書かないよう、最後の記録から1時間たっていたときだけ更新する */
export const touchRoom = async (db: Db, room: { id: string; lastActivityAt: Date }) => {
  if (Date.now() - room.lastActivityAt.getTime() < HOUR_MS) return;
  await db.room.updateMany({ where: { id: room.id }, data: { lastActivityAt: new Date() } });
};

/**
 * 投稿のないまま7日たったルームの受付を止め、IDを解放する。
 * 最後の投稿の記録は最大1時間遅れるため、その分だけ余裕を持たせて早く止まらないようにする。
 */
export const releaseIdleRooms = async (env: AppEnv, db: Db, now = Date.now()): Promise<number> => {
  const cutoff = new Date(now - IDLE_MS - HOUR_MS);
  const idle = await db.room.findMany({ where: { code: { not: null }, lastActivityAt: { lt: cutoff } }, select: { id: true }, take: 200, orderBy: { lastActivityAt: "asc" } });
  let released = 0;
  for (const { id } of idle) {
    // 一覧を取ったあとに投稿されていれば止めない
    const { count } = await db.room.updateMany({ where: { id, lastActivityAt: { lt: cutoff } }, data: { open: false, code: null } });
    if (!count) continue;
    released++;
    await roomStub(env, id).release();
  }
  return released;
};
