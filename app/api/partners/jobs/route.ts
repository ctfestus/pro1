// Partners > Jobs: staff (admins and instructors) post and manage the jobs students see under
// Opportunities. Staff publish directly; there is no approval step in this release.
//
// GET                          every job, newest first, with its status.
// POST { ...JobForm }          publish a job.
// PUT  { id, ...JobForm }      save changes to a job.
// PUT  { id, status }          close a job ('closed') or reopen it ('published').

import { NextRequest, NextResponse } from 'next/server';
import { requireRole, isAuthError, type AuthedRole } from '@/lib/api-auth';
import { sanitizeRichText } from '@/lib/sanitize';
import { JOB_FIELDS, jobFormErrors, jobRowFromForm, todayUtc, type JobForm } from '@/lib/opportunities';

export const dynamic = 'force-dynamic';

const STAFF = ['admin', 'instructor'];

const text = (value: unknown) => (typeof value === 'string' ? value : '');

function formFrom(body: Record<string, unknown>): JobForm {
  return {
    partner_id: text(body.partner_id) || null,
    company_name: text(body.company_name),
    company_logo: text(body.company_logo) || null,
    title: text(body.title),
    employment_type: text(body.employment_type),
    work_mode: text(body.work_mode),
    location: text(body.location),
    deadline: text(body.deadline),
    salary: text(body.salary),
    description: text(body.description),
    responsibilities: text(body.responsibilities),
    qualifications: text(body.qualifications),
    skills: Array.isArray(body.skills) ? body.skills : [],
    min_education: text(body.min_education),
    apply_method: body.apply_method === 'email' ? 'email' : 'link',
    apply_to: text(body.apply_to),
  };
}

/** The checked row, or the first problem as a 400. A partner job takes the partner's name. */
async function rowFor(body: Record<string, unknown>, db: AuthedRole['serviceDb'], isNew: boolean)
  : Promise<{ error: NextResponse } | { row: ReturnType<typeof jobRowFromForm> }> {
  const form = formFrom(body);
  const errors = jobFormErrors(form, { partnerJob: !!form.partner_id, isNew });
  const first = Object.values(errors).find(Boolean);
  if (first) return { error: NextResponse.json({ error: first }, { status: 400 }) };
  if (form.partner_id) {
    const { data: partner } = await db.from('partners').select('name').eq('id', form.partner_id).maybeSingle();
    if (!partner) return { error: NextResponse.json({ error: 'That partner no longer exists.' }, { status: 400 }) };
    form.company_name = partner.name;
  }
  const row = jobRowFromForm(form);
  // The three long fields are rich text from the editor: keep only the formatting it makes.
  return { row: {
    ...row,
    description: sanitizeRichText(row.description),
    responsibilities: sanitizeRichText(row.responsibilities),
    qualifications: row.qualifications && sanitizeRichText(row.qualifications),
  } };
}

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, STAFF);
  if (isAuthError(auth)) return auth.error;

  const { data, error } = await auth.serviceDb.from('job_opportunities').select(JOB_FIELDS)
    .order('created_at', { ascending: false });
  if (error) return NextResponse.json({ error: 'Could not load jobs.' }, { status: 500 });
  return NextResponse.json({ jobs: data ?? [] });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, STAFF);
  if (isAuthError(auth)) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  const checked = await rowFor(body, auth.serviceDb, true);
  if ('error' in checked) return checked.error;

  const { data, error } = await auth.serviceDb.from('job_opportunities')
    .insert({ ...checked.row, status: 'published', created_by: auth.user.id })
    .select(JOB_FIELDS)
    .single();
  if (error) return NextResponse.json({ error: 'Could not publish the job.' }, { status: 500 });
  return NextResponse.json({ job: data });
}

export async function PUT(req: NextRequest) {
  const auth = await requireRole(req, STAFF);
  if (isAuthError(auth)) return auth.error;

  const body = await req.json().catch(() => null);
  const id = body && typeof body === 'object' ? text(body.id) : '';
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400 });

  let update: Record<string, unknown>;
  if ('status' in body && Object.keys(body).length === 2) {
    if (body.status !== 'published' && body.status !== 'closed') {
      return NextResponse.json({ error: 'Status must be published or closed.' }, { status: 400 });
    }
    // A reopened job with a past deadline would still be hidden from students.
    if (body.status === 'published') {
      const { data: current } = await auth.serviceDb.from('job_opportunities').select('deadline').eq('id', id).maybeSingle();
      if (current && current.deadline < todayUtc()) {
        return NextResponse.json({ error: 'The deadline has passed. Edit the job and set a new deadline to reopen it.' }, { status: 400 });
      }
    }
    update = { status: body.status };
  } else {
    const checked = await rowFor(body, auth.serviceDb, false);
    if ('error' in checked) return checked.error;
    update = checked.row;
  }

  const { data, error } = await auth.serviceDb.from('job_opportunities')
    .update(update)
    .eq('id', id)
    .select(JOB_FIELDS)
    .maybeSingle();
  if (error) return NextResponse.json({ error: 'Could not save the job.' }, { status: 500 });
  if (!data) return NextResponse.json({ error: 'That job no longer exists.' }, { status: 404 });
  return NextResponse.json({ job: data });
}
