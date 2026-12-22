'use client';

import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, ArrowSquareOut, CaretDown, CaretRight, CheckCircle, SpinnerGap, UploadSimple, X, XCircle } from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { uploadToCloudinary } from '@/lib/uploadToCloudinary';
import { CareerCover } from '@/components/landing/home/CareerCovers';
import { hexOr, topSectionOf, type TopSection } from '@/lib/home-sections';
import { resolveConfig, type SiteConfig } from '@/lib/site-templates';
import { DARK_C, type ThemeColors } from '@/lib/theme';
import { MenuSelect } from '@/components/MenuSelect';
import { PageHeader } from '@/components/dashboard/content/kit';
import { Switch } from '@/components/dashboard/subscriptions/PlanForm';
import { Card, Pill, btnClass, btnSmClass, btnStyle, palette } from '@/components/dashboard/subscriptions/ui';
import { FIELD, Hint, Label, SwitchRow, inputStyle } from '@/components/create/EditorKit';

function loadFont(family: string) {
  if (!family || family === 'Inter') return;
  const id = `gf-${family.replace(/\s+/g, '-').toLowerCase()}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  // Google Sans Text only ships 400/500/700 -- the css2 API 400s if you request
  // a weight a family doesn't have, so use the available subset for it.
  const weights = family === 'Google Sans Text' ? '400;500;700' : '400;500;600;700;800;900';
  link.href = `https://fonts.googleapis.com/css2?family=${family.replace(/\s+/g, '+')}:wght@${weights}&display=swap`;
  document.head.appendChild(link);
}

const FONT_OPTIONS = [
  'Inter', 'Google Sans Text', 'Plus Jakarta Sans', 'Space Grotesk', 'Outfit',
  'Syne', 'DM Sans', 'Poppins', 'Montserrat', 'Raleway', 'Nunito',
];

/** The three ways to open the home page, each with a small drawing of it. */
const TOP_CHOICES: { value: TopSection; label: string; drawing: ReactNode }[] = [
  { value: 'hero', label: 'Hero', drawing: <BannerDrawing bg="#1B14DF" ink="#FFFFFF" soft="#8D89EF" figure="#F5A64B" /> },
  { value: 'ads', label: 'Ad banner cards', drawing: (
    <span className="flex h-[46px] flex-none gap-[5px] pl-2 pt-1.5">
      <span className="flex-1 rounded" style={{ background: '#CFE3FF' }} />
      <span className="flex-1 rounded" style={{ background: '#F5D77A' }} />
      <span className="w-4 rounded-l" style={{ background: '#FFDCCB' }} />
    </span>
  ) },
  { value: 'ads-wide', label: 'Full-width ad banner', drawing: <BannerDrawing bg="#CFE3FF" ink="#101828" soft="#7C93B3" figure="#F29B38" /> },
];

function BannerDrawing({ bg, ink, soft, figure }: { bg: string; ink: string; soft: string; figure: string }) {
  return (
    <span className="flex h-[46px] flex-none items-center justify-between px-3" style={{ background: bg }}>
      <span className="grid gap-1">
        {([[44, 5, ink], [30, 4, soft], [20, 7, ink]] as const).map(([w, h, color]) => <span key={w} className="block rounded-sm" style={{ width: w, height: h, background: color }} />)}
      </span>
      <span className="h-[36px] w-[30px] self-end rounded-t-[15px]" style={{ background: figure }} />
    </span>
  );
}

/** Where each section of the settings sits on the page, so the preview can bring it into view. */
const PAGE_SECTION: Record<string, string> = {
  hero: 'section-top', ads: 'section-top', careers: 'section-careers', 'mid-ads': 'section-offers', closing: 'section-closing',
};

const LINK_HINT = 'A page on this site, such as /learning-paths, or a full address on another website, starting with https://. Other websites open in a new tab. Leave blank to hide the button.';

