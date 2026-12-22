import { DetailStyles } from '@/components/public-page/style';

/**
 * A public course, path or experience page while it loads, in the page's own layout. Drawn on the
 * server before the theme is known, so its colours follow the data-theme attribute.
 */
export function DetailPageSkeleton({ sitePrimary }: { sitePrimary: string }) {
  const bar = (width: string | number, height: number, background = 'var(--chip)', marginTop = 0) =>
    <div className="animate-pulse" style={{ width, maxWidth: '100%', height, marginTop, borderRadius: 8, background }} />;
  const onHero = 'rgba(255,255,255,0.2)';
  return (
    <div className="dp dp-skel" aria-busy="true" style={{ '--site': sitePrimary, minHeight: '100vh', background: 'var(--page)' } as React.CSSProperties}>
      <DetailStyles />
      <div style={{ height: 64, background: 'var(--card)' }}>
        <div className="mx-auto flex h-full max-w-[1240px] items-center justify-between px-4 sm:px-6">{bar(120, 30)}{bar(84, 36)}</div>
      </div>
      <div className="dp-grid">
        <div className="dp-ground" />
        <div className="dp-hero">
          {bar(150, 18, onHero)}
          {bar('85%', 44, onHero, 22)}
          {bar('60%', 44, onHero, 10)}
          {bar('95%', 18, onHero, 24)}
          {bar('90%', 18, onHero, 10)}
          {bar('55%', 18, onHero, 10)}
          <div style={{ marginTop: 28, paddingTop: 20, borderTop: '1px solid var(--heroline)', display: 'flex', gap: 24 }}>{bar(90, 20, onHero)}{bar(100, 20, onHero)}{bar(90, 20, onHero)}</div>
        </div>
        <div className="dp-side">
          <div className="dp-stick">
            <div className="dp-nocover animate-pulse" style={{ background: 'var(--chip)' }} />
            <div className="dp-offer" style={{ paddingBottom: 24 }}>{bar(190, 20)}{bar(240, 40)}{bar('100%', 50)}{bar(150, 18)}{bar(200, 18)}{bar(180, 18)}</div>
          </div>
        </div>
        <div className="dp-main">
          <div style={{ marginTop: 32, display: 'flex', gap: 28 }}>{bar(130, 20)}{bar(70, 20)}{bar(90, 20)}</div>
          <div style={{ marginTop: 48 }}>{bar(260, 32)}</div>
          <ul className="dp-outs">
            {[0, 1, 2, 3].map(i => <li key={i}>{bar(44, 44, 'var(--disc)')}{bar('90%', 16, 'var(--disc)')}{bar('65%', 16, 'var(--disc)')}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
