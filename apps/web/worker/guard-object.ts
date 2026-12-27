import { DurableObject } from "cloudflare:workers";
import type { AppEnv } from "./env.ts";

const WINDOW_MS = 10 * 60_000;
const MAX_MISSES = 100;

/** 接続元ごとに、存在しないルームIDを試した回数を数える。6文字のIDを総当たりで探すのを防ぐ */
export class GuardObject extends DurableObject<AppEnv> {
  async isBlocked(): Promise<boolean> {
    return this.misses() >= MAX_MISSES;
  }

  async miss(): Promise<void> {
    const misses = this.misses() + 1;
    this.ctx.storage.kv.put("misses", misses);
    if (misses === 1) {
      this.ctx.storage.kv.put("until", Date.now() + WINDOW_MS);
      await this.ctx.storage.setAlarm(Date.now() + WINDOW_MS);
    }
  }

  override async alarm() {
    await this.ctx.storage.deleteAll();
  }

  private misses(): number {
    const until = this.ctx.storage.kv.get<number>("until") ?? 0;
    return until > Date.now() ? (this.ctx.storage.kv.get<number>("misses") ?? 0) : 0;
  }
}
