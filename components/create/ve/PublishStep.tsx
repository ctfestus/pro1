'use client';

// The Publish step of the virtual experience editor: who can take it, subscription plans, the
// deadline and the link.

import React from 'react';
import { PlanAccessPicker } from '@/components/PlanAccessPicker';
import { FreeUntilField } from '@/components/FreeUntilField';
import { palette } from '@/components/dashboard/subscriptions/ui';
import { SwitchRow, TickList } from '@/components/create/EditorKit';
import { type ThemeColors } from '@/lib/theme';
import { contentPath } from '@/lib/content-link';

export function PublishStep({ C, card, inp, availableToEveryone, setAvailableToEveryone, freeUntil, setFreeUntil, cohorts, selectedCohorts, setSelectedCohorts, experienceId, deadlineDays, setDeadlineDays, slug, setSlug }: {
  C: ThemeColors;
  card: React.CSSProperties;
  inp: React.CSSProperties;
  availableToEveryone: boolean;
  setAvailableToEveryone: (on: boolean) => void;
  freeUntil: string;
  setFreeUntil: (day: string) => void;
  cohorts: { id: string; name: string }[];
  selectedCohorts: string[];
  setSelectedCohorts: React.Dispatch<React.SetStateAction<string[]>>;
  experienceId: string | null;
  deadlineDays: string;
  setDeadlineDays: (days: string) => void;
  slug: string;
  setSlug: (slug: string) => void;
}) {
  const P = palette(C);
  // Only the bootcamp cohorts listed here; a plan's own cohort is managed by the plan picker.
  const listedCohortCount = selectedCohorts.filter(id => cohorts.some(c => c.id === id)).length;
  return (
    <div className="space-y-4">

                    {/* Target Audience card */}
                    <div style={card} className="p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2"><h3 className="text-base font-semibold" style={{ color: C.text }}>Who can take it</h3><span className="text-xs" style={{ color: C.muted }}>{availableToEveryone ? 'Everyone' : `${listedCohortCount} cohort${listedCohortCount === 1 ? '' : 's'}`}</span></div>
                      <SwitchRow C={C} title="Available to everyone" on={availableToEveryone} onChange={on => { setAvailableToEveryone(on); if (!on) setFreeUntil(''); }}
                        sub="Anyone with an account can open it, including learners not in a cohort. Cohorts and plans keep their access when this is turned off." />
                      {availableToEveryone && <FreeUntilField value={freeUntil} onChange={setFreeUntil} C={C} />}
                      {cohorts.length === 0
                        ? <p className="text-sm" style={{ color: C.muted }}>No bootcamp cohorts yet.</p>
                        : <TickList C={C} items={cohorts} selected={selectedCohorts}
                            onToggle={id => setSelectedCohorts(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])} />}
                    </div>

                    {/* Subscription plans card */}
                    <div style={card} className="p-5">
                      <PlanAccessPicker contentTable="virtual_experiences" contentId={experienceId} />
                    </div>

                    {/* Deadline card */}
                    <div style={card} className="p-5 space-y-3">
    <h3 className="text-base font-semibold" style={{ color: C.text }}>Deadline</h3>
                      <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl self-start" style={{ background: C.page }}>
                        {['', '7', '14', '30'].map(days => {
                          const selected = deadlineDays === days;
                          return (
                            <button key={days || 'none'} type="button" aria-pressed={selected} onClick={() => setDeadlineDays(days)}
                              className="h-[34px] px-3.5 rounded-[9px] text-[13px] font-semibold"
                              style={selected ? { background: P.sel, color: P.onSel } : { color: C.muted }}>
                              {days ? `${days} days` : 'No deadline'}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          style={{ ...inp, width: 80, textAlign: 'center' }}
                          type="number"
                          min={1}
                          max={365}
                          placeholder=""
                          value={deadlineDays}
                          onChange={e => setDeadlineDays(e.target.value.replace(/\D/g, ''))}
                        />
                        <span className="text-sm" style={{ color: C.muted }}>days from assignment</span>
                      </div>
                      <p className="text-[11px]" style={{ color: C.faint }}>Students have this many days from when their cohort is assigned to complete the experience. Leave blank for no deadline.</p>
                    </div>

                    {/* Link card */}
                    <div style={card} className="p-5 space-y-3">
                      <h3 className="text-base font-semibold" style={{ color: C.text }}>Link</h3>
                      <div className="flex items-center overflow-hidden" style={{ ...inp, padding: 0 }}>
                        <span className="self-stretch flex items-center px-3 text-sm" style={{ color: C.faint, borderRight: `1px solid ${C.divider}` }}>/</span>
                        <input type="text" value={slug} aria-label="End of the link"
                          onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                          placeholder="my-experience" className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm outline-none" style={{ color: C.text }} />
                      </div>
                      <p className="text-[11px] break-all" style={{ color: C.faint }}>
                        {slug
                          ? `${typeof window !== 'undefined' ? window.location.origin : ''}${contentPath({ slug, content_type: 'virtual_experience' })}`
                          : 'Leave blank and a link is made from the title when you save.'}
                      </p>
                      <p className="text-[11px]" style={{ color: C.faint }}>Changing it after sharing breaks links you have already sent out.</p>
                    </div>

                    </div>
  );
}