// --- Live preview ---
function SitePreview({ config, show, action, C }: {
  config: Record<string, string>;
  /** The section to bring into view: a new object each time one is opened or switched on. */
  show: { id: string } | null;
  action: ReactNode; C: ThemeColors;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const iframeRef    = useRef<HTMLIFrameElement>(null);
  const [scale, setScale]           = useState(1);
  const [containerH, setContainerH] = useState(600);
  const [ready, setReady]           = useState(false);

  const INNER_W = 1440;

  useEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect;
      setScale(width / INNER_W);
      setContainerH(height);
    });
    obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!ready || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: 'preview-config', config },
      window.location.origin,
    );
  }, [config, ready]);

  // After the settings above have reached the page, so a section just switched on is there to find.
  useEffect(() => {
    if (!show) return;
    const timer = setTimeout(() => iframeRef.current?.contentWindow?.postMessage({ type: 'preview-section', id: show.id }, window.location.origin), 80);
    return () => clearTimeout(timer);
  }, [show]);

  const iframeH = scale > 0 ? Math.ceil(containerH / scale) : containerH;

  return (
    <Card C={C} className="w-full overflow-hidden flex flex-col" style={{ height: 'calc(100vh - 32px)' }}>
      <div className="flex flex-wrap items-center gap-3 px-5 py-4 flex-shrink-0">
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold flex items-center gap-2" style={{ color: C.text }}>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: palette(C).good }} />
            Live preview
          </h3>
          <p className="text-xs mt-0.5" style={{ color: C.muted }}>Updates as you type.</p>
        </div>
        {action}
      </div>

      {/* Scaled iframe */}
      <div ref={containerRef} className="mx-5 mb-5 rounded-xl" style={{ flex: 1, overflow: 'hidden', position: 'relative', background: 'white', boxShadow: `0 0 0 1px ${C.divider}` }}>
        <iframe
          ref={iframeRef}
          src="/"
          onLoad={() => setReady(true)}
          style={{
            width: INNER_W,
            height: iframeH,
            border: 'none',
            transformOrigin: 'top left',
            transform: `scale(${scale})`,
            display: 'block',
          }}
        />
      </div>
    </Card>
  );
}

