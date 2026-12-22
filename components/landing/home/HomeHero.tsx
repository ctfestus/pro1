import { ArrowRight, Certificate } from '@phosphor-icons/react';
import { hexOr, isDarkColor } from '@/lib/home-sections';
import { SITE_DEFAULTS, type SiteConfig } from '@/lib/site-templates';
import { SiteLink } from '@/components/landing/home/shared';

/** One message and one picture at the top of the page, set under Hero in Site settings. */
export function HomeHero({ config, title, cta, font }: {
  config: SiteConfig;
  /** The page's H1: the hero's headline, or the platform name when that is blank. */
  title: string;
  /** The main button, already worked out for the visitor (signed in, or signups closed). */
  cta: { text: string; url: string };
  font?: string;
}) {
  const bg = hexOr(config.heroBgColor, SITE_DEFAULTS.heroBgColor);
  const dark = isDarkColor(bg);
  const { heroSubtitle, heroCta2Text, heroCta2Url, heroPicture, heroPictureLabel, heroPictureLabel2 } = config;
  return (
    <section style={{ background: bg, color: dark ? '#FFFFFF' : '#101828', overflow: 'hidden' }}>
      <div className="hp-w">
        <div className="hp-hero" style={heroPicture ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <div style={{ padding: heroPicture ? 'clamp(48px, 6vw, 84px) 0 clamp(16px, 6vw, 84px)' : 'clamp(48px, 6vw, 84px) 0' }}>
            <h1 style={{ fontFamily: font, maxWidth: 760 }}>{title}</h1>
            {heroSubtitle && <p style={{ marginTop: 22, fontSize: 19, lineHeight: '30px', opacity: 0.9, maxWidth: 500 }}>{heroSubtitle}</p>}
            <div className="mt-[34px] flex flex-wrap gap-3">
              {cta.text && (
                <SiteLink url={cta.url} className="hp-btn" style={{ background: dark ? '#FFFFFF' : '#101828', color: dark ? '#101828' : '#FFFFFF' }}>
                  {cta.text}<ArrowRight size={18} weight="bold" aria-hidden="true" />
                </SiteLink>
              )}
              {heroCta2Text && (
                <SiteLink url={heroCta2Url} className="hp-btn" style={{ background: dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.7)' }}>{heroCta2Text}</SiteLink>
              )}
            </div>
          </div>
          {heroPicture && (
            <div className="relative flex justify-center self-end">
              <img src={heroPicture} alt="" className="hp-r1 block w-full" style={{ maxWidth: 450 }} />
              {heroPictureLabel && (
                <div className="hp-r2 absolute flex items-center gap-3 bg-white"
                  style={{ right: 0, bottom: 28, color: '#101828', borderRadius: 10, padding: '14px 18px', boxShadow: '0 20px 40px -12px rgba(8,6,80,0.5)' }}>
                  <span className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full" style={{ background: '#F5D77A', color: '#3D2E00' }}>
                    <Certificate size={26} weight="duotone" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-bold" style={{ lineHeight: '22px' }}>{heroPictureLabel}</span>
                    {heroPictureLabel2 && <span className="block text-sm leading-5" style={{ color: '#475467' }}>{heroPictureLabel2}</span>}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
