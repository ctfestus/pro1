'use client';

/**
 * A certification's credential as a landscape card: the platform's name, an optional line, the title and
 * the seal. It sizes itself to its box. `soft` is the light version for a page's own surfaces,
 * without the platform's name; otherwise it is on the tenant's primary colour, as a shared card is.
 */
import { useTenant } from '@/components/TenantProvider';
import { SEAL_CHECK, SEAL_EDGE, SEAL_RIBBONS, onColour } from '@/lib/share-card';

const SEAL = '#00B95C';

export function CredentialCard({ line, title, soft = false }: { line?: string; title: string; soft?: boolean }) {
  const { appName, primaryColor } = useTenant();
  const ink = soft ? 'var(--ink)' : onColour(primaryColor);
  const mark = soft ? '#3E93FF' : ink;
  return (
    <div style={{ position: 'relative', overflow: 'hidden', width: '100%', aspectRatio: '600 / 314', boxSizing: 'border-box', containerType: 'inline-size', background: soft ? 'var(--credbg)' : primaryColor, color: ink, textAlign: 'left' }}>
      <svg aria-hidden="true" viewBox="0 0 600 314" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <circle cx="10" cy="300" r="120" fill="none" stroke={mark} strokeOpacity="0.16" strokeWidth="2" strokeDasharray="6 10" />
        <circle cx="10" cy="300" r="180" fill="none" stroke={mark} strokeOpacity="0.12" strokeWidth="2" />
        <circle cx="560" cy="0" r="120" fill="none" stroke={mark} strokeOpacity="0.1" strokeWidth="2" />
        <path d="M352 34 L355 43 L364 46 L355 49 L352 58 L349 49 L340 46 L349 43 Z" fill={mark} />
        <rect x="318" y="70" width="14" height="6" rx="2" fill={SEAL} transform="rotate(-28 325 73)" />
        <circle cx="336" cy="200" r="4" fill={SEAL} />
        <path d="M574 196 L577 205 L586 208 L577 211 L574 220 L571 211 L562 208 L571 205 Z" fill={SEAL} />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 320 350" style={{ position: 'absolute', right: '4%', top: '9%', width: '31%' }}>
        {SEAL_RIBBONS.map(d => <path key={d} d={d} fill={SEAL} opacity="0.75" />)}
        <path d={SEAL_EDGE} fill={SEAL} stroke={SEAL} strokeWidth="8" strokeLinejoin="round" />
        <circle cx="160" cy="160" r="104" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="3" strokeDasharray="6 8" />
        <path d={SEAL_CHECK} fill="none" stroke="#FFFFFF" strokeWidth="18" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {!soft && appName && <div style={{ position: 'absolute', left: '5%', right: '45%', top: '9%', fontSize: '3.4cqw', lineHeight: 1.3, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{appName}</div>}
      <div style={{ position: 'absolute', left: '5%', right: '38%', top: soft ? '16%' : '30%' }}>
        {line && <div style={{ fontSize: '3.6cqw', lineHeight: 1.3, fontWeight: 700 }}>{line}</div>}
        {/* A long title is set smaller so it stays inside the card. */}
        <div style={{ marginTop: line ? '1.4cqw' : 0, fontSize: title.length > 70 ? '4.4cqw' : '5.67cqw', lineHeight: 1.08, letterSpacing: '-0.03em', fontWeight: 700, overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: 5, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{title}</div>
      </div>
    </div>
  );
}
