'use client';

// Adding and removing what a plan unlocks, for both Create plan and the Plans tab.

import {
  applyPlanContentChanges,
  summarizePlanContentOutcomes,
  type PlanContentChange,
  type PlanContentOutcome,
} from '@/lib/plan-content-request';
import { accessToken } from './api';

export function contentTitle(contentOptions: any[], contentTable: string, contentId: string) {
  return contentOptions.find((item) => item.content_table === contentTable && item.id === contentId)?.title ?? 'this item';
}

/**
 * Runs a set of plan-content changes.
 *
 * Not all-or-nothing. Each item is its own request with its own side effects: adding to an
 * active plan emails that plan's learners, and a later failure cannot unsend that. So every
 * change comes back with what happened to it, and the caller says exactly what landed.
 */
export async function runPlanContentChanges(changes: PlanContentChange[]): Promise<{
  summary: ReturnType<typeof summarizePlanContentOutcomes>;
  total: number;
  outcomes: PlanContentOutcome[];
}> {
  if (!changes.length) return { summary: summarizePlanContentOutcomes([]), total: 0, outcomes: [] };
  const outcomes = await applyPlanContentChanges(changes, { token: await accessToken() });
  return { summary: summarizePlanContentOutcomes(outcomes), total: changes.length, outcomes };
}
