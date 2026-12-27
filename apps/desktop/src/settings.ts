import { isRoomId } from "@bolide3/shared";
import { DEFAULT_COLORS, type FlowOptions } from "@bolide3/ui";
import { z } from "zod";

const settingsSchema = z.object({
  roomId: z.string().refine((v) => v === "" || isRoomId(v)).catch(""),
  recent: z.array(z.object({ id: z.string().refine(isRoomId), name: z.string() })).max(5).catch([]),
  sec: z.number().min(3).max(20).catch(9),
  lanes: z.number().int().min(2).max(15).catch(8),
  area: z.union([z.literal(1), z.literal(0.5), z.literal(0.25)]).catch(1),
  /** 画面の高さに対する文字の大きさ (%) */
  fontPercent: z.number().min(2).max(14).catch(6),
  colors: z.array(z.string().regex(/^#[0-9a-f]{6}$/)).min(1).max(20).catch(DEFAULT_COLORS),
  edge: z.boolean().catch(true),
  animateStamps: z.boolean().catch(true),
  confetti: z.boolean().catch(true),
  display: z.number().int().min(0).nullable().catch(null),
  showQr: z.boolean().catch(true),
  onboarded: z.boolean().catch(false),
});
export type Settings = z.infer<typeof settingsSchema>;

/** 壊れた項目があっても、その項目だけ既定値に戻す */
export const parseSettings = (value: unknown): Settings =>
  settingsSchema.safeParse(value).data ?? settingsSchema.parse({});

export const rememberRoom = (settings: Settings, id: string, name: string): Settings => ({
  ...settings,
  recent: [{ id, name }, ...settings.recent.filter((r) => r.id !== id)].slice(0, 5),
});

/** 画面の高さに合わせた表示設定。プレビューと本番で同じ見えかたになる */
export const flowOptions = (s: Settings, screenHeight: number): FlowOptions => ({
  size: Math.max(8, (screenHeight * s.fontPercent) / 100),
  sec: s.sec,
  lanes: s.lanes,
  area: s.area,
  colors: s.colors,
  edge: s.edge,
  animateStamps: s.animateStamps,
  confetti: s.confetti,
});

const DAY = 86_400_000;
/** 前に調べてから1日たったか。時計が戻されたときも調べる */
export const isCheckDue = (checkedAt: number | null, now: number): boolean => checkedAt === null || Math.abs(now - checkedAt) >= DAY;
