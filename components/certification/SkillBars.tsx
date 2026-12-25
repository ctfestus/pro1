/** Each skill's score as a bar against the pass mark: green at or above it, amber below. */
export function SkillBars({ skills, passmark }: { skills: { name: string; pct: number }[]; passmark: number }) {
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {skills.map(({ name, pct }) => (
        <div key={name}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 14, lineHeight: '20px' }}>
            <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{name}</span>
            <span style={{ color: 'var(--muted)', fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>
          </div>
          <div style={{ position: 'relative', marginTop: 6, height: 8, borderRadius: 4, background: 'var(--track)' }}>
            <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: pct >= passmark ? '#16A34A' : '#F59E0B' }} />
            <span title={`Pass mark ${passmark}%`} style={{ position: 'absolute', left: `${passmark}%`, top: -3, bottom: -3, width: 2, marginLeft: -1, borderRadius: 2, background: 'var(--ink)' }} />
          </div>
        </div>
      ))}
    </div>
  );
}
