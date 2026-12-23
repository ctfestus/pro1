'use client';

/**
 * The frame of the digital product pages: the site's nav and footer around a white page (dark for a
 * learner who chose dark), in the styles of the course and path pages (components/public-page/style)
 * plus the few the store adds, under `st-`.
 */
import { useTheme } from '@/components/ThemeProvider';
import { StoreChrome, type StoreChromeProps } from '@/components/books/store/StoreChrome';
import { BAR_SLOT } from '@/components/books/store/BuyBar';
import { DARK_CARD, DARK_FOOTER, DARK_PAGE, DetailStyles } from '@/components/public-page/style';

const CSS = `
.st-cov{display:block;position:relative;height:84%;max-width:88%;text-align:left;border-radius:3px 7px 7px 3px;overflow:hidden;box-shadow:0 1px 2px rgba(16,24,40,.16),0 16px 28px -10px rgba(16,24,40,.38);transition:transform .35s}
.st-cov>img{width:100%;height:100%;object-fit:cover;display:block}
.st-cov::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(255,255,255,.28) 0,rgba(0,0,0,.22) 1.6%,rgba(255,255,255,.12) 3.4%,transparent 6%)}
.st-stage{position:relative;overflow:hidden;display:grid;place-items:center;background:var(--card)}
.st-stage .st-fill{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:transform .5s}
.st-stage>.dp-ribbon{position:absolute;left:0;top:16px;z-index:2}
.st-madebox{display:block;container-type:inline-size;width:100%;height:100%}
.st-made{display:flex;flex-direction:column;justify-content:space-between;gap:6cqw;width:100%;height:100%;padding:9cqw;box-sizing:border-box}
.st-made b{font-size:13.5cqw;line-height:1.05;letter-spacing:-.03em;font-weight:700;overflow-wrap:anywhere;flex:none;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.st-made svg{width:100%;height:auto;display:block;flex:none}
.st-price{font-weight:700;letter-spacing:-.02em}
.st-top{padding:44px 0 28px;display:flex;align-items:flex-end;justify-content:space-between;gap:24px 48px;flex-wrap:wrap}
.st-top h1{margin:0;font-size:clamp(34px,4vw,44px);line-height:1.1;letter-spacing:-.035em;font-weight:700}
.st-top p{margin:10px 0 0;font-size:17px;line-height:26px;color:var(--muted);max-width:52ch;text-wrap:pretty}
.st-search{display:flex;align-items:center;gap:12px;height:50px;width:360px;max-width:100%;padding:0 16px;box-sizing:border-box;border-radius:8px;background:var(--card);box-shadow:0 0 0 1px var(--line),0 6px 18px -8px rgba(16,24,40,.16)}
.st-search svg{flex:none}
.st-search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;font:inherit;color:var(--ink)}
.st-search input::placeholder{color:var(--muted)}
.st-search:focus-within{outline:3px solid #8FC0FF;outline-offset:2px}
.dp .st-search input:focus-visible{outline:none !important}
.st-filters{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}
.st-types{display:flex;gap:8px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:3px;margin:-3px}
.st-types::-webkit-scrollbar{display:none}
.st-types .dp-choice{flex:none}
.dp .dp-choice[aria-pressed="true"]{background:#3E93FF;color:#FFFFFF}
.st-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px 24px}
.st-card{display:flex;flex-direction:column;min-width:0;height:100%;background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden;transition:transform .3s}
.st-card:hover{transform:translateY(-4px)}
.st-card:hover .st-cov{transform:translateY(-4px) scale(1.02)}
.st-card:hover .st-fill{transform:scale(1.05)}
.st-card .st-stage{aspect-ratio:4/3}
.st-in{flex:1;display:flex;flex-direction:column;padding:18px 20px 20px}
.dp .st-in h3{font-size:18px;line-height:25px;letter-spacing:-.01em}
.st-in .dp-two{margin:6px 0 14px}
.st-foot{margin-top:auto;padding-top:16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.st-foot .st-price{font-size:19px}
.st-level{display:inline-flex;align-items:center;gap:7px;font-size:14px;line-height:20px;color:var(--muted)}
.st-solo{display:grid;grid-template-columns:minmax(0,44%) minmax(0,1fr);background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden}
.st-solo .st-stage{min-height:420px}
.st-solo .st-cov{height:360px}
.st-solotext{padding:40px 44px;display:flex;flex-direction:column;justify-content:center;gap:14px;min-width:0}
.dp .st-solotext h2{font-size:32px;line-height:38px;letter-spacing:-.03em}
.st-solotext p{margin:0;font-size:17px;line-height:27px;color:var(--body);text-wrap:pretty}
.st-solorow{margin-top:12px;display:flex;flex-wrap:wrap;align-items:center;gap:14px 22px}
.st-solorow .st-price{font-size:26px;line-height:34px}
.st-solorow .dp-cta{width:auto;gap:8px;padding:0 26px}
.st-empty{padding:64px 0;text-align:center;color:var(--muted)}
.st-tags{display:flex;flex-wrap:wrap;gap:6px}
.st-how{padding:80px 0 88px}
.dp .st-how ol{margin-top:28px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
.st-how li{position:relative}
.st-how li:not(:last-child)::after{content:"";position:absolute;left:68px;right:-12px;top:26px;border-top:2px dashed var(--dash)}
.st-howicon{width:54px;height:54px;border-radius:10px;background:var(--tint);display:grid;place-items:center}
.dp .st-how h3{margin-top:16px;font-size:18px;line-height:25px}
.st-how p{margin:4px 0 0;color:var(--muted);max-width:34ch;text-wrap:pretty}
.st-offer .st-stage{height:330px}
.st-offer .st-stage.st-wide{height:236px}
.st-offer .dp-ticks{border-top:1px solid var(--line);padding-top:16px}
.st-form{display:grid;gap:10px}
.st-form label{display:grid;gap:5px;font-size:14px;line-height:20px;font-weight:700}
.st-form input{height:48px;width:100%;box-sizing:border-box;padding:0 14px;border-radius:8px;border:1px solid #CBD3DD;background:#FFFFFF;color:var(--ink);font:inherit;font-weight:400}
.dp-dark .st-form input{border-color:var(--line);background:var(--chip)}
.dp .st-form input:focus-visible{outline:3px solid #8FC0FF !important;outline-offset:1px}
.st-note{font-size:15px;line-height:22px;color:var(--muted)}
.st-note a{font-weight:700;color:var(--ink)}
.st-error{font-size:14px;line-height:20px;color:#D93025}
.dp-dark .st-error{color:#FF8A80}
.st-box{padding:14px 16px;border-radius:8px;background:var(--tint);font-size:15px;line-height:22px;color:var(--body)}
.dp-cta:disabled,.dp-second:disabled{opacity:.6;cursor:default}
.dp-second{min-height:50px}
.dp .st-list{margin-top:24px}
.dp .st-list li{display:flex;gap:14px;padding:16px 22px;color:var(--body)}
.st-list li+li{border-top:1px solid var(--line)}
.st-list b,.st-list strong,.dp-outs strong{color:var(--ink);font-weight:700}
.dp .st-cards li{gap:0;font-size:15px;line-height:23px;color:var(--body)}
.st-cards .st-lead{margin:14px 0 4px;font-size:17px;line-height:24px;font-weight:700;color:var(--ink);text-wrap:balance}
.dp .product-richtext{margin-top:12px;color:var(--body);font-size:17px;line-height:27px;max-width:64ch;text-wrap:pretty}
.dp .product-richtext :is(h3,h4,b,strong,th){color:var(--ink)}
.dp .product-richtext a{color:var(--ink);font-weight:700}
.dp .product-richtext ul{list-style:disc;padding-left:1.4rem;margin:.5rem 0 1rem}
.dp .product-richtext ol{list-style:decimal;padding-left:1.4rem;margin:.5rem 0 1rem}
.dp .product-richtext :is(blockquote,code,pre){background:var(--chip);color:var(--body)}
.dp .product-richtext :is(th,td){border-color:var(--line)}
.dp .product-richtext hr{background:var(--line)}
@media (max-width:899px){
.st-top{padding:30px 0 22px}
.st-search{width:100%}
.st-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 16px}
.st-solo{grid-template-columns:minmax(0,1fr)}
.st-solo .st-stage{min-height:0;height:330px}
.st-solo .st-cov{height:284px}
.st-solotext{padding:24px 20px}
.dp .st-solotext h2{font-size:26px;line-height:32px}
.dp .st-how ol{grid-template-columns:minmax(0,1fr);gap:0}
.st-how li{padding:0 0 26px 74px;min-height:54px}
.st-howicon{position:absolute;left:0;top:0}
.dp .st-how h3{margin-top:0}
.st-how li:not(:last-child)::after{left:26px;right:auto;top:62px;bottom:8px;border-top:0;border-left:2px dashed var(--dash)}
}
@media (max-width:599px){
.st-grid{grid-template-columns:minmax(0,1fr)}
.st-filters{flex-wrap:wrap}
.st-types{width:100%}
}`;

export function StoreShell({ children, ...chrome }: Omit<StoreChromeProps, 'background' | 'dark' | 'column' | 'solidNav' | 'homeHref'>) {
  const dark = useTheme().theme === 'dark';
  return (
    <>
      <DetailStyles />
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <StoreChrome {...chrome} homeHref="/" solidNav column="max-w-[1192px]"
        background={dark ? DARK_PAGE : '#FFFFFF'} dark={dark ? { nav: DARK_CARD, footer: DARK_FOOTER } : undefined}>
        <div className={`dp${dark ? ' dp-dark' : ''}`} style={{ '--site': chrome.primaryColor } as React.CSSProperties}>{children}</div>
      </StoreChrome>
      {/* The product page's bottom bar is drawn here (BuyBar), outside its sticky card. */}
      <div id={BAR_SLOT} className={`dp${dark ? ' dp-dark' : ''}`} style={{ '--site': chrome.primaryColor, '--foot': dark ? DARK_FOOTER : chrome.primaryColor, fontFamily: chrome.bodyFont ? `'${chrome.bodyFont}', sans-serif` : undefined } as React.CSSProperties} />
    </>
  );
}
