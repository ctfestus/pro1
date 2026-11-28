import type { Metadata } from 'next';
import { getLandingProgrammesOrEmpty, getLandingSiteSettingsOrDefault } from '@/lib/get-landing-page-data';
import { getTenantSettings } from '@/lib/get-tenant-settings';
import { resolveConfig } from '@/lib/site-templates';
import { listNavBooks } from '@/lib/books/store';
import { listNavEvents } from '@/lib/events/store';
import { StoreChrome } from '@/components/books/store/StoreChrome';
import { PlaygroundBrowse } from '@/components/data-playground/PlaygroundBrowse';

const LINE = 'Explore real-world datasets and sharpen your skills in data analysis, visualization, and storytelling. Each dataset comes with business questions designed to challenge how you think with data.';

export async function generateMetadata(): Promise<Metadata> {
  const tenant = await getTenantSettings();
  return { title: `Data Playground - ${tenant.appName}`, description: LINE };
}

/**
 * The public Data Playground: the same site nav and footer as Courses and the other catalogue
 * pages, a heading and one line, then the datasets.
 */
export default async function DataPlaygroundPage() {
  const [programmes, site, tenant, navBooks, navEvents] = await Promise.all([
    getLandingProgrammesOrEmpty(),
    getLandingSiteSettingsOrDefault(),
    getTenantSettings(),
    listNavBooks(),
    listNavEvents(),
  ]);
  const config = resolveConfig(site.config);
  return (
    <StoreChrome siteConfig={config} primaryColor={config.primaryColor || tenant.primaryColor}
      bodyFont={config.bodyFont} programmes={programmes} navBooks={navBooks} navEvents={navEvents}>
      <section className="mx-auto max-w-[1240px] px-4 pt-10 pb-16 sm:px-6 sm:pt-14 md:px-10">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl" style={{ color: '#0f172a' }}>Data Playground</h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed" style={{ color: '#475569' }}>{LINE}</p>
        <div className="mt-8">
          <PlaygroundBrowse />
        </div>
      </section>
    </StoreChrome>
  );
}
