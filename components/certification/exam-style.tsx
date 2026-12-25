/**
 * The look of a certification exam: the questions, the review and the result. Everything sits
 * under `.ex`, and the chart and compare questions the courses share are only restyled inside it.
 * `--site` is the Site Settings primary colour, which the passed result sits on. The certification's own
 * accent comes from accentRule; without it the exam is in the platform's blue.
 */
const LIGHT = '--page:#FFFFFF;--card:#FFFFFF;--ink:#101828;--body:#344054;--muted:#475467;--line:#E6EAEF;--edge:#D5DBE3;--tint:#EAF3FF;--pick:#EAF3FF;--chip:#F1F3F5;--num:#EEF1F5;--dash:#B4BDC9;--track:#E3E8EF;--hero:var(--site);--ok:#15803D;--link:#1D6FD8;--warnbg:#FFF4DF;--warnink:#8A4B08;--bad:#C81E3A;--code:#F6F8FA;--credbg:#DCEBFF;--scrim:rgba(16,24,40,.55);--shadow:0 0 0 1px rgba(16,24,40,.05),0 2px 4px rgba(16,24,40,.03),0 16px 36px -10px rgba(16,24,40,.13);--kw:#CF222E;--fn:#953800;--str:#0A3069;--lit:#0550AE;--note:#6E7781';
const DARK = '--page:#17181E;--card:#1E1F26;--ink:#F3F5F8;--body:#C9D1DB;--muted:#A8B5C2;--line:rgba(255,255,255,.10);--edge:rgba(255,255,255,.18);--tint:rgba(62,147,255,.13);--pick:rgba(62,147,255,.16);--chip:#2A2B34;--num:#2A2B34;--dash:#4C5462;--track:#33353F;--hero:#1A6CD4;--ok:#4ADE80;--link:#7DB6FF;--warnbg:rgba(245,158,11,.14);--warnink:#F7C873;--bad:#FF8A9B;--code:#111318;--credbg:#22324D;--scrim:rgba(0,0,0,.65);--shadow:0 0 0 1px rgba(255,255,255,.07),0 20px 40px -16px rgba(0,0,0,.5);--kw:#FF7B72;--fn:#FFA657;--str:#A5D6FF;--lit:#79C0FF;--note:#8B949E';

