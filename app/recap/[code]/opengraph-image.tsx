// The picture a shared recap link shows in a feed: the learner's card in the landscape shape
// (1200 x 627), on the platform's brand colour.

import { ImageResponse } from 'next/og';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { learnerType, recapWording } from '@/lib/learner-recap';
import { getSharedRecap } from '@/lib/recap-share';

export const size = { width: 1200, height: 627 };
export const contentType = 'image/png';
export const alt = 'A learner recap';

const TYPE_NAME = { skill: 'Skill Builder', hands: 'Hands-on Pro', cert: 'Certified Pro', streak: 'Steady Streaker', live: 'Live Learner' } as const;

export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const [shared, t] = await Promise.all([getSharedRecap(code), getTenantSettings()]);
  const ground = t.brandColor || '#1713F1';
  let site = '';
  try { site = new URL(t.appUrl).host.replace(/^www\./, ''); } catch { /* no site line */ }
  if (!shared) {
    return new ImageResponse(<div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: ground, color: '#fff', fontSize: 64, fontWeight: 800 }}>{t.appName}</div>, size);
  }
  const r = shared.recap;
  const words = shared.name.trim().split(/\s+/).filter(Boolean);
  const initials = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] ?? 'L').slice(0, 2)).toUpperCase();
  const title = recapWording(r.period, '').card.split(/(\d{4})/);
  const plural = (n: number, one: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : `${one}s`}`;
  const stats = [
    r.courseCount && plural(r.courseCount, 'course'), r.certCount && plural(r.certCount, 'certificate'),
    r.experiences.length && plural(r.experiences.length, 'job simulation'), r.longestStreak && `${r.longestStreak} day streak`,
    r.xp && `${r.xp.toLocaleString('en-GB')} XP`, r.liveCount && plural(r.liveCount, 'live session'), r.assignmentCount && plural(r.assignmentCount, 'assignment'),
  ].filter(Boolean).slice(0, 6) as string[];
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: ground, color: '#fff', padding: '56px 64px 44px' }}>
        <div style={{ display: 'flex', flex: 1, gap: 48 }}>
          <div style={{ display: 'flex', flexDirection: 'column', width: 470, gap: 26 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <div style={{ width: 78, height: 78, borderRadius: 39, background: '#FF982F', color: '#161616', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, fontWeight: 900 }}>{initials}</div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontSize: 32, fontWeight: 800 }}>{shared.name || 'Learner'}</div>
                <div style={{ fontSize: 22, opacity: 0.8 }}>{`Learner at ${t.appName}`}</div>
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', fontSize: 72, fontWeight: 900, lineHeight: 1.02, letterSpacing: -2 }}>
              {title.map((p, i) => <span key={i} style={{ color: /^\d{4}$/.test(p) ? '#FF982F' : '#fff', whiteSpace: 'pre' }}>{p}</span>)}
            </div>
            <div style={{ display: 'flex', alignSelf: 'flex-start', padding: '10px 22px', borderRadius: 99, background: '#F3EEE4', color: '#161616', fontSize: 26, fontWeight: 800, border: '3px solid #161616' }}>{TYPE_NAME[learnerType(r)]}</div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', flex: 1, gap: 16, alignContent: 'flex-start' }}>
            {stats.map(s => (
              <div key={s} style={{ display: 'flex', width: 268, padding: '22px 24px', borderRadius: 22, background: '#fff', color: '#161616', border: '3px solid #161616', fontSize: 30, fontWeight: 900 }}>{s}</div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, fontWeight: 800, opacity: 0.85 }}>
          <span>{t.appName}</span><span>{site}</span>
        </div>
      </div>
    ),
    size,
  );
}
