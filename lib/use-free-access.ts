'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { FreeAccess } from '@/lib/free-access';

const NONE: FreeAccess = {};

/** The items this learner has only through a free promotion. Empty until known, and if it cannot be read. */
export function useFreeAccess(): FreeAccess {
  const [free, setFree] = useState(NONE);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch('/api/student/free-access', { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (!res.ok) return;
        const { items } = await res.json();
        if (active) setFree(items ?? NONE);
      } catch { /* the tag and notice are extra: the page works without them */ }
    })();
    return () => { active = false; };
  }, []);
  return free;
}
