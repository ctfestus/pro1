/**
 * The home page's look: a white page, soft layered shadows and small corners. Colours are variables,
 * so the dark page (Site settings) swaps them in one place. The wide layout starts at 900px.
 */
export const HOME_CSS = `
.hp{--ink:#101828;--text:#475467;--faint:#5F6B7A;--body:#344054;--card:#FFFFFF;--line:#E6EAEF;--edge:#D5DBE3;--chip:#F1F3F5;--chipt:#4b5160;--tint:#EAF3FF;--track:#CBD3DD;--dot:#CBD0D8;--sh:0 0 0 1px rgba(16,24,40,.05),0 2px 4px rgba(16,24,40,.03),0 16px 36px -10px rgba(16,24,40,.14);--shh:0 0 0 1px rgba(16,24,40,.05),0 28px 56px -14px rgba(16,24,40,.26);background:#FFFFFF;color:var(--ink);font-size:16px;line-height:24px}
.hp-dark{--ink:#FFFFFF;--text:rgba(255,255,255,.7);--faint:rgba(255,255,255,.62);--body:rgba(255,255,255,.8);--card:#1E1F26;--line:rgba(255,255,255,.1);--edge:rgba(255,255,255,.2);--chip:rgba(255,255,255,.08);--chipt:rgba(255,255,255,.76);--tint:rgba(62,147,255,.16);--track:rgba(255,255,255,.25);--dot:rgba(255,255,255,.28);--sh:0 0 0 1px rgba(255,255,255,.06),0 16px 36px -10px rgba(0,0,0,.5);--shh:0 0 0 1px rgba(255,255,255,.1),0 28px 56px -14px rgba(0,0,0,.7);background:#0d1117}
.hp-w{max-width:1168px;margin:0 auto;padding-left:24px;padding-right:24px;box-sizing:border-box}
.hp-s{padding-top:112px;scroll-margin-top:-24px}
.hp h2{font-size:40px;line-height:46px;letter-spacing:-.03em;font-weight:700}
.hp h3{text-wrap:wrap}
.hp-sub{margin-top:14px;font-size:18px;line-height:28px;color:var(--text);max-width:680px;text-wrap:pretty}
.hp-btn{display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:54px;padding:0 26px;border-radius:8px;font-size:17px;font-weight:700;white-space:nowrap;box-sizing:border-box;transition:transform .15s ease}.hp-btn:active{transform:scale(.97)}
.hp a>svg,.hp a .hp-mv>svg{transition:transform .2s ease}.hp a:hover>svg,.hp a:hover .hp-mv>svg{transform:translateX(4px)}
.hp-lift{background:var(--card);box-shadow:var(--sh);border-radius:12px;overflow:hidden;display:flex;flex-direction:column;transition:transform .3s ease,box-shadow .3s ease}.hp-lift:not(.still):hover{transform:translateY(-6px);box-shadow:var(--shh)}
.hp a:focus-visible,.hp button:focus-visible{outline:3px solid #8FC0FF;outline-offset:3px}
.hp-three{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px;margin-top:36px}
.hp-chip{display:inline-flex;align-items:center;background:var(--chip);color:var(--chipt);border-radius:6px;font-weight:500;white-space:nowrap}
@keyframes hp-up{from{opacity:.2;transform:translateY(14px)}}.hp-up{animation:hp-up .45s cubic-bezier(.2,.8,.2,1)}
@keyframes hp-rise{from{transform:translateY(26px)}}.hp-r1{animation:hp-rise .8s cubic-bezier(.2,.8,.2,1)}.hp-r2{animation:hp-rise 1.1s cubic-bezier(.2,.8,.2,1)}
.hp-hero{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:32px;align-items:center}
.hp-hero h1{font-size:clamp(40px,5vw,62px);line-height:1.06;letter-spacing:-.035em;font-weight:700}
.hp-end{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:24px;align-items:end}

.hp-go{margin-top:auto;display:flex;align-items:center;justify-content:space-between;min-height:48px;padding:0 18px;border-radius:8px;background:var(--tint);color:var(--ink);font-size:16px;font-weight:700;transition:background-color .2s ease,color .2s ease}
.hp-car:hover .hp-go{background:#3E93FF;color:#FFFFFF}.hp-cvp{transition:scale .35s ease}.hp-car:hover .hp-cvp{scale:1.04}
.hp-flow{animation:hp-flow 1.6s linear infinite}@keyframes hp-flow{to{stroke-dashoffset:-14}}

.hp-ad{position:relative;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);border-radius:12px;overflow:hidden;min-width:0}
.hp-adt{position:relative;z-index:1;padding:32px 20px 32px 32px;display:flex;flex-direction:column;align-items:flex-start}
.hp-adl{background:var(--lb);border-radius:6px;padding:3px 10px;font-size:14px;line-height:20px;font-weight:700;margin-bottom:16px}
.hp .hp-ad h3{font-size:29px;line-height:34px;letter-spacing:-.025em;font-weight:700;text-wrap:balance}.hp-ad p{margin:10px 0 24px;font-size:16px;line-height:24px}
.hp-adb{margin-top:auto;display:inline-flex;align-items:center;gap:8px;min-height:46px;padding:0 18px;border-radius:8px;background:var(--bb);color:var(--bc);font-size:16px;font-weight:700;white-space:nowrap}
.hp-adi{position:relative}.hp-adi img{position:absolute;right:0;bottom:0;width:100%;height:92%;object-fit:cover;object-position:center bottom;display:block}
.hp-ad.noimg{grid-template-columns:minmax(0,1fr)}
.hp-ad.fill .hp-adi{position:absolute;inset:0;height:auto;margin:0}.hp-ad.fill .hp-adi img{right:0;width:100%;height:100%;object-fit:cover;object-position:center}.hp-ad.fill .hp-adi::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(10,14,26,.8),rgba(10,14,26,.5) 55%,rgba(10,14,26,.1))}
.hp-trk{display:flex;gap:20px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.hp-trk::-webkit-scrollbar{display:none}.hp-trk>*{scroll-snap-align:start;flex:none}
.hp-cards .hp-ad{width:620px;min-height:320px}.hp-wide .hp-trk{gap:0}.hp-wide .hp-ad{width:100%;min-height:430px;border-radius:0;padding:0 max(84px,calc((100% - 1120px)/2))}
.hp-cards.one .hp-ad{width:100%}
.hp-wide .hp-adt{padding:56px 0}.hp .hp-wide .hp-ad h3{font-size:48px;line-height:52px}.hp-wide .hp-ad p{font-size:18px;line-height:28px;max-width:440px;margin:14px 0 28px}.hp-wide .hp-adb{margin-top:0;min-height:52px;padding:0 24px}.hp-wide .hp-adi img,.hp-mids .hp-adi img{height:100%;object-fit:contain;object-position:right bottom}
.hp-arw{position:absolute;top:50%;margin-top:-22px;z-index:3;width:44px;height:44px;border-radius:50%;background:#FFFFFF;color:#101828;display:grid;place-items:center;box-shadow:0 0 0 1px rgba(16,24,40,.06),0 8px 20px -6px rgba(16,24,40,.28);transition:transform .2s ease,box-shadow .2s ease,opacity .2s ease,visibility .2s}
.hp-arw:hover{transform:scale(1.08);box-shadow:0 0 0 1px rgba(16,24,40,.06),0 12px 26px -6px rgba(16,24,40,.36)}.hp-arw:active{transform:scale(.96)}.hp-arw:disabled{opacity:0;visibility:hidden}
.hp-arw.l{left:-22px}.hp-arw.r{right:-22px}.hp-wide .hp-arw.l{left:20px}.hp-wide .hp-arw.r{right:20px}
.hp-dts{display:flex;align-items:center;justify-content:center;gap:2px;margin-top:12px}.hp-dts button{height:32px;display:grid;place-items:center;min-width:20px}
.hp-dts .pz{width:32px;border-radius:50%;background:var(--chip);color:var(--ink);margin-right:8px}
.hp-dt{display:block;position:relative;width:8px;height:8px;border-radius:99px;background:var(--dot);overflow:hidden;transition:width .3s ease}.hp-dt.on{width:30px}.hp-dt.on::after{content:"";position:absolute;inset:0;border-radius:99px;background:var(--ink);transform-origin:left}.hp-dt.run::after{animation:hp-fill 6.5s linear}@keyframes hp-fill{from{transform:scaleX(0)}}
.hp-mids{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.hp-mids.one{grid-template-columns:minmax(0,1fr)}.hp-mids .hp-ad{min-height:300px}.hp .hp-mids .hp-ad h3{font-size:25px;line-height:31px}

.hp-steps{list-style:none;margin:56px 0 0;padding:0;display:grid;gap:88px}
.hp-step{display:grid;grid-template-columns:minmax(268px,1fr) minmax(0,700px);gap:56px;align-items:center}
.hp-an{animation-play-state:var(--ps,running) !important}.hp-scm{display:none}
@media(max-width:899px){.hp-s{padding-top:76px;scroll-margin-top:0}.hp h2{font-size:30px;line-height:36px}.hp-sub{font-size:17px;line-height:26px}.hp-hero,.hp-three,.hp-end,.hp-step{grid-template-columns:minmax(0,1fr)}.hp-three.tight{gap:12px}.hp-steps{gap:64px;margin-top:36px}.hp-step{gap:28px}.hp-scd{display:none}.hp-scm{display:block;max-width:460px}
.hp-arw{display:none}.hp-wide .hp-ad{padding:0}.hp-mids{grid-template-columns:minmax(0,1fr);gap:16px}.hp-ad,.hp-wide .hp-ad{grid-template-columns:minmax(0,1fr);grid-template-rows:1fr auto}.hp-cards .hp-ad{width:calc(100% - 28px)}.hp-trk{gap:12px}.hp-adt,.hp-wide .hp-adt{padding:24px 24px 0}.hp-ad.noimg .hp-adt,.hp-ad.fill .hp-adt{padding-bottom:24px}.hp .hp-ad h3,.hp .hp-mids .hp-ad h3,.hp .hp-wide .hp-ad h3{font-size:25px;line-height:30px}.hp-adi{height:220px;margin-top:20px}.hp-adi img,.hp-wide .hp-adi img,.hp-mids .hp-adi img{height:100%;object-fit:contain;object-position:center bottom}}
@media(max-width:599px){.hp-btn{width:100%}}
@media(prefers-reduced-motion:reduce){.hp *,.hp *::after{animation:none !important;transition:none !important}.hp-ptr,.hp-motion{display:none !important}}
`;
