import type { Metadata } from 'next';
import { getLandingProgrammesOrEmpty, getLandingSiteSettingsOrDefault } from '@/lib/get-landing-page-data';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { resolveConfig } from '@/lib/site-templates';
import { listStoreBooksOrEmpty } from '@/lib/books/store';
import { listNavEvents } from '@/lib/events/store';
import { LIGHT_C } from '@/lib/theme';
import { StoreChrome } from '@/components/books/store/StoreChrome';
import { OpportunitiesSection } from '@/components/student/opportunities';

const LINE = "Jobs, internships and other openings. Browse freely; sign in to apply on the employer's own site or by email.";

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenantSettings();
  return { title: `Job board - ${tenant.appName}`, description: LINE };
}

/**
 * The public Job board, so a shared link shows the jobs to anyone. The jobs load in the browser from
 * app/api/opportunities, which leaves out where to apply until the visitor signs in.
 */
export default async function JobBoardPage() {
  const [books, site, tenant, programmes, navEvents] = await Promise.all([
    listStoreBooksOrEmpty(),
    getLandingSiteSettingsOrDefault(),
    getTenantSettings(),
    getLandingProgrammesOrEmpty(),
    listNavEvents(),
  ]);
  const config = resolveConfig(site.config);
  const navBooks = books.map(b => ({ id: b.id, slug: b.slug, title: b.title, coverImage: b.coverImage }));

  return (
    <StoreChrome siteConfig={config} primaryColor={config.primaryColor || tenant.primaryColor}
      bodyFont={config.bodyFont} programmes={programmes} navBooks={navBooks} navEvents={navEvents}>
      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 md:px-10 pt-10 sm:pt-14 pb-16">
        {/* Colours written out, as on /products: lib/theme is client code, so its values are not
            available here, and without them the platform's dark theme turns this text near-white. */}
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight" style={{ color: '#0f172a' }}>Job board</h1>
        <p className="mt-3 mb-8 max-w-2xl text-base" style={{ color: '#475569' }}>{LINE}</p>
        <OpportunitiesSection C={LIGHT_C} />
      </section>
    </StoreChrome>
  );
}