// --- Site Settings Section ---
export function SiteSettingsSection({ C: theme }: { C: ThemeColors }) {
  const C = useMemo(() => ({ ...theme, cta: DARK_C.cta }), [theme]);
  const P = palette(C);
  const [config, setConfig]     = useState<Record<string, string>>({});
  // The settings as last loaded or saved, to tell when there is something to save.
  const [savedConfig, setSavedConfig] = useState('{}');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [msg, setMsg]           = useState<{ ok: boolean; text: string } | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  // One section, and one card inside it, is open at a time.
  const [openSection, setOpenSection] = useState('');
  const [openCard, setOpenCard] = useState('');
  const [show, setShow] = useState<{ id: string } | null>(null);
  const reveal = (section: string) => { if (PAGE_SECTION[section]) setShow({ id: PAGE_SECTION[section] }); };
  const toggleSec = (id: string) => {
    const opening = openSection !== id;
    setOpenSection(opening ? id : '');
    setOpenCard('');
    if (opening) reveal(id);
  };

  useEffect(() => {
    fetch('/api/site-settings')
      .then(r => r.ok ? r.json() : null)
      .then(json => {
        if (json?.data) {
          setConfig(json.data.config ?? {});
          setSavedConfig(JSON.stringify(json.data.config ?? {}));
          // Pre-load saved fonts
          loadFont(json.data.config?.headingFont);
          loadFont(json.data.config?.bodyFont);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const set = (key: string, value: string) => {
    if (key === 'headingFont' || key === 'bodyFont') loadFont(value);
    setConfig(prev => ({ ...prev, [key]: value }));
  };

  // The hero and the ad banner take the same place, so choosing one switches the other off.
  const chooseTop = (choice: TopSection) => {
    setConfig(prev => ({
      ...prev,
      showHero: choice === 'hero' ? '1' : '',
      hideAdBanner: choice === 'ads' || choice === 'ads-wide' ? '' : '1',
      ...(choice === 'ads' || choice === 'ads-wide' ? { adBannerFullWidth: choice === 'ads-wide' ? '1' : '' } : {}),
    }));
    reveal('hero');
  };

  // What the landing page actually shows: saved values over the template's defaults. Fields read
  // from this so a default the admin never touched is visible and editable, not a placeholder that
  // looks empty while the live page renders it. Edits still go to `config`, which is what is saved.
  const view = resolveConfig(config as Partial<SiteConfig>) as Record<string, string>;
  const top = topSectionOf(view as SiteConfig);

  const handleSave = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Not signed in');
      const res = await fetch('/api/site-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ template: 'modern', config }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Save failed');
      setSavedConfig(JSON.stringify(config));
      setMsg({ ok: true, text: 'Saved. Landing page will update within 60 seconds.' });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setSaving(false);
      setTimeout(() => setMsg(null), 6000);
    }
  };

  const dirty = !loading && JSON.stringify(config) !== savedConfig;
  // Leaving with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const tf = (key: string, label: string, placeholder: string, hint?: string) => (
    <div>
      <Label C={C}>{label}</Label>
      <input type="text" value={view[key] ?? ''} onChange={e => set(key, e.target.value)}
        aria-label={label} placeholder={placeholder} className={FIELD} style={inputStyle(C)} />
      {hint && <Hint C={C}>{hint}</Hint>}
    </div>
  );

  const cf = (key: string, label: string, fallback: string, hint?: string) => {
    const val = view[key] || fallback;
    return (
      <div>
        <Label C={C}>{label}</Label>
        <div className="flex items-center gap-2">
          {/* Swatch -- native picker hidden underneath */}
          <label className="flex-shrink-0 cursor-pointer">
            <span className="block w-10 h-10 rounded-[10px] relative overflow-hidden"
              style={{ background: val, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
              <input type="color" value={val} onChange={e => set(key, e.target.value)} aria-label={`Pick ${label.toLowerCase()}`}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
            </span>
          </label>
          <input type="text" value={view[key] ?? ''} onChange={e => set(key, e.target.value)} aria-label={label}
            placeholder={fallback} className="field-focus w-28 px-3 py-2.5 rounded-[10px] text-xs outline-none font-mono" style={inputStyle(C)} />
        </div>
        {hint && <Hint C={C}>{hint}</Hint>}
      </div>
    );
  };

  const taf = (key: string, label: string, placeholder: string, hint?: string, rows = 3) => (
    <div>
      <Label C={C}>{label}</Label>
      <textarea value={view[key] ?? ''} onChange={e => set(key, e.target.value)}
        aria-label={label} placeholder={placeholder} rows={rows} className={`${FIELD} resize-none`} style={inputStyle(C)} />
      {hint && <Hint C={C}>{hint}</Hint>}
    </div>
  );

  /** An image field: the picture as it will sit (whole on its colour, or cropped), and its upload button. */
  const imgUpload = (key: string, label: string, hint?: string, { bg, empty }: { bg?: string; empty?: ReactNode } = {}) => {
    const url = view[key] ?? '';
    const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      setUploading(key);
      try {
        set(key, await uploadToCloudinary(file, 'site-assets'));
      } catch {
        setMsg({ ok: false, text: 'The image could not be uploaded. Please try again.' });
      }
      setUploading(null);
      e.target.value = '';
    };
    return (
      <div>
        <Label C={C}>{label}</Label>
        {(url || empty) && (
          <div className="relative mb-2.5 aspect-[16/10] overflow-hidden rounded-[10px]" style={{ background: bg }}>
            {url ? <>
              <img src={url} alt="" className={`absolute inset-0 h-full w-full ${bg ? 'object-contain object-bottom pt-3' : 'object-cover'}`} />
              <button type="button" onClick={() => set(key, '')} aria-label={`Remove ${label.toLowerCase()}`}
                className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full" style={{ background: 'rgba(0,0,0,0.6)', color: '#FFFFFF' }}>
                <X size={14} weight="bold" />
              </button>
            </> : empty}
          </div>
        )}
        <label className={`${btnSmClass} w-fit cursor-pointer`} style={btnStyle('sec', C)}>
          {uploading === key ? <SpinnerGap size={16} className="animate-spin" /> : <UploadSimple size={16} weight="bold" />}
          {url ? 'Replace image' : 'Upload image'}
          <input type="file" accept="image/*" className="sr-only" onChange={handleFile} disabled={!!uploading} />
        </label>
        {hint && <Hint C={C}>{hint}</Hint>}
      </div>
    );
  };

  // Headings default to Lato (the code's heading font), so the heading picker offers Lato in place
  // of Inter and shows the saved default, Inter, as Lato.
  const fontPicker = (key: string, label: string, fallback: string) => {
    const options = key === 'headingFont' ? ['Lato', ...FONT_OPTIONS.filter(f => f !== 'Inter')] : FONT_OPTIONS;
    const value = view[key] || fallback;
    return (
    <div>
      <Label C={C}>{label}</Label>
      <MenuSelect field label={label} value={key === 'headingFont' && value === 'Inter' ? 'Lato' : value} options={options.map(f => ({ value: f, label: f }))}
        onChange={v => set(key, v)} C={C} />
    </div>
    );
  };

  // Visibility toggle -- '1' means hidden
  const Vis = (key: string) => (
    <SwitchRow C={C} title="Show this section" sub="Hiding it keeps what you entered for later." on={view[key] !== '1'} onChange={on => set(key, on ? '' : '1')} />
  );

  // Whether an ad card's image sits beside its text or fills the card.
  const imgLayout = (key: string) => (
    <div>
      <Label C={C}>Image position</Label>
      <div className="flex gap-2" role="group" aria-label="Image position">
        {([['side', 'Beside the text'], ['', 'Fill the card']] as const).map(([val, lbl]) => {
          const active = view[key] === val;
          return (
            <button key={lbl} type="button" aria-pressed={active} onClick={() => set(key, val)}
              className="h-10 flex-1 rounded-[10px] px-3 text-xs font-semibold"
              style={active ? { background: P.sel, color: P.onSel } : { background: C.card, color: C.muted, boxShadow: `inset 0 0 0 1px ${C.divider}` }}>
              {lbl}
            </button>
          );
        })}
      </div>
    </div>
  );

  const Caret = ({ open }: { open: boolean }) => (open ? <CaretDown size={16} weight="bold" /> : <CaretRight size={16} weight="bold" />);

  // A section of the settings card that folds open and shut. One the page can do without has its
  // switch in the header; hiding it keeps what was entered.
  const Sec = (id: string, label: string, preview: ReactNode, children: ReactNode, shown?: { on: boolean; onChange: (on: boolean) => void }) => {
    const open = openSection === id;
    return (
      <div style={{ borderTop: `1px solid ${C.divider}` }}>
        <div className="flex items-center gap-2.5 pl-5 pr-3">
          <button type="button" onClick={() => toggleSec(id)} aria-expanded={open} className="flex min-h-14 flex-1 items-center gap-3 text-left text-base font-semibold" style={{ color: C.text }}>
            <span className="flex-1">{label}</span>
            {preview && <span className="flex items-center gap-1">{preview}</span>}
          </button>
          {shown && !shown.on && <Pill tone="mute" C={C}>Hidden</Pill>}
          {shown && <Switch on={shown.on} onChange={on => { shown.onChange(on); reveal(id); }} label={`Show ${label.toLowerCase()}`} C={C} />}
          <button type="button" onClick={() => toggleSec(id)} aria-label={`${open ? 'Close' : 'Open'} ${label.toLowerCase()}`} className="grid h-11 w-8 flex-shrink-0 place-items-center" style={{ color: C.muted }}>
            <Caret open={open} />
          </button>
        </div>
        {open && <div className="px-5 pb-5 grid gap-4 min-w-0">{children}</div>}
      </div>
    );
  };
  const hiddenBy = (key: string) => ({ on: view[key] !== '1', onChange: (on: boolean) => set(key, on ? '' : '1') });

  // One card inside a section: its number and headline, its own switch, and its fields when open.
  const cardFields = (prefix: string, hideKey: string, n: number, fields: ReactNode) => {
    const id = `${prefix}${n}`, open = openCard === id, on = view[hideKey] !== '1';
    return (
      <div key={id} className="pt-3" style={{ borderTop: `1px solid ${C.divider}` }}>
        <div className="flex items-center gap-2.5">
          <button type="button" aria-expanded={open} onClick={() => setOpenCard(open ? '' : id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-sm font-semibold" style={{ color: C.text }}>
            <span className="flex-shrink-0" style={{ color: C.muted }}><Caret open={open} /></span>
            <span className="flex-shrink-0">Card {n}</span>
            <span className="truncate font-normal" style={{ color: C.muted }}>{view[`${id}Title`]}</span>
          </button>
          {!on && <Pill tone="mute" C={C}>Hidden</Pill>}
          <Switch on={on} onChange={next => set(hideKey, next ? '' : '1')} label={`Show card ${n}`} C={C} />
        </div>
        {open && <div className="grid gap-4 pt-2 pb-1">{fields}</div>}
      </div>
    );
  };
  // Colour swatch dot for section header preview
  const Dot = (k: string, fb: string) => (
    <span className="w-3.5 h-3.5 rounded-full flex-shrink-0" style={{ background: view[k] || fb, boxShadow: `inset 0 0 0 1px ${C.divider}` }} />
  );
  // A group heading inside a section, with a hairline above it
  const Sub = (t: string) => (
    <p className="text-sm font-semibold pt-4 -mb-1" style={{ color: C.text, borderTop: `1px solid ${C.divider}` }}>{t}</p>
  );
  const buttonFields = (id: string, textLabel = 'Button text', linkLabel = 'Button link', linkHint = LINK_HINT) => <>
    {tf(`${id}CtaText`, textLabel, 'Get started')}
    {tf(`${id}CtaUrl`, linkLabel, '/courses', linkHint)}
  </>;
  const adCard = (prefix: 'ad' | 'midAd', hideKey: string, n: number) => {
    const id = `${prefix}${n}`;
    return cardFields(prefix, hideKey, n, <>
      {tf(`${id}Label`, 'Badge label', 'New')}
      {tf(`${id}Title`, 'Headline', 'Start your learning journey')}
      {taf(`${id}Description`, 'Description', 'One or two short sentences', undefined, 2)}
      {buttonFields(id)}
      {cf(`${id}BgColor`, 'Background colour', '#CFE3FF', 'The text turns white by itself on a dark colour.')}
      {imgUpload(`${id}BgImage`, 'Image', 'Optional. A photo with its background removed works best beside the text.', { bg: view[`${id}ImageLayout`] === 'side' ? hexOr(view[`${id}BgColor`], '#CFE3FF') : undefined })}
      {view[`${id}BgImage`] && imgLayout(`${id}ImageLayout`)}
    </>);
  };
  const careerCard = (n: number) => {
    const id = `career${n}`;
    return cardFields('career', `hideCareer${n}`, n, <>
      {imgUpload(`${id}Image`, 'Cover image', 'Landscape, 1600 x 1000 pixels or larger. Without an image, the card shows the built-in picture.', { empty: <CareerCover n={n} /> })}
      {tf(`${id}Title`, 'Career', 'Data analyst')}
      {taf(`${id}Description`, 'Description', 'What the role involves, in one sentence', undefined, 2)}
      {tf(`${id}Skills`, 'Skills', 'Excel, SQL, Power BI', 'Separate each skill with a comma.')}
      {buttonFields(id)}
    </>);
  };

  const handleOpenPreview = () => {
    try { localStorage.setItem('_site_preview', JSON.stringify({ config })); } catch {}
    window.open('/?_preview=1', '_blank');
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <SpinnerGap className="w-5 h-5 animate-spin" style={{ color: C.faint }} />
    </div>
  );

  return (
    // One column that never grows past the page: the preview draws the landing page 1440px wide and
    // scales it down, and an auto column would stretch to that width and push Save off-screen.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader C={C} title="Site" sub="The public landing page: colours, fonts and each section. The preview updates as you type."
        actions={<>
          <button type="button" onClick={handleOpenPreview} className={btnClass} style={btnStyle('sec', C)}>
            <ArrowSquareOut className="w-4 h-4" /> Open in new tab
          </button>
          <button type="button" onClick={handleSave} disabled={saving} className={btnClass} style={btnStyle('pri', C)}>
            {saving && <SpinnerGap className="w-4 h-4 animate-spin" />}Save changes
          </button>
        </>} />

      {msg && (
        <div role={msg.ok ? 'status' : 'alert'} className="rounded-2xl px-4 py-3 text-sm flex items-center gap-3"
          style={msg.ok ? { background: C.successBg, color: C.successText, border: `1px solid ${C.successBorder}` } : { background: C.errorBg, color: C.errorText, border: `1px solid ${C.errorBorder}` }}>
          {msg.ok ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <XCircle className="w-4 h-4 flex-shrink-0" />}
          <span className="flex-1">{msg.text}</span>
        </div>
      )}

    <div className="flex gap-4 items-start">

      {/* ---- Collapsable settings pane ---- */}
      <div style={{ width: panelOpen ? 420 : 0, overflow: 'hidden', flexShrink: 0, transition: 'width 0.25s ease' }}>
        <Card C={C} className="pb-1" style={{ width: 420 }}>

        {/* What opens the page */}
        <div className="px-5 pb-5 pt-[18px]">
          <h2 className="text-base font-semibold" style={{ color: C.text }}>Top of the homepage</h2>
          <p className="mt-0.5 text-xs" style={{ color: C.muted }}>Choose what visitors see first.</p>
          <div className="mt-3.5 grid grid-cols-3 gap-2" role="group" aria-label="Top of the homepage">
            {TOP_CHOICES.map(({ value, label, drawing }) => {
              const on = top === value;
              return (
                <button key={label} type="button" aria-pressed={on} onClick={() => chooseTop(value)} className="flex flex-col rounded-xl p-2 text-left transition-shadow"
                  style={{ boxShadow: on ? `0 0 0 2px ${P.sel}` : `0 0 0 1px ${C.divider}` }}>
                  <span aria-hidden="true" className="flex h-[72px] w-full flex-col gap-1.5 overflow-hidden rounded-[7px] bg-white pb-1.5" style={{ boxShadow: '0 0 0 1px rgba(0,0,0,0.06)' }}>
                    {drawing}
                    <span className="flex flex-1 gap-[5px] px-2">{[0, 1, 2].map(i => <span key={i} className="flex-1 rounded-[3px]" style={{ background: '#E8ECF1' }} />)}</span>
                  </span>
                  <span className="px-0.5 pb-0.5 pt-2 text-[13px] font-semibold leading-[18px]" style={{ color: C.text }}>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {Sec('hero', 'Hero', null, <>
          <p className="-mt-1 text-xs" style={{ color: C.muted }}>One message and one picture. Turning this on turns the ad banner cards off.</p>
          {tf('heroHeading', 'Headline', 'Learn data and AI skills by doing the work')}
          {taf('heroSubtitle', 'Subtitle', 'One or two sentences about what learners get')}
          {buttonFields('hero', 'Main button text', 'Main button link')}
          {tf('heroCta2Text', 'Second button text', 'View courses')}
          {tf('heroCta2Url', 'Second button link', '/courses', 'Leave blank to hide the second button.')}
          {cf('heroBgColor', 'Background colour', '#1B14DF', 'The text turns white by itself on a dark colour.')}
          {imgUpload('heroPicture', 'Picture', 'A photo with its background removed works best. Without a picture, the text takes the full width.', { bg: hexOr(view.heroBgColor, '#1B14DF') })}
          {tf('heroPictureLabel', 'Label on the picture', 'Certificate earned', 'Leave blank to hide the label.')}
          {tf('heroPictureLabel2', 'Second line of the label', 'Learning path completed')}
        </>, { on: top === 'hero', onChange: on => chooseTop(on ? 'hero' : null) })}

        {Sec('ads', 'Ad banner cards', null, <>
          <p className="-mt-1 text-xs" style={{ color: C.muted }}>Up to three offers that visitors can move through. Turning these on turns the hero off.</p>
          <SwitchRow C={C} title="Full-width banner" sub="Shows one offer at a time, from edge to edge. Off shows separate cards."
            on={view.adBannerFullWidth === '1'} onChange={on => set('adBannerFullWidth', on ? '1' : '')} />
          {[1, 2, 3].map(n => adCard('ad', `hideAd${n}`, n))}
        </>, { on: top === 'ads' || top === 'ads-wide', onChange: on => chooseTop(on ? (view.adBannerFullWidth === '1' ? 'ads-wide' : 'ads') : null) })}

        {Sec('careers', 'Career cards', null, <>
          {tf('careersHeading', 'Section heading', 'What do you want to become?')}
          {taf('careersSubtitle', 'Subtitle', 'One sentence under the heading', undefined, 2)}
          {[1, 2, 3].map(careerCard)}
        </>, hiddenBy('hideCareers'))}

        {Sec('mid-ads', 'Mid-page ad banner', null, <>
          <p className="-mt-1 text-xs" style={{ color: C.muted }}>Two cards side by side, under the learning paths.</p>
          {[1, 2].map(n => adCard('midAd', `hideMidAd${n}`, n))}
        </>, hiddenBy('hideMidAdBanner'))}

        {Sec('closing', 'Closing call to action',
          <></>,
          <>
            {Vis('hideCta')}
            {tf('ctaHeading',       'Heading',        'Start with one course.')}
            {tf('ctaHeadingAccent', 'Heading, second sentence', 'Build from there.')}
            {taf('ctaSubtext',      'Subtext',        'Create an account to save your progress, earn certificates and continue where you left off.', undefined, 3)}
            {tf('ctaButton',        'Button text',    'Create free account')}
            {imgUpload('ctaImage', 'Picture', 'Optional. A photo with its background removed works best.', { bg: '#F5D77A' })}
          </>
        )}

        {Sec('footer', 'Footer',
          <></>,
          <>
            {tf('footerTagline', 'Tagline', 'One line about your platform')}
            {Sub('Custom links column')}
            {tf('footerLinksHeading', 'Column heading', 'Learn')}
            <div className="grid grid-cols-2 gap-3">
              {tf('footerLink1Label', 'Link 1 label', 'Courses')}
              {tf('footerLink1Url',   'Link 1 address', '/#section-courses')}
              {tf('footerLink2Label', 'Link 2 label', 'Learning paths')}
              {tf('footerLink2Url',   'Link 2 address', '/#section-paths')}
              {tf('footerLink3Label', 'Link 3 label', 'Virtual experiences')}
              {tf('footerLink3Url',   'Link 3 address', '/#section-ves')}
              {tf('footerLink4Label', 'Link 4 label', 'Certifications')}
              {tf('footerLink4Url',   'Link 4 address', '/#section-certifications')}
            </div>
          </>
        )}

        {/* Brand and style */}
        {Sec('brand', 'Brand and style',
          <>{Dot('primaryColor','#0056D2')}{Dot('accentColor','#ff9933')}</>,
          <>
            <div className="grid grid-cols-2 gap-3">
              {cf('primaryColor', 'Primary colour', '#0056D2', 'Footer and certificates.')}
              {cf('accentColor',  'Accent colour',  '#ff9933', 'Highlights on certificates.')}
            </div>
            <SwitchRow C={C} title="Dark mode" sub="Switches the landing page to a dark background." on={view.siteDarkMode === '1'}
              onChange={on => set('siteDarkMode', on ? '1' : '')} />
          </>
        )}

        {Sec('type', 'Typography',
          <></>,
          <>
            {fontPicker('headingFont', 'Heading font', 'Lato')}
            {fontPicker('bodyFont', 'Body font', 'Inter')}
          </>
        )}

        {/* Headline: not shown on the page itself */}
        {Sec('headline', 'Headline',
          <></>,
          <>
            <p className="-mt-2 text-xs" style={{ color: C.muted }}>Used for the browser tab, search results and link previews, and read out by screen readers. Leave blank to use the platform name.</p>
            {tf('heroTitle',       'Headline',        'Build skills that move your career forward')}
            {tf('heroTitleAccent', 'Headline accent', 'Learn at your own pace.', 'Second line on link previews.')}
          </>
        )}

        {Sec('pricing', 'Pricing page',
          <></>,
          <>
            {imgUpload('heroImageUrl', 'Picture', 'Shown beside the closing message at the bottom of the pricing page. Leave blank to let the message fill the width.')}
          </>
        )}

        </Card>
      </div>

      {/* ---- Preview pane ---- */}
      <div className="flex-1 min-w-0 sticky top-4">
        <SitePreview config={config} show={show} C={C}
          action={
            <button type="button" onClick={() => setPanelOpen(v => !v)} className={btnSmClass} style={btnStyle('sec', C)}>
              {panelOpen
                ? <><ArrowLeft className="w-3.5 h-3.5" /> Hide settings</>
                : <><ArrowRight className="w-3.5 h-3.5" /> Show settings</>}
            </button>
          } />
      </div>

    </div>

      {/* Unsaved changes: a bar at the bottom of the screen, so Save is in reach wherever you are
          in the settings. It shows the result once saved, then goes. */}
      {(dirty || saving || msg) && (
        <div role={msg && !msg.ok ? 'alert' : 'status'}
          className="fixed bottom-4 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-center gap-3 rounded-2xl px-4 py-3"
          style={{ background: C.card, border: `1px solid ${C.cardBorder}`, boxShadow: '0 18px 40px -12px rgba(0,0,0,0.35)' }}>
          {msg ? (msg.ok ? <CheckCircle className="h-4 w-4 flex-shrink-0" style={{ color: C.successText }} /> : <XCircle className="h-4 w-4 flex-shrink-0" style={{ color: C.errorText }} />)
            : <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: P.warn }} />}
          <span className="min-w-0 flex-1 text-sm" style={{ color: msg ? (msg.ok ? C.successText : C.errorText) : C.text }}>
            {msg ? msg.text : 'You have unsaved changes'}
          </span>
          {dirty && (
            <button type="button" onClick={handleSave} disabled={saving} className={btnSmClass} style={btnStyle('pri', C)}>
              {saving && <SpinnerGap className="h-3.5 w-3.5 animate-spin" />}Save changes
            </button>
          )}
        </div>
      )}
    </div>
  );
}
