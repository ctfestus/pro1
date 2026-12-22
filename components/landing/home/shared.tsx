import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { ArrowRight } from '@phosphor-icons/react';
import { siteLink } from '@/lib/home-sections';

/** A link typed in Site settings. Other websites open in a new tab; a blank one shows nothing. */
export function SiteLink({ url, className, style, children }: { url: string; className?: string; style?: CSSProperties; children: ReactNode }) {
  const link = siteLink(url);
  if (!link) return null;
  return link.external
    ? <a href={link.href} target="_blank" rel="noopener noreferrer" className={className} style={style}>{children}</a>
    : <Link href={link.href} className={className} style={style}>{children}</Link>;
}

/** A section's title and line, with an optional link to the section's own page on the right. */
export function Heading({ title, sub, font, link, action }: {
  title: string; sub?: string; font?: string; link?: { href: string; label: string }; action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div>
        <h2 style={{ fontFamily: font }}>{title}</h2>
        {sub && <p className="hp-sub">{sub}</p>}
      </div>
      {link && (
        <Link href={link.href} className="inline-flex min-h-11 items-center gap-2 font-bold">
          {link.label}<ArrowRight size={16} weight="bold" aria-hidden="true" />
        </Link>
      )}
      {action}
    </div>
  );
}
