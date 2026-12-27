import PostalMime from "postal-mime";
import type { Db } from "./db.ts";
import type { AppEnv } from "./env.ts";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TEXT = 50_000;

/** HTML だけのメールを文字にする。画面では必ず文字として表示するので、ここでは読みやすさだけを考える */
export const htmlToText = (html: string): string =>
  html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6]|blockquote)\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/g, "'").replace(/&amp;/gi, "&")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** 問い合わせ先に届いたメールを保存する。失敗したら例外のまま返し、送った側に届かなかったことが伝わるようにする */
export const receiveMail = async (message: ForwardableEmailMessage, env: Pick<AppEnv, "CONTACT_EMAIL">, db: Db) => {
  if (message.to.toLowerCase() !== env.CONTACT_EMAIL.toLowerCase()) return message.setReject("Unknown address");
  if (message.rawSize > MAX_BYTES) return message.setReject("Message too large (10 MB max)");
  const mail = await PostalMime.parse(message.raw);
  const text = (mail.text?.trim() || htmlToText(mail.html ?? "")).slice(0, MAX_TEXT);
  await db.contactMail.create({
    data: {
      fromAddress: (mail.from?.address || message.from).slice(0, 320),
      fromName: (mail.from?.name ?? "").slice(0, 200),
      subject: (mail.subject ?? "").slice(0, 500),
      text,
      attachments: JSON.stringify(mail.attachments.slice(0, 50).map((a) => (a.filename || "名前なし").slice(0, 200))),
    },
  });
};