const CSS = `
.ex{${LIGHT};color:var(--ink);font-family:var(--platform-body-font,var(--font-sans)),system-ui,sans-serif;font-size:16px;line-height:24px;--cm-keyword-weight:700}
.ex.ex-dark{${DARK}}
.ex p,.ex h1,.ex h2{margin:0}
.ex h1,.ex h2{font-weight:700}
.ex-page{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;background:var(--page)}
.ex-lock{user-select:none;-webkit-user-select:none}
.ex-lock :is(input,textarea,[contenteditable],.cm-editor,.cm-content){user-select:text;-webkit-user-select:text}
.ex-in{width:100%;max-width:1168px;margin:0 auto;padding:0 24px;box-sizing:border-box}
.ex-btn{border:0;cursor:pointer;font:inherit;font-size:15px;font-weight:700;min-height:46px;padding:0 22px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap;box-sizing:border-box;text-decoration:none;transition:background-color .2s,transform .15s}
.ex-btn:active{transform:scale(.98)}
.ex-btn:disabled{opacity:.45;cursor:not-allowed}
.ex .ex-pri{background:var(--accent,#3E93FF);color:#FFFFFF}
.ex-pri:hover:not(:disabled){background:var(--accent-hover,#2B82F0)}
.ex .ex-sec{background:var(--chip);color:var(--ink)}
.ex .ex-end{background:color-mix(in srgb,var(--bad) 12%,transparent);color:var(--bad)}
.ex .ex-end:hover:not(:disabled){background:color-mix(in srgb,var(--bad) 20%,transparent)}
.ex .ex-two{flex-direction:column;gap:1px;min-height:62px;padding:8px 14px;line-height:21px}
.ex-two small{font-size:13px;line-height:18px;font-weight:400;white-space:normal}
.ex .ex-plain{background:none;color:var(--muted);padding:0 10px;font-size:14px}
.ex .ex-plain:hover{color:var(--ink);background:var(--chip)}
.ex-head{position:sticky;top:0;z-index:20;background:var(--page)}
.ex-head>div{height:72px;display:flex;align-items:center;gap:20px}
.ex-bar{flex:1;min-width:0;height:8px;border-radius:4px;background:var(--track);overflow:hidden}
.ex-bar>div{height:100%;border-radius:4px;background:var(--accent,#3E93FF);transition:width .3s}
.ex-time{display:inline-flex;align-items:center;gap:6px;height:36px;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--muted)}
.ex-time[data-low="true"]{color:var(--bad)}
.ex-toast{position:fixed;top:76px;left:0;right:0;z-index:30;display:flex;justify-content:center;pointer-events:none}
.ex-toast>span{display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:8px;background:linear-gradient(var(--warnbg),var(--warnbg)),var(--card);color:var(--warnink);font-size:14px;font-weight:700}
.ex-main{flex:1;padding-top:28px;padding-bottom:48px}
.ex-col{max-width:760px;margin:0 auto}
.ex-col[data-wide="true"]{max-width:1120px}
.ex-foot{position:sticky;bottom:0;z-index:15;background:var(--page)}
.ex-foot::before{content:'';position:absolute;left:0;right:0;bottom:100%;height:28px;pointer-events:none;background:linear-gradient(to top,var(--page),transparent)}
.ex-foot>div{min-height:76px;display:flex;align-items:center;justify-content:flex-end;gap:12px}
.ex-foot .ex-pri{min-width:150px}
/* Every question reads in one font, size and weight, whether it is plain text or a scenario. */
.ex h1.ex-q{font-family:inherit;font-size:16px;line-height:25px;font-weight:600;text-wrap:pretty !important;max-width:72ch;overflow-wrap:anywhere}
.ex .ex-hint{margin-top:8px;font-size:14px;line-height:21px;color:var(--muted)}
.ex-rich{font-size:16px;line-height:25px;overflow-wrap:anywhere}
.ex-rich>:first-child{margin-top:0}
.ex-rich>:last-child{margin-bottom:0}
.ex .ex-rich p{margin:0 0 12px}
.ex .ex-rich :is(h1,h2,h3){margin:0 0 12px;font-family:inherit;font-size:16px;line-height:25px;font-weight:600}
.ex-rich strong{font-weight:600}
.ex-rich ul{list-style:disc}
.ex-rich ol{list-style:decimal}
.ex-rich :is(ul,ol){margin:0 0 12px;padding-left:22px}
.ex-rich li{margin:4px 0}
.ex-rich a{color:var(--link);text-decoration:underline}
.ex-rich blockquote{margin:0 0 12px;padding:2px 16px;border-left:3px solid var(--dash)}
.ex-rich code{font-family:var(--font-mono),ui-monospace,monospace;font-size:.92em;background:var(--chip);padding:2px 6px;border-radius:4px}
.ex-rich pre{margin:0 0 12px;padding:14px 16px;border-radius:8px;background:var(--code);font-size:13px;line-height:22px;overflow-x:auto}
.ex-rich pre code{background:none;padding:0;font-size:inherit}
.ex-rich img{max-width:100%;border-radius:8px;margin:6px 0}
.ex-rich table{border-collapse:collapse;width:100%;margin:0 0 12px;font-size:14px}
.ex-rich :is(th,td){border-bottom:1px solid var(--line);padding:8px 10px;text-align:left}
.ex-scenario{margin-bottom:16px}
.ex-scenario strong.ex-name{display:block;margin-bottom:6px}
.ex-body{margin-top:24px}
.ex-opts{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.ex-opt{width:100%;box-sizing:border-box;border:0;cursor:pointer;font:inherit;font-size:14px;line-height:21px;text-align:left;color:var(--ink);background:var(--card);box-shadow:inset 0 0 0 1px var(--edge);border-radius:8px;min-height:56px;padding:10px 18px;display:flex;align-items:center;gap:14px;transition:box-shadow .15s,background-color .15s}
.ex-opt>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
.ex-opt:hover{box-shadow:inset 0 0 0 1px var(--accent,#3E93FF)}
.ex-opt[aria-pressed="true"]{background:var(--pick);box-shadow:inset 0 0 0 2px var(--accent,#3E93FF);font-weight:500}
.ex-arrange{gap:10px}
.ex-arrange .ex-opt{min-height:52px}
.ex-num{flex:none;min-width:12px;text-align:right;font-size:13px;font-weight:700;color:var(--muted)}
[aria-pressed="true"]>.ex-num{color:var(--link)}
.ex-box{width:20px;height:20px;flex:none;box-sizing:border-box;border-radius:5px;border:1.5px solid var(--dash);display:grid;place-items:center;color:transparent}
[aria-pressed="true"]>.ex-box{background:var(--accent-deep,#1D6FD8);border-color:var(--accent-deep,#1D6FD8);color:#FFFFFF}
.ex-key{width:26px;height:26px;flex:none;display:grid;place-items:center;border-radius:50%;background:var(--accent-deep,#1D6FD8);color:#FFFFFF;font-size:13px;font-weight:700}
.ex-rad{width:20px;height:20px;flex:none;box-sizing:border-box;border-radius:50%;border:1.5px solid var(--dash);margin-left:auto}
[aria-pressed="true"]>.ex-rad{border:6px solid var(--accent,#3E93FF)}
.ex-cards{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:16px}
.ex-card{border:0;padding:16px 18px 20px;cursor:pointer;font:inherit;font-size:14px;line-height:21px;font-weight:500;text-align:left;color:var(--ink);background:var(--card);box-shadow:inset 0 0 0 1px var(--edge);border-radius:12px;display:flex;flex-direction:column;gap:12px;min-width:0;transition:box-shadow .15s}
.ex-card:hover{box-shadow:inset 0 0 0 1px var(--accent,#3E93FF)}
.ex-card[aria-pressed="true"]{box-shadow:inset 0 0 0 2px var(--accent,#3E93FF)}
.ex-card img{width:100%;aspect-ratio:4/3;max-height:340px;object-fit:contain;border-radius:6px;background:#FFFFFF}
.ex-mono{font-family:var(--font-mono),"JetBrains Mono",ui-monospace,monospace;font-size:13px;line-height:22px;font-variant-ligatures:none}
.ex .ex-code{margin:0;background:var(--code);border-radius:8px;padding:16px 18px;overflow-x:auto;white-space:pre}
.ex-code .kw{color:var(--kw);font-weight:700}.ex-code .fn{color:var(--fn)}.ex-code .str{color:var(--str)}.ex-code .lit{color:var(--lit)}.ex-code .note{color:var(--note)}
.ex .ex-blanks{padding:14px 20px;font-size:14px;line-height:44px;white-space:pre-wrap}
.ex-fld{font:inherit;color:var(--ink);background:var(--card);border:1px solid var(--dash);border-radius:8px;box-sizing:border-box}
.ex .ex-fld:focus{outline:3px solid color-mix(in srgb,var(--accent,#3E93FF) 35%,transparent) !important;outline-offset:0;border-color:var(--accent,#3E93FF) !important;box-shadow:none !important}
.ex-fld::placeholder{color:var(--muted);opacity:1}
.ex-blanks .ex-fld{height:36px;padding:0 12px;max-width:100%}
.ex-answer{width:100%;height:50px;padding:0 16px;font-size:16px}
.ex-split{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:40px;align-items:start}
.ex-frame{box-shadow:inset 0 0 0 1px var(--edge);border-radius:12px;overflow:hidden;padding:1px;background:var(--card)}
.ex-wshead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px 10px 18px;border-bottom:1px solid var(--line);font-size:14px;font-weight:700}
.ex-wshead>span{display:flex;align-items:center;gap:8px}
.ex-wshead .ex-btn{min-height:38px;padding:0 16px;font-size:14px}
.ex-wsedit{background:var(--code);min-height:134px}
.ex .ex-wsedit :is(.cm-editor,.cm-gutters){background:transparent}
.ex-wsout{border-top:1px solid var(--line);min-height:148px;max-height:300px;overflow:auto}
.ex .ex-wsout>p,.ex .ex-wsout>pre{margin:0;padding:16px 18px;font-size:14px;line-height:21px;color:var(--body);white-space:pre-wrap}
.ex-wsout img{display:block;max-width:calc(100% - 36px);margin:12px 18px;border-radius:8px}
.ex-tbl{width:100%;border-collapse:collapse;font-size:13px;line-height:20px}
.ex-tbl th{position:sticky;top:0;background:var(--card);text-align:left;font-weight:700;padding:9px 14px;border-bottom:1px solid var(--line);white-space:nowrap}
.ex-tbl td{padding:8px 14px;border-bottom:1px solid var(--line);white-space:nowrap;font-variant-numeric:tabular-nums}
.ex-submit{margin-top:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;font-size:14px;font-weight:700}
.ex-review{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:40px;align-items:start}
.ex-row{display:flex;align-items:center;gap:14px;min-height:60px;border-bottom:1px solid var(--line);font-size:15px;line-height:22px}
.ex-row>span:first-child{width:30px;height:30px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:13px;font-weight:700;box-shadow:inset 0 0 0 1.5px var(--dash)}
.ex-row[data-ok="true"]>span:first-child{background:var(--accent-deep,#1D6FD8);color:#FFFFFF;box-shadow:none}
.ex-row[data-ok="true"]{color:var(--body)}
.ex-row>span:nth-child(2){flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ex-row .ex-btn{min-height:44px;padding:0 16px;font-size:14px}
.ex-sum{position:sticky;top:96px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;padding:24px;text-align:center}
.ex-res{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,6fr);width:100%;max-width:1040px;background:var(--card);box-shadow:var(--shadow);border-radius:12px;overflow:hidden}
.ex-panel{padding:40px 36px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;background:var(--tint)}
.ex-panel[data-passed="true"]{background:var(--hero);color:#FFFFFF}
.ex .ex-panel h1{font-size:32px;line-height:38px;letter-spacing:-.03em}
.ex .ex-panel h1+p{margin-top:8px;overflow-wrap:anywhere}
.ex-tile{width:60px;height:60px;border-radius:12px;background:var(--card);color:var(--link);display:grid;place-items:center;margin-bottom:22px}
.ex-actions{margin-top:24px;display:flex;flex-wrap:wrap;gap:10px}
.ex-scores{padding:36px;box-sizing:border-box;min-width:0}
.ex .ex-scores h2{margin:28px 0 14px;font-size:16px;line-height:22px}
.ex-notes{grid-column:1 / -1;border-top:1px solid var(--line);padding:28px 36px 32px}
.ex-note{display:flex;gap:12px;padding:16px 0;border-bottom:1px solid var(--line);font-size:14px;line-height:21px}
.ex-note:last-child{border-bottom:0}
.ex-note>svg,.ex-check>svg{flex:none;margin-top:1px}
.ex-check{display:flex;gap:8px;margin-top:6px}
.ex-scrim{position:fixed;inset:0;z-index:60;background:var(--scrim);display:grid;place-items:center;padding:20px}
.ex-dialog{background:var(--card);border-radius:12px;padding:28px;width:100%;max-width:400px;box-sizing:border-box;box-shadow:var(--shadow)}
.ex .ex-dialog h2{font-size:22px;line-height:28px;letter-spacing:-.02em}
.ex .ex-dialog p{margin-top:12px;font-size:15px;line-height:23px;color:var(--body)}
.ex-dialog>div{margin-top:24px;display:grid;gap:10px}
@keyframes ex-up{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.ex-up{animation:ex-up .25s ease}
@keyframes ex-tw{0%,100%{transform:scale(.8)}50%{transform:scale(1.2)}}
.ex-tw{position:absolute;color:#F5B731;animation:ex-tw 1.8s ease-in-out infinite}
.ex button:focus-visible,.ex a:focus-visible{outline:3px solid #8FC0FF;outline-offset:2px}

/* Compare cards: plain headers, one row for three. */
.ex .cq>p{margin:-14px 0 24px !important;font-size:14px;line-height:21px;color:var(--muted) !important}
.ex :is(.cq-pick,.ex-wsedit) :is(.cm-content,.cm-line,.cm-gutters){line-height:22px}
.ex .ex-wsedit .cm-gutters{font-size:13px;color:var(--muted)}
.ex .cq-res{padding:14px 16px 16px}
.ex .cq-res :is(th,td){padding-top:6px;padding-bottom:6px}
.ex .cq{margin-top:0}
.ex .cq-pickers{gap:16px}
.ex .cq-pick,.ex .cq-pick:hover:not([data-done='true'],[data-state='picked']){box-shadow:inset 0 0 0 1px var(--edge)}
.ex .cq-pick:hover:not([data-done='true'],[data-state='picked']){box-shadow:inset 0 0 0 1px var(--accent,#3E93FF)}
.ex .cq-pick[data-state='picked']{box-shadow:inset 0 0 0 2px var(--accent,#3E93FF)}
.ex .cq-hd:not([data-kind='excel'],[data-kind='claude']){background:transparent !important;color:var(--ink) !important;border-bottom:0}
.ex .cq-rd{opacity:1;border:1.5px solid var(--dash)}
.ex .cq-hd:not([data-kind='excel']) .cq-rd[data-on='true']{border:6px solid var(--accent,#3E93FF)}
.ex .cq-hd:not([data-kind='excel']) .cq-rd[data-on='true']::after{display:none}
.ex .cq-pick .cq-code{margin:0 2px;background:var(--code)}
.ex .cq-pick .cq-code .cm-gutters{display:none}
.ex .cq-pick .cq-code .cm-content{padding:14px 2px}
.ex .cq-pick .cq-res{margin-top:0;border-top:0}
.ex .cq-res-h{color:var(--ink);font-size:13px}
@media (min-width:900px){.ex .cq-pickers:has(>:nth-child(3):last-child){grid-template-columns:repeat(3,minmax(0,1fr))}}

/* Chart questions: outlined types and one open column of tools. */
.ex .cx.cx{--cx-line:var(--line);--cx-ink:var(--ink);--cx-sub:var(--body);--cx-faint:var(--muted);--cx-soft:var(--chip);--cx-card:var(--card)}
.ex .cx.cx .cx-fx{grid-template-columns:minmax(0,1fr) 300px;gap:24px}
.ex .cx.cx .cx-fx-c{box-shadow:inset 0 0 0 1px var(--edge);padding:18px 20px 14px}
.ex .cx.cx .cx-ch-t{font:700 16px/24px var(--cx-f)}
.ex .cx.cx .cx-ch-s{margin-top:0 !important;font-size:13px}
.ex .cx.cx .cx-ty{gap:6px}
.ex .cx.cx .cx-ty button{background:none;color:var(--ink);font-size:12px;font-weight:500}
.ex .cx.cx .cx-ty button:hover:not(:disabled){background:var(--chip);box-shadow:none}
.ex .cx.cx .cx-ty button[aria-pressed='true']{background:var(--pick);box-shadow:inset 0 0 0 2px #3E93FF;font-weight:700}
.ex .cx.cx .cx-ty button[aria-pressed='true'] .cx-ci{--cx-ic:#3E93FF}
.ex .cx.cx .cx-lb{color:var(--ink);font-weight:700}
.ex .cx.cx .cx-sw b{font-size:14px;font-weight:700}
.ex .cx.cx .cx-an{padding:6px 12px;border-radius:6px;font-size:14px;color:var(--ink);box-shadow:none}
.ex .cx.cx .cx-an b{font-weight:400}
.ex .cx.cx .cx-pn[data-bg='true']{background:var(--code)}
.ex .cx.cx .cx-sw button{padding:12px 0;border-top:1px solid var(--line)}
.ex .cx.cx .cx-bs{margin:0;grid-template-columns:minmax(0,1fr) 300px;gap:24px;align-items:start;box-shadow:none;border-radius:0;background:none}
.ex .cx.cx .cx-bs-m{box-shadow:inset 0 0 0 1px var(--edge);border-radius:12px;background:var(--card);padding:6px}
.ex .cx.cx .cx-bs-v{border:0}
.ex .cx.cx .cx-bs-tt::before{content:'Title';display:block;margin-bottom:6px;font-size:13px;line-height:20px;font-weight:700}
.ex .cx.cx .cx-bs-t{width:100%;min-height:44px;margin:0;padding:8px 12px;border:1px solid var(--dash);outline:0;background:var(--card);font:700 15px/22px var(--cx-f)}
.ex .cx.cx .cx-bs-t>svg:first-child:not(:last-child){display:none}
.ex .cx.cx .cx-bs-t>svg:last-child{margin-left:auto}
.ex .cx.cx .cx-bs-e{color:var(--muted);font-weight:500}
.ex .cx.cx .cx-fo + .cx-fo{border-top:0}
.ex .cx.cx .cx-fo-h{min-height:44px;padding:0;font-size:14px}
.ex .cx.cx .cx-fo-p{padding:0 0 14px}
.ex .cx.cx .cx-fo-format>.cx-es{font-weight:700}
.ex .cx.cx .cx-fo-format>.cx-ef{font-weight:700}
.ex .cx.cx .cx-bs-k button{font-size:12px;padding:9px 0 7px}
@media (max-width:899px){
.ex-in{padding:0 16px}
.ex-head>div{gap:10px}
.ex-foot .ex-btn{flex:1}
.ex-split,.ex-review,.ex-res{grid-template-columns:minmax(0,1fr);gap:24px}
.ex-res{gap:0}
.ex-cards{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.ex-card{padding:14px}
.ex-sum{position:static;order:-1}
.ex-panel,.ex-scores{padding:28px 22px}
.ex-notes{padding:24px 22px}
.ex .cx.cx .cx-fx,.ex .cx.cx .cx-bs{grid-template-columns:minmax(0,1fr)}
.ex .cq-pickers{grid-template-columns:minmax(0,1fr)}
}
@media (prefers-reduced-motion:reduce){.ex *{animation:none !important;transition:none !important}}`;

/**
 * The colour picked in the certification editor, for a page's root class. The platform's blue has its
 * own shades in each theme, so it needs nothing here.
 */
export const accentRule = (root: string, accent: string) => (accent.toUpperCase() === '#3E93FF' ? ''
  : `${root}${root}{--accent:${accent};--accent-hover:color-mix(in srgb,${accent} 88%,#000000);--accent-deep:${accent};--link:${accent};--pick:color-mix(in srgb,${accent} 14%,transparent);--tint:color-mix(in srgb,${accent} 12%,transparent)}`);

export function ExamStyles({ accent }: { accent: string }) {
  return <style dangerouslySetInnerHTML={{ __html: CSS + accentRule('.ex', accent) }} />;
}

/** Everything in an exam is drawn inside this: its colours for the theme. */
export const examTheme = (dark: boolean) => `ex${dark ? ' ex-dark' : ''}`;
