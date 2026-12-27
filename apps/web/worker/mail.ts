import type { AppEnv } from "./env.ts";

type Mail = { to: string; subject: string; lead: string; action: string; url: string };
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const sendMail = async (env: AppEnv, { to, subject, lead, action, url }: Mail) => {
  const note = "心当たりがないときは、このメールを無視してください。";
  await env.EMAIL.send({
    to,
    from: { email: env.MAIL_FROM, name: "bolide3" },
    subject,
    text: `${lead}\n\n${action}:\n${url}\n\n${note}`,
    html: `<!doctype html><html lang="ja"><body style="font-family:sans-serif;line-height:1.7;color:#111"><p>${escape(lead)}</p><p><a href="${escape(url)}" style="display:inline-block;background:#000080;color:#fff;padding:10px 20px;text-decoration:none">${escape(action)}</a></p><p style="color:#555;font-size:13px">ボタンが押せないときは、次のURLを開いてください。<br>${escape(url)}</p><p style="color:#555;font-size:13px">${note}</p></body></html>`,
  });
};
