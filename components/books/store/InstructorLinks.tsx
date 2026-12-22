import { SOCIAL_LOGOS } from '@/components/social-logos';
import type { SocialKey } from '@/lib/books/store';

const LABEL: Record<SocialKey, string> = {
  linkedin: 'LinkedIn', twitter: 'X', instagram: 'Instagram', github: 'GitHub', youtube: 'YouTube', website: 'Website',
};

/** The instructor's social links, each platform's own logo, opening in a new tab. */
export function InstructorLinks({ name, links, plain = false }: {
  name: string;
  links: { key: SocialKey; url: string }[];
  /** No round tile behind each logo, on the course and path pages (components/public-page). */
  plain?: boolean;
}) {
  return (
    <ul className={plain ? 'flex flex-wrap' : 'mt-4 flex flex-wrap gap-2'} style={plain ? { margin: '6px 0 0 -12px' } : undefined} aria-label={`${name} online`}>
      {links.map(({ key, url }) => (
        <li key={key}>
          <a href={url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${name} on ${LABEL[key]}`} title={LABEL[key]}
            className={plain ? 'dp-ico' : 'w-10 h-10 rounded-full inline-flex items-center justify-center transition-colors hover:bg-[#E8EBEF]'}
            style={plain ? undefined : { background: '#F4F5F7', color: '#334155' }}>
            <span className="block w-5 h-5">{SOCIAL_LOGOS[key]}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
