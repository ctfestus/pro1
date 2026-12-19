'use client';

// Job Board: the jobs students see on their Job board. Staff post a job for a partner
// (its logo and About the company come from the partner) or for an external company, and it
// shows to students at once. Expired is not stored: a job leaves the students' list after its
// deadline day (lib/opportunities). Closing hides it now; reopening shows it again.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise, CircleNotch, DotsThree, Eye, ImagesSquare, MagnifyingGlass, PencilSimple, Plus, Signpost,
  UploadSimple, X, XCircle,
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { uploadToCloudinary } from '@/lib/uploadToCloudinary';
import { DARK_C, modalStyle, type ThemeColors } from '@/lib/theme';
import { SKILL_SUGGESTIONS } from '@/lib/skill-suggestions';
import {
  EDUCATION_LEVELS, EMPLOYMENT_TYPES, WORK_MODES, employmentTypeLabel, jobFormErrors, jobHtml, jobStatusLabel, todayUtc,
  type Job, type JobForm, type JobFormField,
} from '@/lib/opportunities';
import { createPortal } from 'react-dom';
import { MenuSelect } from '@/components/MenuSelect';
import { JobDetails } from '@/components/student/opportunities';
import { RichTextEditor } from '@/components/RichTextEditor';
import { DateField, formatDateKey } from '@/components/DatePicker';
import { PageHeader } from '@/components/dashboard/content/kit';
import { FloatingMenu, menuPosition, type MenuPosition } from '@/components/dashboard/subscriptions/Menus';
import { Card, Pill, btnClass, btnSmClass, btnStyle, palette } from '@/components/dashboard/subscriptions/ui';
import { EditorHeader, FIELD, Hint, Label, Sect, inputStyle } from '@/components/create/EditorKit';

type JobPartnerOption = {
  id: string; name: string; logo_url: string | null; cover_url: string | null; description: string | null;
  website_url: string | null; is_active: boolean;
};

type Source = 'partner' | 'external';
type SourceFilter = 'all' | Source;
type StatusFilter = 'all' | 'published' | 'expired' | 'closed';

const EMPTY: JobForm = {
  partner_id: null, company_name: '', company_logo: null, title: '', employment_type: '', work_mode: '',
  location: '', deadline: '', salary: '', description: '', responsibilities: '', qualifications: '',
  skills: [], min_education: 'none', apply_method: 'link', apply_to: '',
};

function formFromJob(job: Job): JobForm {
  return {
    partner_id: job.partner_id,
    company_name: job.company_name,
    company_logo: job.company_logo,
    title: job.title,
    employment_type: job.employment_type,
    work_mode: job.work_mode,
    location: job.location,
    deadline: job.deadline,
    salary: job.salary ?? '',
    description: jobHtml(job.description, false),
    responsibilities: jobHtml(job.responsibilities, true),
    qualifications: jobHtml(job.qualifications, true),
    skills: job.skills ?? [],
    min_education: job.min_education ?? 'none',
    apply_method: job.application_email ? 'email' : 'link',
    apply_to: job.application_email ?? job.application_url ?? '',
  };
}

async function authHeaders(json = false): Promise<Record<string, string>> {
  const { data: { session } } = await supabase.auth.getSession();
  return { Authorization: `Bearer ${session?.access_token ?? ''}`, ...(json ? { 'Content-Type': 'application/json' } : {}) };
}

/** A company's logo, or its initials on a grey tile. */
function CompanyLogo({ url, name, size, C }: { url: string | null; name: string; size: string; C: ThemeColors }) {
  if (url) return <img src={url} alt="" className={`${size} object-contain rounded-[10px] flex-shrink-0`} style={{ background: '#fff' }} />;
  const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  return <span className={`${size} rounded-[10px] grid place-items-center flex-shrink-0 text-xs font-bold`} style={{ background: C.pill, color: C.muted }}>{initials}</span>;
}

