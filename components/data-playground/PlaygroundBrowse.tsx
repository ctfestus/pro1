'use client';

import { useTenant } from '@/components/TenantProvider';
import { DataPlaygroundGrid, WhatsAppCommunityBanner } from '@/components/data-playground/lazy';
import { LIGHT_C } from '@/lib/theme';

/** The public Data Playground's datasets: the public pages are always light, like Courses. */
export function PlaygroundBrowse() {
  const { whatsappCommunityUrl } = useTenant();
  return (
    <>
      <WhatsAppCommunityBanner url={whatsappCommunityUrl} C={LIGHT_C} isDark={false} style={{ margin: '0 0 28px' }} />
      <DataPlaygroundGrid C={LIGHT_C} isDark={false} searchInputShadow showDetailCta />
    </>
  );
}
