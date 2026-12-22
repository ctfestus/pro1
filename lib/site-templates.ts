/**
 * The public landing page's settings: what Site settings edits and what the landing, pricing,
 * store, events and legal pages read.
 *
 * There is one template, Modern. The saved row still carries a template id, so ids from retired
 * templates resolve to it, and keys they saved are simply ignored.
 *
 * Defaults are what a tenant sees before editing anything, so they must stay neutral: no tenant
 * name, region, headcount, rating or free-tier promise a given tenant may not offer.
 */

export type SiteConfig = {
  // Colours
  primaryColor:    string;
  accentColor:     string;
  // Typography
  headingFont:     string;
  bodyFont:        string;
  // Headline: the page's H1 for screen readers, the browser title and the link preview image.
  heroTitle:       string;
  heroTitleAccent: string;
  // Picture beside the pricing page's closing message, set under Pricing page in Site settings
  heroImageUrl:    string;
  // Hero at the top of the page ('1' = shown). It takes the place of the ad banner cards: the two
  // never show together. Off unless chosen, so a site that already runs banners keeps them.
  showHero:           string;
  heroHeading:        string;
  heroSubtitle:       string;
  heroCtaText:        string; heroCtaUrl:  string;
  heroCta2Text:       string; heroCta2Url: string;
  heroBgColor:        string;
  heroPicture:        string;
  heroPictureLabel:   string;
  heroPictureLabel2:  string;
  // Career cards. A card without an image shows a drawn cover; skills are separated by commas.
  hideCareers: string; careersHeading: string; careersSubtitle: string;
  career1Title: string; career1Description: string; career1Skills: string; career1CtaText: string; career1CtaUrl: string; career1Image: string;
  career2Title: string; career2Description: string; career2Skills: string; career2CtaText: string; career2CtaUrl: string; career2Image: string;
  career3Title: string; career3Description: string; career3Skills: string; career3CtaText: string; career3CtaUrl: string; career3Image: string;
  hideCareer1: string; hideCareer2: string; hideCareer3: string;
  // Closing call to action ('1' = hidden)
  ctaHeading:       string;
  ctaHeadingAccent: string;
  ctaSubtext:       string;
  ctaButton:        string;
  ctaImage:         string;
  hideCta:          string;
  // Footer
  footerTagline:      string;
  footerLinksHeading: string;
  footerLink1Label: string; footerLink1Url: string;
  footerLink2Label: string; footerLink2Url: string;
  footerLink3Label: string; footerLink3Url: string;
  footerLink4Label: string; footerLink4Url: string;
  // Ad banner cards at the top of the page
  ad1Label: string; ad1Title: string; ad1Description: string; ad1CtaText: string; ad1CtaUrl: string; ad1BgColor: string; ad1BgImage: string;
  ad2Label: string; ad2Title: string; ad2Description: string; ad2CtaText: string; ad2CtaUrl: string; ad2BgColor: string; ad2BgImage: string;
  ad3Label: string; ad3Title: string; ad3Description: string; ad3CtaText: string; ad3CtaUrl: string; ad3BgColor: string; ad3BgImage: string;
  hideAdBanner: string;
  // Mid-page ad banner cards (under the learning paths)
  midAd1Label: string; midAd1Title: string; midAd1Description: string; midAd1CtaText: string; midAd1CtaUrl: string; midAd1BgColor: string; midAd1BgImage: string;
  midAd2Label: string; midAd2Title: string; midAd2Description: string; midAd2CtaText: string; midAd2CtaUrl: string; midAd2BgColor: string; midAd2BgImage: string;
  hideMidAdBanner: string;
  // Ad card image layout ('' = full-cover background, 'side' = image beside bg colour: right on desktop, bottom on mobile)
  ad1ImageLayout: string; ad2ImageLayout: string; ad3ImageLayout: string;
  midAd1ImageLayout: string; midAd2ImageLayout: string;
  // Per-card visibility ('1' = hidden). Hiding keeps the card's content so it can come back as it was.
  hideAd1: string; hideAd2: string; hideAd3: string;
  hideMidAd1: string; hideMidAd2: string;
  // Top ad banner in full width ('1' = one offer at a time, edge to edge)
  adBannerFullWidth: string;
  // Dark mode ('1' = dark, '' = light)
  siteDarkMode: string;
};

