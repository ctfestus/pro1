'use client';

/** The last step before submitting: every question in order, and what is still open. */
import { Check, CircleNotch, Sparkle } from '@phosphor-icons/react';

const RING = 2 * Math.PI * 52;
const SPARKLES = [[-6, 8, 18], [112, -2, 22], [116, 96, 16], [2, 104, 20]];

export function ExamReview({ rows, canAnswer, submitting, error, onAnswer, onSubmit }: {
  rows: { id: string; text: string; answered: boolean }[];
  /** False once the time is up. */
  canAnswer: boolean;
  submitting: boolean;
  error: string;
  onAnswer: (index: number) => void;
  onSubmit: () => void;
}) {
  const total = rows.length, done = rows.filter(row => row.answered).length, open = total - done;
  return (
    <main className="ex-in ex-up" style={{ flex: 1, paddingTop: 36, paddingBottom: 72 }}>
      <div className="ex-review">
        <div style={{ minWidth: 0 }}>
          <h1 style={{ fontSize: 28, lineHeight: '34px', letterSpacing: '-0.02em' }}>Review your answers</h1>
          <p style={{ marginTop: 8, lineHeight: '25px', color: 'var(--body)', maxWidth: '60ch' }}>Answered questions are final. You can still answer the ones you skipped, then submit.</p>
          <div style={{ marginTop: 20 }}>
            {rows.map((row, i) => (
              <div key={row.id} className="ex-row" data-ok={row.answered}>
                <span>{row.answered ? <Check size={15} weight="bold" aria-label={`Question ${i + 1}, answered`} /> : i + 1}</span>
                <span>{row.text || `Question ${i + 1}`}</span>
                {!row.answered && canAnswer && <button type="button" className="ex-btn ex-sec" onClick={() => onAnswer(i)} aria-label={`Answer question ${i + 1}`}>Answer</button>}
              </div>
            ))}
          </div>
        </div>
        <aside className="ex-sum">
          <div style={{ position: 'relative', width: 132, height: 132, margin: '0 auto' }}>
            <svg role="img" aria-label={`${done} of ${total} questions answered`} viewBox="0 0 132 132" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
              <circle cx="66" cy="66" r="52" fill="none" stroke="var(--track)" strokeWidth="10" />
              {done > 0 && <circle cx="66" cy="66" r="52" fill="none" stroke={open ? 'var(--accent,#3E93FF)' : '#16A34A'} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(done / total) * RING} ${RING}`} />}
            </svg>
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
              {open
                ? <span><span style={{ display: 'block', fontSize: 32, lineHeight: '34px', letterSpacing: '-0.03em', fontWeight: 700 }}>{done}</span><span style={{ fontSize: 13, lineHeight: '18px', color: 'var(--muted)' }}>of {total}</span></span>
                : <span style={{ width: 76, height: 76, borderRadius: '50%', background: '#16A34A', color: '#FFFFFF', display: 'grid', placeItems: 'center' }}><Check size={40} weight="bold" /></span>}
            </div>
            {!open && SPARKLES.map(([left, top, size], i) => <Sparkle key={i} aria-hidden="true" className="ex-tw" weight="fill" size={size} style={{ left, top, animationDelay: `${i * 0.2}s` }} />)}
          </div>
          <h2 style={{ marginTop: 16, fontSize: 19, lineHeight: '26px' }}>{open ? `${open} question${open === 1 ? '' : 's'} not answered` : 'All questions answered'}</h2>
          <p style={{ marginTop: 6, marginBottom: 20, fontSize: 14, lineHeight: '21px', color: 'var(--muted)' }}>{open ? 'A question without an answer is marked as incorrect.' : 'You are ready to submit.'}</p>
          <button type="button" className="ex-btn ex-pri" style={{ width: '100%', minHeight: 50, fontSize: 16 }} onClick={onSubmit} disabled={submitting}>{submitting && <CircleNotch size={16} weight="bold" className="animate-spin" />}Submit exam</button>
          {error && <p role="alert" style={{ marginTop: 12, fontSize: 14, lineHeight: '20px', color: 'var(--bad)' }}>{error}</p>}
        </aside>
      </div>
    </main>
  );
}
