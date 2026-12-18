// Opportunities for the student dashboard: published jobs whose deadline has not passed.
//
// GET ?type=&mode=&location=&q=&page=   a page of open jobs, newest first, and the locations
//                                       of every open job for the location filter.
// GET ?id=                              one job, open or not, so details opened from a list
//                                       loaded earlier can say the job has since closed.
//
// Any signed-in account may read. Open jobs are few, so the filters and search run here on the
// open set, which also gives the location filter every location whatever else is chosen.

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
    return NextResponse.json({ job, open: isJobOpen(job, today) });
  }

  const { data, error } = await db.from('job_opportunities').select(JOB_FIELDS)
    .eq('status', 'published')
    .gte('deadline', today)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Could not load opportunities.' }, { status: 500 });
  const open = (data ?? []) as unknown as Job[];

  const type = params.get('type');
  const mode = params.get('mode');
  const location = params.get('location');
  const term = (params.get('q') ?? '').trim().toLowerCase();
  const matches = open.filter(job =>
    (!type || job.employment_type === type)
    && (!mode || job.work_mode === mode)
    && (!location || job.location === location)
    && (!term || [job.title, job.partner?.name ?? job.company_name, ...job.skills].some(text => text.toLowerCase().includes(term))));

  const page = Math.max(0, Number.parseInt(params.get('page') ?? '0', 10) || 0);
  const jobs = matches.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const locations = [...new Set(open.map(job => job.location))].sort((a, b) => a.localeCompare(b));

  return NextResponse.json({ jobs, hasMore: matches.length > (page + 1) * PAGE_SIZE, locations });
}
