// A learner's recap, shared as a link (/recap/<code>): anyone with the link can watch it, without
// signing in. Not indexed by search engines; the learner can turn the link off at any time.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SharedRecap } from '@/components/LearnerRecap';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { recapWording } from '@/lib/learner-recap';
import { getSharedRecap } from '@/lib/recap-share';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { code } = await params;
  const [shared, t] = await Promise.all([getSharedRecap(code), getTenantSettings()]);
  if (!shared) return { title: t.appName, robots: { index: false } };
  const first = shared.name.split(/\s+/)[0];
  const title = `${first ? `${first}'s` : 'A'} ${recapWording(shared.recap.period, '').card.replace(/^My /, '')} on ${t.appName}`;
  const description = `Watch ${first || 'their'} recap, then get your own.`;
  return { title, description, robots: { index: false }, openGraph: { title, description }, twitter: { card: 'summary_large_image', title, description } };
}

export default async function SharedRecapPage({ params }: Props) {
  const { code } = await params;
  const shared = await getSharedRecap(code);
  if (!shared) notFound();
  return <SharedRecap recap={shared.recap} name={shared.name} />;
}
