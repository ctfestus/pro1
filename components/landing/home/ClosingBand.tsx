import { ArrowRight } from '@phosphor-icons/react';
import type { SiteConfig } from '@/lib/site-templates';
import { SiteLink } from '@/components/landing/home/shared';

/** The page's last word, set under Closing call to action in Site settings. */
export function ClosingBand({ config, cta, font }: { config: SiteConfig; cta: { text: string; url: string }; font?: string }) {
  const { ctaHeading, ctaHeadingAccent, ctaSubtext, ctaImage } = config;
  return (
    <section id="section-closing" className="hp-w hp-s">
      <div className="hp-end overflow-hidden rounded-xl" style={{ background: '#F5D77A', color: '#101828', ...(ctaImage ? {} : { gridTemplateColumns: 'minmax(0, 1fr)' }) }}>
        <div className="self-center" style={{ padding: 'clamp(32px, 6vw, 72px) clamp(24px, 5vw, 64px)' }}>
          <h2 style={{ fontFamily: font }}>{[ctaHeading, ctaHeadingAccent].filter(Boolean).join(' ')}</h2>
          {ctaSubtext && <p style={{ marginTop: 14, fontSize: 18, lineHeight: '28px', color: '#3D2E00', maxWidth: 440 }}>{ctaSubtext}</p>}
          <p className="mt-7">
            <SiteLink url={cta.url} className="hp-btn" style={{ background: '#101828', color: '#FFFFFF' }}>
              {cta.text}<ArrowRight size={18} weight="bold" aria-hidden="true" />
            </SiteLink>
          </p>
        </div>
        {ctaImage && <img src={ctaImage} alt="" loading="lazy" className="block w-full justify-self-center px-6 pt-6" style={{ maxWidth: 440, boxSizing: 'border-box' }} />}
      </div>
    </section>
  );
}
