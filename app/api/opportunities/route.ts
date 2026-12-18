// Opportunities for the student dashboard: published jobs whose deadline has not passed.
//
// GET ?type=&mode=&location=&q=&page=   a page of open jobs, newest first, and the locations
//                                       of every open job for the location filter.
// GET ?id=                              one job, open or not, so details opened from a list
//                                       loaded earlier can say the job has since closed. A
//                                       closed job comes without its link or email.
//
// Any signed-in account may read. Filters, search (on search_text) and paging run in the
// database; the locations come from a second, narrow query so the location filter always lists
// every open job's location whatever else is chosen.

import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isAuthError } from '@/lib/api-auth';
import { JOB_FIELDS, isJobOpen, todayUtc, type Job } from '@/lib/opportunities';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 12;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if (isAuthError(auth)) return auth.error;

  const params = req.nextUrl.searchParams;
  const today = todayUtc();
  const db = auth.serviceDb;

  const id = params.get('id');
  if (id) {
    if (!UUID.test(id)) return NextResponse.json({ error: 'This opportunity no longer exists.' }, { status: 404 });
    const { data, error } = await db.from('job_opportunities').select(JOB_FIELDS).eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: 'Could not load this opportunity.' }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'This opportunity no longer exists.' }, { status: 404 });
    const job = data as unknown as Job;
    if (isJobOpen(job, today)) return NextResponse.json({ job, open: true });
    return NextResponse.json({ job: { ...job, application_url: null, application_email: null }, open: false });
  }

  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0);
  const type = params.get('type');
  const mode = params.get('mode');
  const location = params.get('location');
  // Wildcards and the escape character are dropped rather than escaped: no job search needs them.
  const term = (params.get('q') ?? '').trim().toLowerCase().replace(/[%_*\\]/g, '');

  let list = db.from('job_opportunities').select(JOB_FIELDS)
    .eq('status', 'published')
    .gte('deadline', today);
  if (type) list = list.eq('employment_type', type);
  if (mode) list = list.eq('work_mode', mode);
  if (location) list = list.eq('location', location);
  if (term) list = list.ilike('search_text', `%${term}%`);
  // One row past the page says whether there is another page.
  const from = page * PAGE_SIZE;
  const [listed, places] = await Promise.all([
    list.order('created_at', { ascending: false }).order('id').range(from, from + PAGE_SIZE),
    db.from('job_opportunities').select('location').eq('status', 'published').gte('deadline', today),
  ]);
  if (listed.error || places.error) return NextResponse.json({ error: 'Could not load jobs.' }, { status: 500 });

  const rows = (listed.data ?? []) as unknown as Job[];
  const locations = [...new Set((places.data ?? []).map(row => row.location as string))].sort((a, b) => a.localeCompare(b));
  return NextResponse.json({ jobs: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE, locations });
}
