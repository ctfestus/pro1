/** What a certification's page adds to the shared public page styles (components/public-page/style). */
const CSS = `
.dp{--link:#1D6FD8;--warnbg:#FFF4DF;--warnink:#8A4B08;--credbg:#DCEBFF;--track:#E3E8EF;--faintbar:#C9D3E0;--bad:#C81E3A}
.dp.dp-dark{--link:#7DB6FF;--warnbg:rgba(245,158,11,0.14);--warnink:#F7C873;--credbg:#22324D;--track:#33353F;--faintbar:#4C5462;--bad:#FF8A9B}
.cl-start{font-size:20px;line-height:27px;letter-spacing:-0.01em;font-weight:700}
.dp .dp-offer .cl-second{margin-top:-6px}
.cl-list{display:grid;gap:10px}
.cl-pass{border-top:1px solid var(--line);padding-top:16px}
.dp .dp-outs.cl-skills li{flex-direction:row;align-items:center;padding:18px;font-weight:700;line-height:23px}
.dp .cl-facts{margin-top:24px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px}
.cl-facts li{padding:20px 18px;background:var(--tint);border-radius:12px}
.cl-facts li>span:first-child{width:40px;height:40px;border-radius:8px;background:var(--disc);display:grid;place-items:center}
.cl-facts strong{display:block;margin-top:14px;font-size:19px;line-height:24px;letter-spacing:-0.01em}
.cl-facts small{display:block;margin-top:2px;font-size:14px;line-height:20px;color:var(--body)}
.cl-warn{margin-top:16px;display:flex;gap:14px;padding:18px 20px;border-radius:12px;background:var(--warnbg);font-size:15px;line-height:23px}
.cl-warn svg{flex:none;color:var(--warnink)}
.dp .cl-steps{margin-top:24px}
.cl-step{display:grid;grid-template-columns:44px minmax(0,1fr);gap:20px}
.cl-rail{display:flex;flex-direction:column;align-items:center}
.cl-rail span{width:100%;aspect-ratio:1;border-radius:10px;background:var(--tint);color:var(--link);display:grid;place-items:center}
.cl-rail i{flex:1;margin:8px 0;border-left:2px dashed var(--dash)}
.cl-step>div:last-child{min-width:0;padding-bottom:36px}
.cl-step:last-child>div:last-child{padding-bottom:0}
.cl-step h3{font-size:19px;line-height:26px}
.cl-step h3+p{margin:4px 0 0;font-size:16px;line-height:25px;color:var(--body);text-wrap:pretty}
.cl-step .cl-sample{margin-top:18px}
.dp a.cl-link{display:inline-flex;align-items:center;gap:8px;min-height:44px;margin-top:4px;font-weight:700;color:var(--link)}
.cl-sample{border-radius:12px;background:var(--tint);padding:20px;box-sizing:border-box}
.cl-paper{background:var(--card);border-radius:8px;padding:18px;box-shadow:0 0 0 1px var(--line)}
.cl-fix{display:grid;grid-template-columns:minmax(0,1fr) 190px;gap:20px;align-items:center}
.cl-res{display:grid;grid-template-columns:200px minmax(0,1fr);gap:32px;align-items:center}
.cl-sw{width:100%;border:0;background:none;cursor:pointer;font:inherit;color:var(--ink);text-align:left;padding:10px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:14px;line-height:19px}
.cl-sw + .cl-sw{border-top:1px solid var(--line)}
.cl-sw strong,.cl-sw small{display:block}
.cl-sw small{font-size:13px;color:var(--muted)}
.cl-sw i{width:40px;height:22px;border-radius:11px;background:var(--dash);position:relative;flex:none;transition:background-color .2s}
.cl-sw i::after{content:'';position:absolute;left:3px;top:3px;width:16px;height:16px;border-radius:50%;background:#FFFFFF;transition:transform .2s}
.cl-sw[aria-checked="true"] i{background:#3E93FF}
.cl-sw[aria-checked="true"] i::after{transform:translateX(18px)}
.cl-dot{position:absolute;border-radius:50%;box-sizing:border-box}
.cl-add{position:absolute;right:20px;bottom:30px;display:inline-flex;align-items:center;gap:10px;height:56px;padding:0 22px;box-sizing:border-box;border:3px solid #13203A;border-radius:12px;background:#0A66C2;color:#FFFFFF;font-size:19px;font-weight:700;white-space:nowrap;box-shadow:0 6px 0 #13203A;animation:cl-press 4.5s ease infinite}
.cl-pointer{position:absolute;right:70px;bottom:14px;animation:cl-pointer 4.5s cubic-bezier(.4,0,.2,1) infinite}
@keyframes cl-press{0%,43%,56%,100%{transform:translateY(0);box-shadow:0 6px 0 #13203A}48%{transform:translateY(4px);box-shadow:0 2px 0 #13203A}}
@keyframes cl-pointer{0%{transform:translate(60px,40px);opacity:0}12%{opacity:1}38%,54%,82%{transform:none;opacity:1}46%{transform:scale(.84)}100%{transform:translate(60px,40px);opacity:0}}
.cl-prep{margin-top:24px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.cl-prep a{background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden;display:flex;flex-direction:column;transition:transform .25s}
.cl-prep a:hover{transform:translateY(-4px)}
.cl-prep img,.cl-prepicon{width:100%;aspect-ratio:16/9;object-fit:cover;display:grid;place-items:center;background:var(--tint)}
.cl-rows{margin-top:20px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden}
.cl-row{display:flex;flex-wrap:wrap;align-items:center;gap:14px 16px;padding:18px 20px}
.cl-row + .cl-row{border-top:1px solid var(--line)}
.cl-row>span:first-child{width:44px;height:44px;border-radius:8px;background:var(--tint);display:grid;place-items:center}
.cl-row>div{flex:1 1 200px;font-size:15px;line-height:22px;color:var(--muted)}
.cl-row strong{display:block;font-size:16px;line-height:23px;color:var(--ink)}
.cl-row .dp-second{width:auto;padding:0 18px}
@media (max-width:899px){
.dp .cl-facts{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.cl-step{grid-template-columns:36px minmax(0,1fr);gap:14px}
.cl-fix,.cl-res,.cl-prep{grid-template-columns:minmax(0,1fr);gap:20px}
.cl-sample{padding:14px}
.cl-dot,.cl-pointer{display:none}
.cl-add{position:static;display:flex;width:max-content;margin:18px auto 6px}
.cl-row>div{flex:1 1 180px}
}
@media (prefers-reduced-motion:reduce){.cl-prep a:hover{transform:none}}`;

export function LandingStyles() {
  return <style dangerouslySetInnerHTML={{ __html: CSS }} />;
}
