// Learner recap links (/recap/<code>): the code, and reading a shared recap for the public page.

import { randomInt } from 'crypto';
import { createClient } from '@supabase/supabase-js';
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

/** A shared recap by its code, or null. Service role: the public page has no session. */
export async function getSharedRecap(code: string): Promise<{ recap: Recap; name: string } | null> {
  if (!isShareCode(code)) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  const { data } = await createClient(url, key, { auth: { persistSession: false } })
    .from('recap_shares').select('recap, learner_name').eq('code', code).maybeSingle();
  if (!data) return null;
  const recap = data.recap as Recap;
  // Links made before experiences and paths had cards stored only their titles.
  recap.experiences = (recap.experiences ?? []).map(e => (typeof e === 'string'
    ? { title: e, image: '', level: '', tags: [], tools: [], industry: '' } : e));
  recap.paths = (recap.paths ?? []).map(p => (typeof p === 'string'
    ? { title: p, image: '', description: '', items: 0, tools: [], tags: [] } : p));
  return { recap, name: data.learner_name ?? '' };
}
