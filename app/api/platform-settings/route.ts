/**
 * GET  /api/platform-settings  -- returns the singleton branding row
 * POST /api/platform-settings  -- upserts (admin only), busts tenant cache
 */
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { adminClient } from '@/lib/admin-client';
import { requireRole, isAuthError } from '@/lib/api-auth';
import { createClient } from '@supabase/supabase-js';
import { normalizeGaMeasurementId } from '@/lib/analytics';
import { datesToStore, recapErrors, todayKey, RECAP_PRESETS } from '@/lib/learner-recap';

export const dynamic = 'force-dynamic';


export async function GET() {
  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
  const { data } = await anon
    .from('platform_settings')
    .select('*')
    .eq('id', 'default')
    .maybeSingle();

  return NextResponse.json({ data });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(req, ['admin', 'instructor']);
  if (isAuthError(auth)) return auth.error;

  let body: any;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const safeUrl = (v: unknown): string | null => {
    if (typeof v !== 'string') return null;
    const s = v.trim();
    if (!s) return null;
    try {
      const { protocol } = new URL(s);
      if (protocol !== 'https:' && protocol !== 'http:') return null;
    } catch {
      if (!s.startsWith('/')) return null;
    }
    return s;
  };

  const record: Record<string, any> = { id: 'default', updated_at: new Date().toISOString() };
  if (body.appName        !== undefined) record.app_name        = body.appName.trim()        || null;
  if (body.orgName        !== undefined) record.org_name        = body.orgName.trim()        || null;
  if (body.appUrl         !== undefined) record.app_url         = safeUrl(body.appUrl);
  if (body.logoUrl        !== undefined) record.logo_url        = safeUrl(body.logoUrl);
  if (body.logoDarkUrl    !== undefined) record.logo_dark_url   = safeUrl(body.logoDarkUrl);
  if (body.brandColor     !== undefined) record.brand_color     = body.brandColor.trim()     || null;
  if (body.senderName     !== undefined) record.sender_name     = body.senderName.trim()     || null;
  if (body.teamName       !== undefined) record.team_name       = body.teamName.trim()       || null;
  if (body.supportEmail   !== undefined) record.support_email   = body.supportEmail.trim()   || null;
  if (body.appDescription !== undefined) record.app_description = body.appDescription.trim() || null;
  if (body.faviconUrl     !== undefined) record.favicon_url     = safeUrl(body.faviconUrl);
  if (body.emailBannerUrl !== undefined) record.email_banner_url = safeUrl(body.emailBannerUrl);
  if (body.whatsappCommunityUrl !== undefined) record.whatsapp_community_url = safeUrl(body.whatsappCommunityUrl);
  // Rejected rather than nulled like the URL fields: a mistyped measurement ID collects nothing,
  // and an admin who is told "saved" would go looking for visitor numbers that were never being
  // recorded. Blank clears the column and turns analytics off.
  if (body.googleAnalyticsId !== undefined) {
    const raw = typeof body.googleAnalyticsId === 'string' ? body.googleAnalyticsId.trim() : '';
    const gaId = raw ? normalizeGaMeasurementId(raw) : null;
    if (raw && !gaId) {
      return NextResponse.json(
        { error: 'Measurement ID should look like G-XXXXXXXXXX. Copy it from GA4 Admin, Data streams.' },
        { status: 400 },
      );
    }
    record.google_analytics_id = gaId;
  }
  // Coerced with === true rather than trusted: a form can send the string 'false', which is
  // truthy, and this one field decides whether strangers can create accounts on the platform.
  if (body.publicSignupEnabled !== undefined) record.public_signup_enabled = body.publicSignupEnabled === true;
  // The learner recap is saved as a whole: the switch, the preset and all four dates. The default
  // full year is stored as nulls, so it keeps repeating every year.
  if (body.recapEnabled !== undefined) {
    const dates = { from: body.recapFrom, to: body.recapTo, showFrom: body.recapShowFrom, showUntil: body.recapShowUntil };
    const errors = recapErrors(dates);
    const firstError = errors.from ?? errors.to ?? errors.showFrom ?? errors.showUntil;
    if (!RECAP_PRESETS.some(p => p.id === body.recapPreset) || firstError) {
      return NextResponse.json({ error: firstError ?? 'Choose a period for the learner recap.' }, { status: 400 });
    }
    const stored = datesToStore({ preset: body.recapPreset, ...dates }, todayKey());
    Object.assign(record, {
      recap_enabled: body.recapEnabled === true,
      recap_preset: body.recapPreset,
      recap_period_start: stored?.from ?? null, recap_period_end: stored?.to ?? null,
      recap_show_from: stored?.showFrom ?? null, recap_show_until: stored?.showUntil ?? null,
    });
  }

  const { error } = await adminClient()
    .from('platform_settings')
    .upsert(record, { onConflict: 'id' });

  if (error) {
    console.error('[platform-settings]', error);
    return NextResponse.json({ error: 'Failed to save platform settings.' }, { status: 500 });
  }

  revalidateTag('tenant-settings');
  return NextResponse.json({ ok: true });
}