/** Two or three choices drawn as a pill switch, in the page's blue. */
function Segmented<V extends string>({ value, options, onChange, label, C }: {
  value: V; options: { value: V; label: string }[]; onChange: (v: V) => void; label: string; C: ThemeColors;
}) {
  const P = palette(C);
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex justify-self-start gap-1 p-1 rounded-[14px]" style={{ background: C.input }}>
      {options.map(o => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className="h-[34px] px-3.5 rounded-[10px] text-[13px] font-semibold whitespace-nowrap"
          style={value === o.value ? { background: P.sel, color: P.onSel } : { color: C.muted }}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function JobBoardSection({ C: theme }: { C: ThemeColors }) {
  // Buttons and switches in the shared button blue, as on Partners.
  const C = useMemo(() => ({ ...theme, cta: DARK_C.cta }), [theme]);
  const P = palette(C);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [partners, setPartners] = useState<JobPartnerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [view, setView] = useState<'list' | 'editor'>('list');
  const [editing, setEditing] = useState<Job | null>(null);
  const [source, setSource] = useState<Source>('partner');
  const [form, setForm] = useState<JobForm>({ ...EMPTY });
  const [errors, setErrors] = useState<Partial<Record<JobFormField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [skillInput, setSkillInput] = useState('');
  const [skillFocus, setSkillFocus] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [logoPicker, setLogoPicker] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [menu, setMenu] = useState<{ job: Job; position: MenuPosition } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flash = (message: string) => {
    setNotice(message);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(''), 3000);
  };
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const headers = await authHeaders();
      // Partners feed the company picker and the partner's About the company in the preview.
      const [res, partnerRes] = await Promise.all([fetch('/api/partners/jobs', { headers }), fetch('/api/partners', { headers })]);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Could not load jobs.');
      setJobs(json.jobs ?? []);
      const partnerJson = await partnerRes.json().catch(() => ({}));
      if (!partnerRes.ok) throw new Error(partnerJson.error ?? 'Could not load partners.');
      setPartners(partnerJson.partners ?? []);
    } catch (e: any) {
      setError(e.message ?? 'Could not load jobs.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const set = <K extends keyof JobForm>(key: K, value: JobForm[K]) => setForm(f => ({ ...f, [key]: value }));

  function openEditor(job: Job | null) {
    setMenu(null);
    setEditing(job);
    setForm(job ? formFromJob(job) : { ...EMPTY });
    setSource(job && !job.partner_id ? 'external' : 'partner');
    setErrors({});
    setError('');
    setSkillInput('');
    setPreviewing(false);
    setLogoPicker(false);
    setView('editor');
  }

  async function save() {
    const submitted = { ...form, partner_id: source === 'partner' ? form.partner_id : null };
    const found = jobFormErrors(submitted, { partnerJob: source === 'partner', isNew: !editing });
    setErrors(found);
    if (Object.keys(found).length) {
      setError('Fill in the highlighted fields to publish.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await fetch('/api/partners/jobs', {
        method: editing ? 'PUT' : 'POST',
        headers: await authHeaders(true),
        body: JSON.stringify(editing ? { id: editing.id, ...submitted } : submitted),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Could not save the job.');
      setView('list');
      setSourceFilter('all');
      setStatusFilter('all');
      setSearch('');
      flash(editing ? 'Changes saved. Students see them now.' : 'Job published. Students can see it now.');
      await load();
    } catch (e: any) {
      setError(e.message ?? 'Could not save the job.');
    } finally {
      setSaving(false);
    }
  }

  async function setStatus(job: Job, status: 'published' | 'closed') {
    setMenu(null);
    setError('');
    try {
      const res = await fetch('/api/partners/jobs', {
        method: 'PUT',
        headers: await authHeaders(true),
        body: JSON.stringify({ id: job.id, status }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Could not update the job.');
      setJobs(list => list.map(j => (j.id === job.id ? json.job : j)));
      flash(status === 'closed' ? 'Job closed. Students no longer see it.' : 'Job reopened.');
    } catch (e: any) {
      setError(e.message ?? 'Could not update the job.');
    }
  }

  async function uploadLogo(file: File) {
    setUploading(true);
    setError('');
    try {
      const raw = await uploadToCloudinary(file, 'partners');
      set('company_logo', raw.replace('/upload/f_auto,q_auto/', '/upload/'));
    } catch (e: any) {
      setError(e.message ?? 'Logo upload failed');
    } finally {
      setUploading(false);
    }
  }

  const toast = notice && (
    <div role="status" className="fixed left-1/2 bottom-7 -translate-x-1/2 z-[80] rounded-xl px-4 py-3 text-sm font-medium"
      style={{ background: '#111', color: '#fff', boxShadow: '0 12px 30px rgba(0,0,0,0.25)' }}>
      {notice}
    </div>
  );

  if (view === 'editor') {
    const field = inputStyle(C);
    const bad = (key: JobFormField) => (errors[key] ? { ...field, border: `1px solid ${P.bad}` } : field);
    // The rich-text editor draws its own frame, so a missing entry is marked around it.
    const badBox = (key: JobFormField) => (errors[key] ? { outline: `1px solid ${P.bad}` } : undefined);
    const err = (key: JobFormField) => errors[key] && <Hint C={C} tone={P.bad}>{errors[key]}</Hint>;
    // Menus and the date field draw their own border inline, so a missing choice is marked through a class.
    const badMenu = (key: JobFormField) => (errors[key] ? '!border-[var(--job-bad)]' : '');
    const offered = partners.filter(p => p.is_active || p.id === form.partner_id);
    const query = skillInput.trim().toLowerCase();
    const has = (s: string) => form.skills.some(k => k.toLowerCase() === s.toLowerCase());
    const suggestions = SKILL_SUGGESTIONS.filter(s => !has(s) && (!query || s.toLowerCase().includes(query))).slice(0, 8);
    const canAddCustom = query.length > 0 && !has(query) && !SKILL_SUGGESTIONS.some(s => s.toLowerCase() === query);
    // Any skill can be added, not only the suggestions. Typing one that is on the list keeps the
    // list's spelling, so "power bi" is stored as "Power BI" and filters the same way.
    const addSkill = (skill: string) => {
      const trimmed = skill.trim();
      const known = SKILL_SUGGESTIONS.find(s => s.toLowerCase() === trimmed.toLowerCase());
      if (trimmed && !has(trimmed) && form.skills.length < 20) set('skills', [...form.skills, known ?? trimmed]);
      setSkillInput('');
    };
    const link = form.apply_method === 'link';
    // Logos the board already has, from earlier external jobs and from partners, so a company that
    // posts again does not need its logo uploaded again. Shared by every staff member, unlike the
    // image library, which only lists the signed-in person's own uploads.
    const knownLogos = [...new Map([
      ...jobs.filter(j => !j.partner_id && j.company_logo).map(j => [j.company_logo!, j.company_name] as const),
      ...partners.filter(p => p.logo_url).map(p => [p.logo_url!, p.name] as const),
    ]).entries()].map(([url, name]) => ({ url, name })).sort((a, b) => a.name.localeCompare(b.name));
    // Typing a company that has posted before brings its logo back when none is set yet.
    const nameChanged = (name: string) => setForm(f => {
      const earlier = !f.company_logo && jobs.find(j => !j.partner_id && j.company_logo && j.company_name.trim().toLowerCase() === name.trim().toLowerCase());
      return { ...f, company_name: name, company_logo: earlier ? earlier.company_logo : f.company_logo };
    });
    const pickLogo = (logo: { url: string; name: string }) => {
      setForm(f => ({ ...f, company_logo: logo.url, company_name: f.company_name.trim() ? f.company_name : logo.name }));
      setLogoPicker(false);
    };
    const pastCompanies = [...new Set(jobs.filter(j => !j.partner_id).map(j => j.company_name))].sort((a, b) => a.localeCompare(b));
    // The job as students will see it in its details, from what is in the form now.
    const chosen = source === 'partner' ? partners.find(p => p.id === form.partner_id) : undefined;
    const preview: Job = {
      id: editing?.id ?? 'preview', partner_id: chosen?.id ?? null,
      company_name: chosen?.name ?? (form.company_name.trim() || 'Company name'), company_logo: chosen ? null : form.company_logo,
      title: form.title.trim() || 'Job title',
      employment_type: (form.employment_type || 'full_time') as Job['employment_type'],
      work_mode: (form.work_mode || 'on_site') as Job['work_mode'],
      location: form.location.trim() || 'Location', deadline: form.deadline || todayUtc(), salary: form.salary.trim() || null,
      description: form.description, responsibilities: form.responsibilities, qualifications: form.qualifications || null,
      skills: form.skills, min_education: form.min_education === 'none' ? null : form.min_education as Job['min_education'], application_url: link ? form.apply_to.trim() || null : null, application_email: link ? null : form.apply_to.trim() || null,
      status: 'published', created_at: '',
      partner: chosen ? { name: chosen.name, logo_url: chosen.logo_url, cover_url: chosen.cover_url, description: chosen.description, website_url: chosen.website_url } : null,
    };

    return (
      <div className="max-w-3xl" style={{ ['--job-bad' as string]: P.bad }}>
        <EditorHeader C={C} back="Back to jobs" onBack={() => { setView('list'); setError(''); }} title={editing ? 'Edit job' : 'Post a job'}
          error={error} onDismissError={() => setError('')}
          actions={<>
            <button type="button" onClick={() => { setView('list'); setError(''); }} className={btnClass} style={btnStyle('sec', C)}>Cancel</button>
            <button type="button" onClick={() => setPreviewing(true)} className={btnClass} style={btnStyle('sec', C)}>
              <Eye className="w-4 h-4" weight="bold" /> Preview
            </button>
            <button type="button" onClick={save} disabled={saving} className={btnClass} style={btnStyle('pri', C)}>
              {saving && <CircleNotch className="w-4 h-4 animate-spin" />}
              {editing ? 'Save changes' : 'Publish'}
            </button>
          </>}>
          <p className="text-sm mt-1" style={{ color: C.muted }}>Students see it as soon as you publish. It leaves their list after the deadline day.</p>
        </EditorHeader>
        {previewing && createPortal(
          <JobDetails job={preview} open check="done" signedIn C={C} onRetry={() => {}} onClose={() => setPreviewing(false)} />,
          document.body,
        )}

        <Card C={C} className="mt-6">
          <Sect C={C} title="Company" first>
            <Segmented label="Company source" value={source} C={C} onChange={v => { setSource(v); setErrors({}); }}
              options={[{ value: 'partner', label: 'Partner' }, { value: 'external', label: 'External company' }]} />
            {source === 'partner' ? (
              <div>
                <Label C={C}>Partner</Label>
                <MenuSelect field searchable label="Partner" placeholder="Select partner" C={C}
                  value={(form.partner_id ?? '') as string}
                  options={offered.map(p => ({ value: p.id, label: p.name }))}
                  onChange={id => setForm(f => ({ ...f, partner_id: id, company_name: offered.find(p => p.id === id)?.name ?? '' }))}
                  className={badMenu('partner_id')} />
                {err('partner_id') || <Hint C={C}>Uses the partner logo, cover and description. Students see a Partner job label.</Hint>}
              </div>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label C={C}>Company name</Label>
                    <input value={form.company_name} onChange={e => nameChanged(e.target.value)} placeholder="Company name" list="job-board-companies"
                      className={FIELD} style={bad('company_name')} />
                    <datalist id="job-board-companies">{pastCompanies.map(name => <option key={name} value={name} />)}</datalist>
                    {err('company_name')}
                  </div>
                  <div>
                    <Label C={C}>Logo, optional</Label>
                    <div className="relative flex flex-wrap items-center gap-2">
                      <CompanyLogo url={form.company_logo} name={form.company_name || 'Logo'} size="w-11 h-11" C={C} />
                      <input ref={fileRef} type="file" accept="image/*,.svg" className="hidden"
                        onChange={e => { const file = e.target.files?.[0]; if (file) uploadLogo(file); e.target.value = ''; }} />
                      <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading} className={btnSmClass} style={btnStyle('sec', C)}>
                        {uploading ? <CircleNotch className="w-4 h-4 animate-spin" /> : <UploadSimple className="w-4 h-4" />}
                        Upload logo
                      </button>
                      {knownLogos.length > 0 && (
                        <button type="button" onClick={() => setLogoPicker(v => !v)} aria-expanded={logoPicker} className={btnSmClass} style={btnStyle('sec', C)}>
                          <ImagesSquare className="w-4 h-4" /> Saved logos
                        </button>
                      )}
                      {form.company_logo && (
                        <button type="button" aria-label="Remove logo" title="Remove logo" onClick={() => set('company_logo', null)}
                          className="w-8 h-8 grid place-items-center rounded-[10px] hover:opacity-70" style={{ color: C.muted }}>
                          <X className="w-4 h-4" weight="bold" />
                        </button>
                      )}
                      {logoPicker && (
                        <div role="listbox" aria-label="Saved logos" className="absolute z-20 left-0 top-full mt-1 w-[min(100%,360px)] max-h-72 overflow-y-auto rounded-2xl p-1.5 grid gap-0.5" style={modalStyle(C)}>
                          {knownLogos.map(logo => (
                            <button key={logo.url} type="button" role="option" aria-selected={form.company_logo === logo.url} onClick={() => pickLogo(logo)}
                              className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm hover:opacity-70"
                              style={form.company_logo === logo.url ? { background: C.pill, color: C.text } : { color: C.text }}>
                              <CompanyLogo url={logo.url} name={logo.name} size="w-8 h-8" C={C} />
                              <span className="truncate">{logo.name}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <Hint C={C}>External jobs do not create a partner. They show without the Partner job label.</Hint>
              </>
            )}
          </Sect>

          <Sect C={C} title="Role">
            <div>
              <Label C={C}>Job title</Label>
              <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="For example, Junior Data Analyst" className={FIELD} style={bad('title')} />
              {err('title')}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label C={C}>Job type</Label>
                <MenuSelect field label="Job type" placeholder="Select" C={C} value={form.employment_type}
                  options={EMPLOYMENT_TYPES.map(t => ({ value: t.value as string, label: t.label }))}
                  onChange={v => set('employment_type', v)} className={badMenu('employment_type')} />
                {err('employment_type')}
              </div>
              <div>
                <Label C={C}>Work arrangement</Label>
                <MenuSelect field label="Work arrangement" placeholder="Select" C={C} value={form.work_mode}
                  options={WORK_MODES.map(m => ({ value: m.value as string, label: m.label }))}
                  onChange={v => set('work_mode', v)} className={badMenu('work_mode')} />
                {err('work_mode')}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label C={C}>Location</Label>
                <input value={form.location} onChange={e => set('location', e.target.value)} placeholder="City and country, or Remote" className={FIELD} style={bad('location')} />
                {err('location')}
              </div>
              <div>
                <Label C={C}>Application deadline</Label>
                <DateField label="Application deadline" placeholder="Select date" utc clearable={false} min={editing ? undefined : todayUtc()}
                  value={form.deadline} onChange={v => set('deadline', v)} C={C}
                  className={errors.deadline ? '[&>div:first-child]:!border-[var(--job-bad)]' : ''} />
                {err('deadline')}
              </div>
            </div>
            <div>
              <Label C={C}>Salary, optional</Label>
              <input value={form.salary} onChange={e => set('salary', e.target.value)} placeholder="For example, GHS 6,000 to 8,000 a month" className={FIELD} style={field} />
            </div>
          </Sect>

          <Sect C={C} title="Details">
            <div>
              <Label C={C}>About the role</Label>
              <div className="rounded-xl" style={badBox('description')}>
                <RichTextEditor value={form.description} onChange={html => set('description', html)} images="off"
                  placeholder="A short summary of the role and the team" />
              </div>
              {err('description')}
            </div>
            <div>
              <Label C={C}>Responsibilities</Label>
              <div className="rounded-xl" style={badBox('responsibilities')}>
                <RichTextEditor value={form.responsibilities} onChange={html => set('responsibilities', html)} images="off"
                  placeholder="What the person will do. Use the bullet list button for a list." />
              </div>
              {err('responsibilities')}
            </div>
            <div className="sm:max-w-[50%]">
              <Label C={C}>Minimum education</Label>
              <MenuSelect field label="Minimum education" C={C} value={form.min_education}
                options={EDUCATION_LEVELS.map(l => ({ value: l.value as string, label: l.label }))}
                onChange={v => set('min_education', v)} />
            </div>
            <p className="-mt-2 text-xs" style={{ color: C.muted }}>
              Students see whether the education on their profile meets this. Write anything more specific, such as the field of study, in Qualifications.
            </p>
            <div>
              <Label C={C}>Qualifications, optional</Label>
              <RichTextEditor value={form.qualifications} onChange={html => set('qualifications', html)} images="off"
                placeholder="Degrees, experience or tools the role needs" />
            </div>
            <div className="relative">
              <Label C={C}>Skills</Label>
              <div className="flex flex-wrap items-center gap-1.5 rounded-[10px] p-2" style={field}>
                {form.skills.map(skill => (
                  <span key={skill} className="inline-flex items-center gap-1 rounded-lg py-1 pl-2.5 pr-1 text-[13px] font-medium" style={{ background: C.card, color: C.text }}>
                    {skill}
                    <button type="button" aria-label={`Remove ${skill}`} onClick={() => set('skills', form.skills.filter(s => s !== skill))}
                      className="w-5 h-5 grid place-items-center rounded-md hover:opacity-60" style={{ color: C.muted }}>
                      <X className="w-3 h-3" weight="bold" />
                    </button>
                  </span>
                ))}
                <input value={skillInput} onChange={e => setSkillInput(e.target.value)}
                  onFocus={() => setSkillFocus(true)} onBlur={() => { setSkillFocus(false); addSkill(skillInput); }}
                  onKeyDown={e => {
                    // Enter or a comma adds exactly what was typed; a suggestion is added by clicking it.
                    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addSkill(skillInput); }
                    if (e.key === 'Backspace' && !skillInput && form.skills.length) set('skills', form.skills.slice(0, -1));
                  }}
                  placeholder="Add a skill" aria-label="Add a skill"
                  className="flex-1 min-w-[140px] bg-transparent p-1 text-sm outline-none focus-visible:!outline-none" style={{ color: C.text }} />
              </div>
              {skillFocus && (suggestions.length > 0 || canAddCustom) && (
                <div role="listbox" aria-label="Skill suggestions" className="absolute z-20 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-2xl p-1.5 grid" style={modalStyle(C)}>
                  {canAddCustom && (
                    <button type="button" role="option" aria-selected={false} onMouseDown={e => { e.preventDefault(); addSkill(skillInput); }}
                      className="w-full text-left rounded-xl px-3 py-2.5 text-sm hover:opacity-70" style={{ color: C.muted }}>
                      Add &quot;{skillInput.trim()}&quot;
                    </button>
                  )}
                  {suggestions.map(s => (
                    <button key={s} type="button" role="option" aria-selected={false} onMouseDown={e => { e.preventDefault(); addSkill(s); }}
                      className="w-full text-left rounded-xl px-3 py-2.5 text-sm hover:opacity-70" style={{ color: C.text }}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
              <Hint C={C}>Type any skill and press Enter, or pick a suggestion from the list students use on their profiles.</Hint>
            </div>
          </Sect>

          <Sect C={C} title="How to apply">
            <Segmented label="Application method" value={form.apply_method} C={C}
              onChange={v => setForm(f => ({ ...f, apply_method: v, apply_to: '' }))}
              options={[{ value: 'link', label: 'Link' }, { value: 'email', label: 'Email' }]} />
            <div>
              <Label C={C}>{link ? 'Application link' : 'Application email'}</Label>
              <input value={form.apply_to} onChange={e => set('apply_to', e.target.value)} className={FIELD} style={bad('apply_to')}
                placeholder={link ? 'https://company.com/careers/junior-analyst' : 'jobs@company.com'}
                type={link ? 'url' : 'email'} inputMode={link ? 'url' : 'email'} />
              {err('apply_to') || <Hint C={C}>{link ? 'Students open this page in a new tab.' : 'Students get an email addressed to you, with the job title as the subject.'}</Hint>}
            </div>
          </Sect>
        </Card>
        {toast}
      </div>
    );
  }

  const today = todayUtc();
  const term = search.trim().toLowerCase();
  const rows = jobs.filter(job =>
    (sourceFilter === 'all' || (sourceFilter === 'partner') === !!job.partner_id)
    && (statusFilter === 'all' || jobStatusLabel(job, today).toLowerCase() === statusFilter)
    && (!term || `${job.title} ${job.partner?.name ?? job.company_name}`.toLowerCase().includes(term)));

  return (
    <div className="grid gap-4">
      <PageHeader C={C} title="Job Board" sub="Jobs and internships shown to students on the Job board."
        actions={
          <button type="button" onClick={() => openEditor(null)} className={btnClass} style={btnStyle('pri', C)}>
            <Plus className="w-4 h-4" weight="bold" /> Post a job
          </button>
        } />

      {error && (
        <div role="alert" className="rounded-2xl px-4 py-3 text-sm flex items-center gap-3" style={{ background: C.errorBg, color: C.errorText, border: `1px solid ${C.errorBorder}` }}>
          <XCircle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MenuSelect label="Source" value={sourceFilter} C={C} onChange={setSourceFilter}
            options={[{ value: 'all', label: 'All sources' }, { value: 'partner', label: 'Partner' }, { value: 'external', label: 'External' }]} />
          <MenuSelect label="Status" value={statusFilter} C={C} onChange={setStatusFilter}
            options={[{ value: 'all', label: 'All statuses' }, { value: 'published', label: 'Published' }, { value: 'expired', label: 'Expired' }, { value: 'closed', label: 'Closed' }]} />
        </div>
        <label className="flex w-full items-center gap-2 rounded-xl border px-3 py-2 sm:w-72" style={{ background: C.card, borderColor: C.cardBorder }}>
          <MagnifyingGlass className="h-4 w-4 flex-shrink-0" style={{ color: C.faint }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by title or company" aria-label="Search jobs"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:!outline-none" style={{ color: C.text }} />
        </label>
      </div>

      <Card C={C} className="overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center"><CircleNotch className="w-6 h-6 animate-spin" style={{ color: C.muted }} /></div>
        ) : !rows.length ? (
          <div className="py-16 text-center">
            <Signpost className="w-8 h-8 mx-auto mb-3" style={{ color: C.faint }} />
            <p className="text-sm font-semibold" style={{ color: C.text }}>{jobs.length ? 'No jobs match these filters' : 'No jobs yet'}</p>
            {!jobs.length && <p className="text-sm mt-1" style={{ color: C.muted }}>Post a job and students will see it on the Job board.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr>{['Job', 'Source', 'Type', 'Deadline', 'Status', ''].map((h, i) => <th key={i} className="text-left px-4 py-3 text-xs font-semibold whitespace-nowrap" style={{ color: C.faint }}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map(job => {
                  const status = jobStatusLabel(job, today);
                  const company = job.partner?.name ?? job.company_name;
                  return (
                    <tr key={job.id} onClick={() => openEditor(job)} className="cursor-pointer" style={{ borderTop: `1px solid ${C.divider}` }}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <CompanyLogo url={job.partner?.logo_url ?? job.company_logo} name={company} size="w-9 h-9" C={C} />
                          <div className="min-w-0">
                            <p className="font-semibold truncate" style={{ color: C.text }}>{job.title}</p>
                            <p className="text-xs truncate max-w-[360px]" style={{ color: C.muted }}>{company}, {job.location}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3" style={{ color: C.text }}>{job.partner_id ? 'Partner' : 'External'}</td>
                      <td className="px-4 py-3 whitespace-nowrap" style={{ color: C.text }}>{employmentTypeLabel(job.employment_type)}</td>
                      <td className="px-4 py-3 whitespace-nowrap" style={{ color: C.text }}>{formatDateKey(job.deadline)}</td>
                      <td className="px-4 py-3">
                        <Pill tone={status === 'Published' ? 'good' : status === 'Expired' ? 'warn' : 'mute'} dot={status === 'Published'} C={C}>{status}</Pill>
                      </td>
                      <td className="pl-2 pr-5 py-3 text-right">
                        <button type="button" aria-label={`Actions for ${job.title}`}
                          onClick={e => { e.stopPropagation(); setMenu(menu?.job.id === job.id ? null : { job, position: menuPosition(e.currentTarget, 150) }); }}
                          className="w-8 h-8 rounded-[10px] inline-grid place-items-center"
                          style={menu?.job.id === job.id ? { background: C.text, color: C.card } : { color: C.muted }}>
                          <DotsThree className="w-5 h-5" weight="bold" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {menu && (
        <FloatingMenu position={menu.position} label="job actions" onClose={() => setMenu(null)} C={C}
          items={[
            { label: 'Edit', sub: 'Details, deadline and how to apply', icon: PencilSimple, onClick: () => openEditor(menu.job) },
            menu.job.status === 'closed'
              ? { label: 'Reopen', sub: 'Show it to students again', icon: ArrowCounterClockwise, onClick: () => setStatus(menu.job, 'published') }
              : { label: 'Close', sub: 'Remove it from the students list now', icon: XCircle, danger: true, onClick: () => setStatus(menu.job, 'closed') },
          ]} />
      )}
      {toast}
    </div>
  );
}
