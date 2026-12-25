'use client';

/** A question the learner has to answer before going on, such as leaving the exam. Escape closes it. */
import { useEffect, type ReactNode } from 'react';
import { examTheme } from '@/components/certification/exam-style';

export function ExamDialog({ dark, title, children, close, closeLabel = 'Cancel', action, busy = false }: {
  dark: boolean;
  title: string;
  children: ReactNode;
  close: () => void;
  closeLabel?: string;
  /** The buttons that go ahead, above the one that closes. */
  action?: ReactNode;
  /** An action is under way, so the question cannot be closed until it finishes. */
  busy?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close, busy]);
  return (
    <div className={examTheme(dark)}>
      <div className="ex-scrim">
        <div role="dialog" aria-modal="true" aria-label={title} className="ex-dialog ex-up">
          <h2>{title}</h2>
          {children}
          <div>
            {action}
            <button type="button" autoFocus onClick={close} disabled={busy} className={`ex-btn ${action ? 'ex-sec' : 'ex-pri'}`}>{closeLabel}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
