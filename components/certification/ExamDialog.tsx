'use client';

/** A question the learner has to answer before going on, such as leaving the exam. Escape closes it. */
import { useEffect, type ReactNode } from 'react';
import { examTheme } from '@/components/certification/exam-style';

export function ExamDialog({ dark, title, children, close, closeLabel = 'Cancel', action }: {
  dark: boolean;
  title: string;
  children: ReactNode;
  close: () => void;
  closeLabel?: string;
  /** The button that goes ahead. */
  action?: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <div className={examTheme(dark)}>
      <div className="ex-scrim">
        <div role="dialog" aria-modal="true" aria-label={title} className="ex-dialog ex-up">
          <h2>{title}</h2>
          {children}
          <div>
            <button type="button" autoFocus onClick={close} className={`ex-btn ${action ? 'ex-sec' : 'ex-pri'}`}>{closeLabel}</button>
            {action}
          </div>
        </div>
      </div>
    </div>
  );
}
