'use client';

// The settings of a "Chart makeover" task in the experience editor: what it is set to, and the
// button that opens the full-screen makeover editor. Saving there writes the task back here.

import { useMemo, useState } from 'react';
import { ChartBar } from '@phosphor-icons/react';
import { DARK_C, type ThemeColors } from '@/lib/theme';
import { normalizeMakeover } from '@/lib/chart-makeover';
import { MakeoverThumbs } from '@/components/ve/makeover/Workspace';
import type { Requirement } from '@/components/create/ve/model';
import { MakeoverEditor, type MakeoverDraft } from './MakeoverEditor';

/** The written headline is reviewed by the short answer review, which reads these fields. */
const HEADLINE_CONTEXT = 'The learner fixed a chart and wrote a one-sentence headline that should say its main point. Review only the headline.';

export function ChartMakeoverFields({ req, C, accent, update, managerName, managerTitle }: {
  req: Requirement;
  C: ThemeColors;
  /** The experience's colour, for the learner preview. */
  accent: string;
  update: (updates: Partial<Requirement>) => void;
  managerName?: string;
  managerTitle?: string;
}) {
  const dark = C.page === DARK_C.page;
  const [open, setOpen] = useState(false);
  const m = useMemo(() => normalizeMakeover(req.makeover), [req.makeover]);
  const pass = req.minScore === undefined || req.minScore === null ? 70 : req.minScore;

  const save = (d: MakeoverDraft) => {
    const write = d.makeover.headline === 'write';
    update({
      makeover: d.makeover, description: d.description, minScore: d.minScore,
      aiReview: write || undefined, expectedAnswer: write ? d.makeover.point : undefined, context: write ? HEADLINE_CONTEXT : undefined,
    });
    setOpen(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg text-[12px]" style={{ background: C.pill, color: C.muted }}>
        <ChartBar className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
        Learners fix a chart or dashboard that does not work. Each change you make in your own fix can become a check.
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-xl p-3" style={{ background: C.card }}>
        <div style={{ width: m.mode === 'one' ? 200 : 260, maxWidth: '100%', overflow: 'hidden', borderRadius: 8 }}>
          <div style={{ transform: `scale(${m.mode === 'one' ? 0.62 : 0.55})`, transformOrigin: '0 0', width: m.mode === 'one' ? 320 : 470, height: m.mode === 'one' ? 136 : 120 }}>
            <MakeoverThumbs m={m} which="bad" dark={dark} />
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[13px] font-semibold" style={{ color: C.text }}>{m.mode === 'dash' ? 'Dashboard makeover' : 'One chart makeover'}</p>
          <p className="text-[12px]" style={{ color: C.muted }}>
            {m.headline === 'write' ? 'Checks from your fix and an AI review of the headline.' : 'Checks from your fix.'} Pass mark {pass}%.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg px-4 text-[13px] font-semibold"
          style={{ height: 38, background: '#3E93FF', color: '#ffffff' }}>
          Open the makeover editor
        </button>
      </div>
      {open && (
        <MakeoverEditor dark={dark} accent={accent} managerName={managerName || 'Your manager'} managerTitle={managerTitle || ''}
          initial={{ makeover: m, description: req.description, minScore: req.minScore }} onDone={save} />
      )}
    </div>
  );
}
