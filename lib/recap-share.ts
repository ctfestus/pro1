// Learner recap links (/recap/<code>): the code, and reading a shared recap for the public page.

import { randomInt } from 'crypto';
import { cache } from 'react';
import { createClient } from '@supabase/supabase-js';
import { loadRecap } from '@/lib/learner-recap-data';
import type { Recap } from '@/lib/learner-recap';

// No 0/o, 1/l/i: a code read aloud or retyped stays right.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** "ama-x7k2p9qd": the learner's first name for a friendly link, then 8 random characters. */
export function newShareCode(name: string): string {
  const first = (name.split(/\s+/)[0] ?? '').toLowerCase().replace(/[^a-z]/g, '').slice(0, 12);
  const rand = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return first ? `${first}-${rand}` : rand;
}

export const isShareCode = (code: string) => /^[a-z0-9-]{8,30}$/.test(code);

/**
 * A shared recap by its code, or null. Service role: the public page has no session.
 *
 * Built from the learner's records each time the link is opened, for the learner and period the
 * link was made for, so it always matches what the learner sees: a copy saved when the link was
 * made would keep whatever the recap held that day (links made before course covers existed showed
 * none). The saved copy is shown only if the records cannot be read. Cached per request, as the
 * page and its metadata both ask for it.
 */
export const getSharedRecap = cache(async (code: string): Promise<{ recap: Recap; name: string } | null> => {
  if (!isShareCode(code)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const db = createClient(url, key, { auth: { persistSession: false } });
  const { data } = await db.from('recap_shares')
    .select('student_id, period_from, period_to, learner_name, recap').eq('code', code).maybeSingle();
  if (!data) return null;
  const name = data.learner_name ?? '';
  const saved = data.recap as Recap;
  try {
    const period = { preset: saved.period?.preset ?? 'year', from: data.period_from, to: data.period_to };
    return { recap: await loadRecap(db, data.student_id, period), name };
  } catch (err) {
    console.error('[recap-share] could not build the recap, showing the saved copy', err);
  }
  // Copies saved before experiences and paths had cards hold only their titles.
  saved.experiences = (saved.experiences ?? []).map(e => (typeof e === 'string'
    ? { title: e, image: '', level: '', tags: [], tools: [], industry: '' } : e));
  saved.paths = (saved.paths ?? []).map(p => (typeof p === 'string'
    ? { title: p, tools: [], items: [] } : p));
  return { recap: saved, name };
});
