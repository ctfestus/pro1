/**
 * The look of the public course, learning path, virtual experience and certification pages. Plain CSS under one
 * `dp-` prefix, because the layout moves between grid rows at two widths and the theme is a set of
 * variables: `.dp` holds the light values, `.dp.dp-dark` the dark ones. `--site` is the Site
 * Settings primary colour, which the light header sits on.
 */
const LIGHT = `--page:#FFFFFF;--card:#FFFFFF;--ink:#101828;--body:#344054;--muted:#475467;--line:#E6EAEF;--tint:#EAF3FF;--disc:#FFFFFF;--chip:#F1F3F5;--num:#EEF1F5;--dash:#B4BDC9;--hero:var(--site);--heroline:rgba(255,255,255,0.22);--sub:rgba(255,255,255,0.88);--shadow:0 0 0 1px rgba(16,24,40,0.05),0 2px 4px rgba(16,24,40,0.03),0 16px 36px -10px rgba(16,24,40,0.13);--ok:#15803D;--swoosh:#00B95C;--gold:#9A6B12;--goldtile:#FBE9B7;--goldsoft:#FFF8E6;--bar:0 -6px 24px rgba(16,24,40,0.12)`;
const DARK = `--page:#17181E;--card:#1E1F26;--ink:#F3F5F8;--body:#C9D1DB;--muted:#A8B5C2;--line:rgba(255,255,255,0.09);--tint:rgba(62,147,255,0.13);--disc:#1E1F26;--chip:#2A2B34;--num:#2A2B34;--dash:#4C5462;--hero:#1A6CD4;--heroline:rgba(255,255,255,0.28);--sub:#FFFFFF;--shadow:0 0 0 1px rgba(255,255,255,0.07),0 20px 40px -16px rgba(0,0,0,0.5);--ok:#4ADE80;--swoosh:#3E93FF;--gold:#E6C268;--goldtile:rgba(230,194,104,0.16);--goldsoft:rgba(230,194,104,0.08);--bar:0 -1px 0 rgba(255,255,255,0.09)`;

/** The dark footer and header surfaces, for the site chrome around the page. */
export const DARK_PAGE = '#17181E';
export const DARK_CARD = '#1E1F26';
export const DARK_FOOTER = '#05192D';

