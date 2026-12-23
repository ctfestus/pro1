/**
 * Free access for many items at once: the Free access tab on the Promotions page.
 *
 * GET  lists the published courses, virtual experiences, learning paths and certifications with
 *      their free state, the free published paths that open them to everyone too (freeVia), and
 *      who keeps access once free access ends: the item's own cohorts and plans, or else a
 *      learning path with cohorts that includes it.
 * POST makes the given published items free, with an optional last free day, or ends free
 *      access. Each item's owner can change it, and an admin can change any, as on the cohort
 *      content route.
 *
 * Free access sits on top of cohorts and plans (migration 265), so neither action touches them.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireRole, isAuthError } from '@/lib/api-auth';
import { PROMOTABLE_TABLES, resolveFreeUntil, type PromotableTable } from '@/lib/free-promotions';
import { revalidatePricingPage } from '@/lib/revalidate-pricing';

export const dynamic = 'force-dynamic';

const OWNER_COL: Record<PromotableTable, string> = {
  courses: 'user_id',
  virtual_experiences: 'user_id',
  learning_paths: 'instructor_id',
  certifications: 'user_id',
};

const MAX_ITEMS = 500;

export async function GET(req: NextRequest) {
  const auth = await requireRole(req, ['instructor', 'admin']);
  if (isAuthError(auth)) return auth.error;
  const db = auth.serviceDb;

  const [lists, cohorts, plans] = await Promise.all([
    Promise.all(PROMOTABLE_TABLES.map((table) => db.from(table)
      .select(`id, title, available_to_everyone, free_until, cohort_ids, ${OWNER_COL[table]}${table === 'learning_paths' ? ', item_ids' : ''}`)
      .eq('status', 'published')
      .order('title'))),
    db.from('cohorts').select('id, name'),
    db.from('subscription_plans').select('cohort_id, name'),
  ]);
  const failed = [...lists, cohorts, plans].find((result) => result.error);
  if (failed) {
    console.error('[free-access] load error:', failed.error);
    return NextResponse.json({ error: 'Could not load the content list.' }, { status: 500 });
  }

  // A plan grants access through its own cohort, so that cohort is shown by the plan's name.
  const names = new Map<string, string>((cohorts.data ?? []).map((c: any) => [c.id, c.name]));
  for (const plan of plans.data ?? []) if (plan.cohort_id) names.set(plan.cohort_id, plan.name);
  const paths = (lists[PROMOTABLE_TABLES.indexOf('learning_paths')].data ?? []) as any[];

  const items = PROMOTABLE_TABLES.flatMap((table, index) => ((lists[index].data ?? []) as any[]).map((row) => {
    const keeps = ((row.cohort_ids ?? []) as string[]).map((id) => names.get(id)).filter((name): name is string => !!name);
    const viaPaths = keeps.length || table === 'learning_paths'
      ? []
      : paths.filter((path) => (path.item_ids ?? []).includes(row.id) && (path.cohort_ids ?? []).length > 0).map((path) => path.title as string);
    // A published path that is free opens its items to everyone, whatever their own switch says.
    const freeVia = table === 'learning_paths'
      ? []
      : paths.filter((path) => path.available_to_everyone === true && (path.item_ids ?? []).includes(row.id)).map((path) => path.id as string);
    return {
      table,
      id: row.id as string,
      title: row.title as string,
      free: row.available_to_everyone === true,
      freeUntil: (row.free_until ?? null) as string | null,
      editable: auth.role === 'admin' || row[OWNER_COL[table]] === auth.user.id,
      keeps,
      viaPaths,
      freeVia,
    };
  }));

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ['instructor', 'admin']);
  if (isAuthError(auth)) return auth.error;
  const db = auth.serviceDb;

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const { items, free, freeUntil } = body ?? {};
  if (typeof free !== 'boolean') return NextResponse.json({ error: 'free must be true or false.' }, { status: 400 });
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
    return NextResponse.json({ error: 'Choose the content to change.' }, { status: 400 });
  }
  const ids = new Map<PromotableTable, string[]>();
  for (const item of items) {
    if (!PROMOTABLE_TABLES.includes(item?.table) || typeof item?.id !== 'string' || !item.id) {
      return NextResponse.json({ error: 'Choose the content to change.' }, { status: 400 });
    }
    ids.set(item.table, [...(ids.get(item.table) ?? []), item.id]);
  }

  const until = resolveFreeUntil(free, free ? (freeUntil ?? null) : null);
  if (!until.ok) return NextResponse.json({ error: until.error }, { status: 400 });

  let changed = 0;
  const failures: string[] = [];
  for (const [table, tableIds] of ids) {
    let update = db.from(table)
      .update({ available_to_everyone: free, free_until: until.value })
      .in('id', tableIds)
      .eq('status', 'published');
    if (auth.role !== 'admin') update = update.eq(OWNER_COL[table], auth.user.id);
    const { data, error } = await update.select('id');
    if (error) failures.push(`${table}: ${error.message}`);
    else changed += data?.length ?? 0;
  }

  if (changed) revalidatePricingPage();
  if (failures.length) {
    console.error('[free-access] update error:', failures);
    return NextResponse.json({ error: 'Some content could not be updated. Reload the list to see what changed.', changed }, { status: 500 });
  }
  return NextResponse.json({ ok: true, changed, skipped: items.length - changed });
}
