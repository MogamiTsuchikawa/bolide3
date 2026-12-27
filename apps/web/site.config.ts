/** 運営者ごとに変える、公開してよい値。自分で運営するときは、ここと cloudflare.config.ts を書き換える */
type Site = {
  domain: string;
  mailFrom: string;
  /** 画面に出す連絡先。届いたメールはシステム管理者画面で読める。使わないなら null */
  contact: string | null;
  /** 自分で用意した利用規約とプライバシーポリシーのURL。null なら画面に出さない */
  terms: string | null;
  privacy: string | null;
};

export const site: Site = {
  domain: "bolide3.mogami.dev",
  mailFrom: "noreply@bolide3.mogami.dev",
  contact: "contact@bolide3.mogami.dev",
  terms: "/terms",
  privacy: "/privacy",
};

/** src/pages/Legal.tsx の文面は bolide3.mogami.dev の運営者のもの。ほかの場所では表示しない */
export const legalFor = ({ domain, terms, privacy }: Site) => {
  const own = (url: string | null, page: string) => (domain === "bolide3.mogami.dev" || url !== page ? url : null);
  return { terms: own(terms, "/terms"), privacy: own(privacy, "/privacy") };
};
export const legal = legalFor(site);
