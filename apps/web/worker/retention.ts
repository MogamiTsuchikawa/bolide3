import { DAY_MS, RECORD_RETENTION_DAYS } from "@bolide3/shared";
import type { Db } from "./db.ts";

/** プライバシーポリシーに書いた期限を過ぎた記録を消す */
export const deleteExpired = async (db: Db, now = Date.now()) => {
  const expired = { expiresAt: { lt: new Date(now) } };
  const old = new Date(now - RECORD_RETENTION_DAYS * DAY_MS);
  await db.session.deleteMany({ where: expired });
  await db.verification.deleteMany({ where: expired });
  await db.contactMail.deleteMany({ where: { receivedAt: { lt: old } } });
  await db.auditLog.deleteMany({ where: { createdAt: { lt: old } } });
};