export const SITE_DEFAULTS: SiteConfig = {
  primaryColor: '#0056D2',
  accentColor:  '#FF9933',
  headingFont:  'Inter',
  bodyFont:     'Inter',
  // Empty means the platform name stands in.
  heroTitle:       '',
  heroTitleAccent: '',
  heroImageUrl:    '',
  showHero:          '',
  heroHeading:       'Learn data and AI skills by doing the work',
  heroSubtitle:      'Courses, guided projects and virtual work experience that prepare you for a data role, at your own pace.',
  heroCtaText:       'Start free',   heroCtaUrl:  '/auth?mode=signup',
  heroCta2Text:      'View courses', heroCta2Url: '/courses',
  heroBgColor:       '#1B14DF',
  heroPicture:       '',
  heroPictureLabel:  'Certificate earned',
  heroPictureLabel2: 'Learning path completed',
  hideCareers: '', careersHeading: 'What do you want to become?', careersSubtitle: 'Choose a career to see what the role involves, the skills it needs and where to start.',
  career1Title: 'Data analyst', career1Description: 'Find out what happened and why, then explain it with reports and dashboards.', career1Skills: 'Excel, SQL, Power BI', career1CtaText: 'Explore this career', career1CtaUrl: '/learning-paths', career1Image: '',
  career2Title: 'Data scientist', career2Description: 'Use statistics and machine learning to predict what is likely to happen next.', career2Skills: 'Python, Statistics, Machine learning', career2CtaText: 'Explore this career', career2CtaUrl: '/courses', career2Image: '',
  career3Title: 'Data engineer', career3Description: 'Build the pipelines and databases that give everyone reliable data to work with.', career3Skills: 'SQL, Python, Data pipelines', career3CtaText: 'Explore this career', career3CtaUrl: '/courses', career3Image: '',
  hideCareer1: '', hideCareer2: '', hideCareer3: '',
  ctaHeading:       'Start with one course.',
  ctaHeadingAccent: 'Build from there.',
  ctaSubtext:       'Create an account to save your progress, earn certificates and continue where you left off.',
  ctaButton:        'Create free account',
  ctaImage:         '',
  hideCta:          '',
  footerTagline:      '',
  footerLinksHeading: 'Learn',
  // Section anchors on the home page, so they also work from the pricing, store and legal pages.
  footerLink1Label: 'Courses',             footerLink1Url: '/courses',
  footerLink2Label: 'Learning paths',      footerLink2Url: '/learning-paths',
  footerLink3Label: 'Virtual experiences', footerLink3Url: '/virtual-experiences',
  footerLink4Label: 'Certifications',      footerLink4Url: '/certifications',
  ad1Label: 'New', ad1Title: 'Start your learning journey', ad1Description: 'Courses, learning paths and virtual experiences in one place.', ad1CtaText: 'Browse courses', ad1CtaUrl: '/#section-courses', ad1BgColor: '#0056D2', ad1BgImage: '',
  ad2Label: 'Featured', ad2Title: 'Build job-ready skills with virtual experiences', ad2Description: 'Work through real business scenarios and add the results to your portfolio.', ad2CtaText: 'Explore experiences', ad2CtaUrl: '/#section-ves', ad2BgColor: '#003262', ad2BgImage: '',
  ad3Label: 'Popular', ad3Title: 'Guided learning paths for your career goals', ad3Description: 'Curated courses and projects that take you from beginner to job-ready.', ad3CtaText: 'View learning paths', ad3CtaUrl: '/#section-paths', ad3BgColor: '#064E3B', ad3BgImage: '',
  hideAdBanner: '',
  midAd1Label: 'Trending', midAd1Title: 'Enrol in a guided learning path', midAd1Description: 'Follow a curated sequence of courses and projects designed to take you from beginner to job-ready.', midAd1CtaText: 'Browse paths', midAd1CtaUrl: '/#section-paths', midAd1BgColor: '#0056D2', midAd1BgImage: '',
  midAd2Label: 'New', midAd2Title: 'Start your first course today', midAd2Description: 'Pick a course, learn at your own pace and pick up where you left off.', midAd2CtaText: 'Browse courses', midAd2CtaUrl: '/#section-courses', midAd2BgColor: '#064E3B', midAd2BgImage: '',
  hideMidAdBanner: '',
  ad1ImageLayout: '', ad2ImageLayout: '', ad3ImageLayout: '', midAd1ImageLayout: '', midAd2ImageLayout: '',
  hideAd1: '', hideAd2: '', hideAd3: '', hideMidAd1: '', hideMidAd2: '',
  adBannerFullWidth: '',
  siteDarkMode: '',
};

/** Merge saved config over the defaults so missing keys always have a value. */
export function resolveConfig(saved: Partial<SiteConfig>): SiteConfig {
  return { ...SITE_DEFAULTS, ...saved };
}