const CSS = `
.dp{${LIGHT};color:var(--ink);font-size:16px;line-height:24px}
.dp.dp-dark{${DARK}}
.dp a{color:inherit;text-decoration:none}
.dp ul,.dp ol{list-style:none;margin:0;padding:0}
.dp .rich-preview ul,.dp .rich-content ul{list-style:disc;padding-left:22px}
.dp .rich-preview ol,.dp .rich-content ol{list-style:decimal;padding-left:22px}
.dp .dp-hero .rich-preview a{color:#FFFFFF;font-weight:700}
.dp-grid{display:grid;grid-template-columns:minmax(24px,1fr) minmax(0,668px) 56px minmax(0,420px) minmax(24px,1fr);background:var(--page)}
.dp-ground{grid-column:1 / -1;grid-row:1;background:var(--hero)}
.dp-hero{grid-column:2;grid-row:1;padding:48px 0 56px;color:#FFFFFF;min-width:0}
.dp-hero h1{margin:18px 0 0;font-size:clamp(32px,4.2vw,46px);line-height:1.12;letter-spacing:-0.035em;font-weight:700;overflow-wrap:anywhere}
.dp-lead{margin:16px 0 0;font-size:18px;line-height:28px;color:var(--sub);max-width:58ch;text-wrap:pretty;overflow-wrap:anywhere}
.dp-crumb{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font-size:15px;line-height:22px;font-weight:500}
.dp-facts{border-top:1px solid var(--heroline);display:flex;flex-wrap:wrap;gap:12px 24px}
.dp .dp-facts{margin:24px 0 0;padding:20px 0 0}
.dp-fact{display:inline-flex;align-items:center;gap:8px;font-size:15px;line-height:22px;font-weight:500}
.dp-pathlink{display:inline-block;padding:7px 0}
.dp-pathlink svg{display:inline-block;vertical-align:-3px;transition:transform .2s}
.dp-pathlink:hover svg{transform:translateX(4px)}
.dp-side{grid-column:4;grid-row:1 / 3;padding:48px 0 56px;position:relative}
.dp-stick{position:sticky;top:88px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden}
.dp-cover{position:relative}
.dp-cover>img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block}
.dp-nocover{aspect-ratio:16/9;display:grid;place-items:center;background:var(--tint)}
.dp-ribbon{padding:4px 14px;font-size:13px;line-height:20px;font-weight:700;background:#F5D77A;color:#3D2E00}
.dp-cover .dp-ribbon{position:absolute;left:0;top:14px;z-index:3;pointer-events:none}
.dp-cover:has(iframe) .dp-ribbon{display:none}
.dp-offer{padding:22px 24px 14px;display:flex;flex-direction:column;gap:16px}
.dp-offer p{margin:0}
.dp-cta{display:flex;align-items:center;justify-content:center;border:0;cursor:pointer;font:inherit;font-weight:700;min-height:50px;width:100%;padding:0 20px;border-radius:8px;background:#3E93FF;transition:background-color .2s,transform .15s;white-space:nowrap}
.dp .dp-cta{color:#FFFFFF}
.dp-cta:hover{background:#2B82F0}
.dp-cta:active{transform:scale(.98)}
.dp-cta:disabled,.dp-second:disabled{opacity:.55;cursor:not-allowed;transform:none}
.dp-second{display:flex;align-items:center;justify-content:center;gap:8px;border:0;cursor:pointer;font:inherit;font-size:15px;font-weight:700;min-height:46px;width:100%;border-radius:8px;background:var(--chip);color:var(--ink)}
.dp-ticks{display:grid;gap:8px}
.dp-ticks li{display:flex;align-items:center;gap:10px;font-size:15px;line-height:22px}
.dp-share{border-top:1px solid var(--line);padding-top:8px;display:flex;align-items:center;justify-content:space-between}
.dp-ico{border:0;cursor:pointer;width:44px;height:44px;border-radius:8px;display:grid;place-items:center;background:transparent;color:var(--ink);transition:background-color .2s}
.dp-ico:hover{background:var(--chip)}
.dp-main{grid-column:2;grid-row:2;min-width:0;padding-bottom:72px}
.dp-tabs{position:sticky;top:64px;z-index:5;margin:16px -24px 0;padding:0 24px;background-color:var(--page);background-image:linear-gradient(var(--line),var(--line));background-size:calc(100% - 48px) 1px;background-position:center bottom;background-repeat:no-repeat;display:flex;gap:28px;overflow-x:auto;scrollbar-width:none}
.dp-tabs::-webkit-scrollbar{display:none}
.dp-tabs a{min-height:52px;display:inline-flex;align-items:center;white-space:nowrap;box-sizing:border-box;border-bottom:3px solid transparent;padding-top:3px;font-weight:500;color:var(--muted)}
.dp-tabs a[aria-current]{border-color:#3E93FF;font-weight:700;color:var(--ink)}
.dp-sec{padding-top:56px;scroll-margin-top:80px}
.dp-tabs + .dp-sec{padding-top:40px;scroll-margin-top:96px}
.dp h2{margin:0;font-size:28px;line-height:34px;letter-spacing:-0.02em;font-weight:700}
.dp h3{margin:0;font-weight:700}
.dp-text{margin:12px 0 0;font-size:17px;line-height:27px;color:var(--body);max-width:64ch;text-wrap:pretty}
.dp-text p:empty,.dp-text p:has(>br:only-child){display:none}
.dp-text p + p,.dp-lead p + p{margin-top:12px}
.dp .dp-outs{margin-top:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.dp-outs li{display:flex;flex-direction:column;gap:14px;align-items:flex-start;padding:20px;background:var(--tint);border-radius:12px;font-size:16px;line-height:24px;text-wrap:pretty}
.dp-disc{width:44px;height:44px;border-radius:8px;background:var(--disc);display:grid;place-items:center;flex:none}
.dp-meta{margin-top:20px;display:flex;flex-wrap:wrap;align-items:center;gap:16px 32px}
.dp-meta>div{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.dp-meta b{font-size:15px;margin-right:4px}
.dp-tool{display:inline-flex;align-items:center;gap:8px;font-size:15px;font-weight:500;margin-right:8px}
.dp-tool img{width:24px;height:24px;object-fit:contain}
.dp-tag{font-size:13px;line-height:24px;padding:0 9px;border-radius:6px;background:var(--chip);color:var(--body);font-weight:500}
.dp-headrow{display:flex;align-items:center;justify-content:space-between;gap:16px}
.dp-all{border:0;background:none;cursor:pointer;font:inherit;font-weight:700;color:var(--ink);min-height:44px;padding:0;white-space:nowrap}
.dp-outline{margin-top:16px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden}
.dp-outline>div + div{border-top:1px solid var(--line)}
.dp-group{border:0;cursor:pointer;width:100%;box-sizing:border-box;font:inherit;text-align:left;background:none;color:var(--ink);min-height:68px;padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:16px;font-size:17px;line-height:24px;font-weight:700}
.dp-group:hover{background:var(--tint)}
.dp-group svg{flex:none;transition:transform .25s ease}
.dp-group[aria-expanded="true"] svg{transform:rotate(180deg)}
.dp-groupnote{margin:0;padding:0 24px 16px;color:var(--muted);max-width:60ch;text-wrap:pretty;box-sizing:content-box}
.dp .dp-lessons{padding:4px 24px 20px}
.dp .dp-lessons.dp-plain{padding-top:22px}
.dp-lessons{animation:dp-open .25s ease}
.dp-lessons li{display:flex;gap:14px;align-items:stretch;color:var(--body)}
.dp-lessons li>span:last-child{padding:2px 0 16px;min-width:0;overflow-wrap:anywhere}
.dp-lrail{display:flex;flex-direction:column;align-items:center}
.dp-lrail i{flex:1;min-height:8px;margin:4px 0;border-left:2px dashed var(--dash)}
.dp-lnum{width:28px;height:28px;border-radius:50%;background:var(--num);display:grid;place-items:center;font-size:13px;font-weight:700;flex:none}
.dp-person{margin-top:24px;display:flex;gap:20px 24px;align-items:center}
.dp-photo{width:120px;height:120px;border-radius:12px;object-fit:cover;display:grid;place-items:center;flex:none;background:var(--tint);font-size:32px;font-weight:700}
.dp-person h3,.dp-mgr h3{font-size:20px;line-height:26px}
.dp-mgr{margin-top:24px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;padding:24px;display:grid;grid-template-columns:120px minmax(0,1fr);gap:20px 24px;align-items:center}
.dp-bio{grid-column:1 / -1}
.dp .dp-skills{margin-top:24px;display:flex;flex-wrap:wrap;gap:10px}
.dp-skills li{padding:8px 14px;border-radius:6px;background:var(--tint);font-weight:500}
.dp .dp-who{margin-top:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 24px}
.dp-who li{display:flex;align-items:center;gap:12px}
.dp-who svg{flex:none}
.dp .dp-steps{margin-top:24px}
.dp-step{display:flex;gap:18px}
.dp-rail{display:flex;flex-direction:column;align-items:center;flex:none;width:36px}
.dp-num{width:36px;height:36px;border-radius:50%;background:var(--num);display:grid;place-items:center;font-size:15px;font-weight:700;flex:none;margin-top:14px}
.dp-rail i{flex:1;margin:8px 0 -6px;border-left:2px dashed var(--dash)}
.dp-stepcard{flex:1;min-width:0;margin-bottom:16px;box-sizing:border-box;display:grid;grid-template-columns:176px minmax(0,1fr);gap:20px;align-items:center;padding:12px 20px 12px 12px;background:var(--card);box-shadow:var(--shadow);border-radius:12px}
a.dp-stepcard{transition:transform .25s}
a.dp-stepcard:hover{transform:translateY(-4px)}
.dp-stepcard>img,.dp-medal{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px;display:grid;place-items:center}
.dp-medal{background:var(--tint)}
.dp-steptitle{display:block;font-size:18px;line-height:25px;font-weight:700;text-wrap:balance}
.dp-two{margin-top:6px;font-size:15px;line-height:23px;color:var(--muted);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dp-stepmeta{margin-top:8px;display:flex;flex-direction:column;gap:10px}
.dp-stepmeta .dp-tag{font-size:12px;line-height:22px;padding:0 8px;white-space:nowrap}
.dp-finish{background:var(--goldsoft);box-shadow:none;margin-bottom:0}
.dp-finish .dp-medal{background:var(--goldtile);color:var(--gold)}
.dp-choice{border:0;cursor:pointer;font:inherit;font-size:15px;font-weight:700;min-height:44px;padding:0 16px;border-radius:8px;background:var(--chip);color:var(--ink)}
.dp .dp-choice[aria-selected="true"]{background:#3E93FF;color:#FFFFFF}
.dp-more{background:var(--page);border-top:1px solid var(--line)}
.dp-wrap{max-width:1192px;margin:0 auto;padding:0 24px;box-sizing:border-box}
.dp-bottombar{position:fixed;left:0;right:0;bottom:0;z-index:40;background:var(--card);box-shadow:var(--bar)}
.dp-bottombar .dp-wrap{padding-top:10px;padding-bottom:10px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.dp-bottombar .dp-cta{width:auto;padding:0 28px;flex:none}
@keyframes dp-open{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@media (max-width:1191px){.dp-grid{grid-template-columns:24px minmax(0,1fr) 40px 348px 24px}}
@media (max-width:899px){
.dp-grid{grid-template-columns:20px minmax(0,1fr) 20px}
.dp-hero{padding:28px 0 88px}
.dp-side{grid-column:2;grid-row:2;padding:0;margin-top:-56px}
.dp-stick{position:static}
.dp-main{grid-row:3}
.dp-wrap{padding:0 20px}
.dp .dp-outs,.dp .dp-who{grid-template-columns:minmax(0,1fr)}
.dp-tabs{margin:16px -20px 0;padding:0 20px;background-size:calc(100% - 40px) 1px}
.dp-group{padding:12px 18px}
.dp-groupnote{padding:0 18px 16px}
.dp .dp-lessons{padding:4px 18px 18px}
.dp-photo{width:96px;height:96px}
.dp-step{gap:12px}
.dp-rail,.dp-num{width:30px}
.dp-num{height:30px}
.dp-stepcard{grid-template-columns:88px minmax(0,1fr);gap:14px;padding:12px}
.dp-stepcard>img,.dp-medal{aspect-ratio:1}
.dp-stepcard .dp-two,.dp-stepmeta{display:none}
.dp-finish .dp-two{display:block}
.dp-mgr{grid-template-columns:96px minmax(0,1fr);gap:16px;padding:20px}
}
.dp button:focus-visible,.dp a:focus-visible{outline:3px solid #8FC0FF;outline-offset:2px}
.dp-tabs a:focus-visible,.dp-group:focus-visible{outline-offset:-3px}
@media (prefers-reduced-motion:no-preference){html:has(.dp-grid){scroll-behavior:smooth}}
@media (prefers-reduced-motion:reduce){.dp *{animation:none !important;transition:none !important}a.dp-stepcard:hover{transform:none}}
[data-theme="dark"] .dp-skel{${DARK}}`;

export function DetailStyles() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}
