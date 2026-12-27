import type { ReactNode } from "react";
import { Link } from "wouter";
import { legal, site } from "../../site.config.ts";

const PAGES = [["利用規約", legal.terms], ["プライバシーポリシー", legal.privacy]] as const;
const links = PAGES.flatMap(([label, url]) => (!url ? [] : [url.startsWith("/") ? <Link key={label} href={url}>{label}</Link> : <a key={label} href={url}>{label}</a>]));

export const LegalLinks = ({ children }: { children?: ReactNode }) =>
  links.length > 0 && <div className="legal-links">{children && <div>{children}</div>}{links}</div>;

export const Footer = () => (
  <footer className="taskbar"><Link href="/">bolide3</Link>{links}{site.contact && <a href={`mailto:${site.contact}`}>お問い合わせ: {site.contact}</a>}</footer>
);
