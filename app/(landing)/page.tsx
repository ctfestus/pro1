import type { Metadata } from 'next';
import LandingPageClient from '@/components/LandingPageClient';
import { getLandingPageData, getLandingSiteSettingsOrDefault } from '@/lib/get-landing-page-data';
import { listStoreBooksOrEmpty } from '@/lib/books/store';
import { listNavEvents } from '@/lib/events/store';
import { loadSampleCertificate } from '@/lib/certificate';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { normalizeAbsoluteBaseUrl } from '@/lib/public-url';
import { resolveConfig } from '@/lib/site-templates';

type LandingPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function cleanMetadataText(value: string, maxLength: number) {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 3).trimEnd()}...`;
}

export async function generateMetadata(): Promise<Metadata> {
  const [tenant, settings] = await Promise.all([
    getTenantSettings(),
    getLandingSiteSettingsOrDefault(),
  ]);
  const config = resolveConfig(settings.config);
  const appName = tenant.appName || tenant.orgName || 'Learning platform';
  const title = cleanMetadataText(config.heroTitle ? `${appName} | ${config.heroTitle}` : appName, 65);
  const description = cleanMetadataText(
    tenant.appDescription || `Build job-ready skills with courses, guided projects and learning paths from ${appName}.`,
    160,
  );
  const appUrl = normalizeAbsoluteBaseUrl(
    tenant.appUrl,
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  );

  return {
    metadataBase: appUrl ? new URL(appUrl) : undefined,
    title,
    description,
    alternates: { canonical: appUrl || '/' },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      url: appUrl || '/',
      siteName: appName,
      title,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function LandingPage({ searchParams }: LandingPageProps) {
  const [params, data, storeBooks, navEvents] = await Promise.all([
    searchParams,
    getLandingPageData(),
    listStoreBooksOrEmpty(),
    listNavEvents(),
  ]);
  const courseIds = data.programmes.filter(item => item.type === 'course').map(item => item.id);
  const sampleCertificate = await loadSampleCertificate(courseIds).catch(error => {
    console.warn('[landing] certificate design unavailable:', error?.message);
    return null;
  });
  const navBooks = storeBooks.map(b => ({ id: b.id, slug: b.slug, title: b.title, coverImage: b.coverImage }));

  return (
    <LandingPageClient
      initialSiteConfig={data.config}
      initialProgrammes={data.programmes}
      programmesError={data.programmesError}
      sampleCertificate={sampleCertificate}
      navBooks={navBooks}
      navEvents={navEvents}
      isPreview={'_preview' in params}
    />
  );
}
