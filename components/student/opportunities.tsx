'use client';

// Opportunities: jobs and internships staff post under Partners > Jobs. Students browse them and
// apply on the employer's own site or by email; nothing about an application is recorded.
// The list only holds open jobs (app/api/opportunities). Details recheck the job when they open,
// so a job closed since the list loaded says so instead of offering Apply.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import {
  ArrowRight, ArrowUpRight, Info, Briefcase, Buildings, CalendarBlank, Certificate, Check, CheckCircle, Circle, CircleDashed, EnvelopeSimple,
  GraduationCap, House, MagnifyingGlass, MapPin, MonitorPlay, Path, PresentationChart, Question, SealCheck, Signpost, Sparkle, UserCircle,
  UserCirclePlus, X,
} from '@phosphor-icons/react';
import { supabase } from '@/lib/supabase';
import { signInHref } from '@/lib/auth-redirect';
import { sanitizeRichText } from '@/lib/sanitize';
import { LIGHT_C } from '@/lib/theme';
import {
  EMPLOYMENT_TYPES, WORK_MODES, educationLevelLabel, employmentTypeLabel, hasText, jobHtml, linkHost, todayUtc, workModeLabel, type Job,
} from '@/lib/opportunities';
import type { EducationMatch, JobMatch, MatchKind, SkillMatch } from '@/lib/job-match';
import { MenuSelect } from '@/components/MenuSelect';
import { formatDateKey } from '@/components/DatePicker';
import { DISPLAY_FONT } from '@/components/dashboard/subscriptions/ui';

type C = typeof LIGHT_C;

const LIGHT_TINTS = [['#1D6FD8', '#E8F1FF'], ['#15803D', '#E7F7EE'], ['#B45309', '#FDF3E3'], ['#0F766E', '#E2F5F3'], ['#BE123C', '#FDECEF']];
const DARK_TINTS = [['#7DB5FF', 'rgba(62,147,255,0.16)'], ['#4ADE80', 'rgba(22,163,74,0.16)'], ['#F5B454', 'rgba(245,180,84,0.16)'], ['#5EEAD4', 'rgba(20,184,166,0.16)'], ['#FDA4AF', 'rgba(244,63,94,0.16)']];

const companyOf = (job: Job) => job.partner?.name ?? job.company_name;
const logoOf = (job: Job) => job.partner?.logo_url ?? job.company_logo;

/** A partner's website, only when it is an http or https link. */
function safeWebsite(url: string | null | undefined) {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Where Apply goes, as a link the browser opens itself. */
function applyTarget(job: Job) {
  if (job.application_email) {
    return {
      href: `mailto:${job.application_email}?subject=${encodeURIComponent(`Application: ${job.title}`)}`,
      email: true,
      note: `Starts an email to ${job.application_email}`,
    };
  }
  const url = job.application_url ?? '';
  return { href: url, email: false, note: `Opens ${linkHost(url)} in a new tab` };
}

function Logo({ job, size, C, ring }: { job: Job; size: number; C: C; ring?: string }) {
  const isLight = C.page === LIGHT_C.page;
  const name = companyOf(job);
  const url = logoOf(job);
  const style: CSSProperties = { width: size, height: size, borderRadius: size >= 56 ? 14 : 12, flexShrink: 0, boxShadow: ring ? `0 0 0 4px ${ring}` : undefined };
  if (url) return <img src={url} alt="" className="object-contain" style={{ ...style, background: '#fff' }} />;
  const tints = isLight ? LIGHT_TINTS : DARK_TINTS;
  const [fg, bg] = tints[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % tints.length];
  const initials = name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  // Over a cover photo the dark tints are see-through, so they sit on the panel colour.
  const background = ring ? `linear-gradient(${bg}, ${bg}), ${ring}` : bg;
  return <span className="grid place-items-center font-bold" style={{ ...style, background, color: fg, fontSize: size >= 56 ? 17 : 14 }}>{initials}</span>;
}

function PartnerLabel({ C }: { C: C }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold leading-5 whitespace-nowrap" style={{ background: C.pill, color: C.muted }}>
      <SealCheck className="w-3.5 h-3.5" weight="bold" />
      Partner job
    </span>
  );
}

const secondary = (C: C): CSSProperties => ({ background: C.card, color: C.text, boxShadow: `inset 0 0 0 1px ${C.divider}` });
const PRIMARY: CSSProperties = { background: '#3E93FF', color: '#fff' };

export function OpportunitiesSection({ C }: { C: C }) {
  const isLight = C.page === LIGHT_C.page;
  const [jobs, setJobs] = useState<Job[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [anyOpen, setAnyOpen] = useState(true);
  const [type, setType] = useState('all');
  const [mode, setMode] = useState('all');
  const [location, setLocation] = useState('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [retry, setRetry] = useState(0);
  // Apply waits for the recheck: the list may be older than a close or a changed link.
  const [detail, setDetail] = useState<{ job: Job; open: boolean; check: Check; signedIn: boolean; match?: JobMatch | null } | null>(null);
  // From the list: lets details opened by a signed-in student show the match being worked out.
  const [signedIn, setSignedIn] = useState(false);
  // Bumped by every new search, so a Show more that answers after the filters changed is dropped.
  const listRun = useRef(0);

  // Search waits for a pause in typing.
  useEffect(() => {
    const t = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const filtered = type !== 'all' || mode !== 'all' || location !== 'all' || !!query;

  async function fetchPage(n: number) {
    const params = new URLSearchParams({ page: String(n) });
    if (type !== 'all') params.set('type', type);
    if (mode !== 'all') params.set('mode', mode);
    if (location !== 'all') params.set('location', location);
    if (query) params.set('q', query);
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`/api/opportunities?${params}`, {
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'Could not load jobs.');
    setSignedIn(!!json.signedIn);
    return json as { jobs: Job[]; hasMore: boolean; locations: string[] };
  }

  useEffect(() => {
    let cancelled = false;
    listRun.current += 1;
    setLoading(true);
    setError('');
    fetchPage(0)
      .then(json => {
        if (cancelled) return;
        setJobs(json.jobs);
        setHasMore(json.hasMore);
        setLocations(json.locations);
        setPage(0);
        if (!filtered) setAnyOpen(json.jobs.length > 0);
      })
      .catch(e => { if (!cancelled) setError(e?.message || 'Could not load jobs.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, mode, location, query, retry]);

  async function showMore() {
    const run = listRun.current;
    setLoadingMore(true);
    try {
      const json = await fetchPage(page + 1);
      if (run !== listRun.current) return;
      setJobs(list => [...list, ...json.jobs]);
      setHasMore(json.hasMore);
      setPage(page + 1);
    } catch (e: any) {
      if (run === listRun.current) setError(e?.message || 'Could not load jobs.');
    } finally {
      setLoadingMore(false);
    }
  }

  async function fetchJob(id: string) {
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`/api/opportunities?id=${encodeURIComponent(id)}`, {
      headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
    });
    return { res, json: await res.json().catch(() => ({})) };
  }

  async function openDetail(job: Job) {
    setDetail({ job, open: true, check: 'checking', signedIn });
    const failed = () => setDetail(d => (d?.job.id === job.id ? { ...d, check: 'failed' } : d));
    try {
      const { res, json } = await fetchJob(job.id);
      if (res.status === 404) setDetail(d => (d?.job.id === job.id ? { ...d, open: false, check: 'done' } : d));
      else if (res.ok) setDetail(d => (d?.job.id === job.id ? { job: json.job, open: json.open, check: 'done', signedIn: !!json.signedIn, match: json.match ?? null } : d));
      else failed();
    } catch {
      failed();
    }
  }

  // "Sign in to apply" returns the person here with ?job=<id>, through sign-up and onboarding too
  // (lib/auth-redirect): open that job, and drop the parameter so a reload does not reopen it.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('job');
    if (!id) return;
    params.delete('job');
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}${window.location.hash}`);
    fetchJob(id)
      .then(({ res, json }) => { if (res.ok) setDetail({ job: json.job, open: json.open, check: 'done', signedIn: !!json.signedIn, match: json.match ?? null }); })
      .catch(() => { /* the list is still there to pick the job from */ });
  }, []);

  const clearFilters = () => { setType('all'); setMode('all'); setLocation('all'); setSearch(''); setQuery(''); };
  const fieldStyle = {
    background: C.card,
    ['--opp-line' as string]: C.cardBorder,
    ['--opp-focus' as string]: isLight ? '#b6bcc6' : 'rgba(255,255,255,0.28)',
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <MenuSelect label="Job type" value={type} C={C} onChange={setType}
            options={[{ value: 'all', label: 'All job types', icon: Briefcase }, ...EMPLOYMENT_TYPES.map(t => ({ value: t.value as string, label: t.label, icon: Briefcase }))]} />
          <MenuSelect label="Work arrangement" value={mode} C={C} onChange={setMode}
            options={[{ value: 'all', label: 'Any arrangement', icon: House }, ...WORK_MODES.map(m => ({ value: m.value as string, label: m.label, icon: House }))]} />
          <MenuSelect label="Location" value={location} C={C} onChange={setLocation}
            options={[{ value: 'all', label: 'All locations', icon: MapPin }, ...locations.map(l => ({ value: l, label: l, icon: MapPin }))]} />
          {filtered && (
            <button type="button" onClick={clearFilters} className="px-1.5 py-2 text-sm font-semibold hover:opacity-70" style={{ color: C.muted }}>Clear filters</button>
          )}
        </div>
        <label className="flex w-full items-center gap-2 rounded-xl border border-[var(--opp-line)] px-3 py-2 transition-colors focus-within:border-[var(--opp-focus)] sm:w-72"
          style={fieldStyle}>
          <MagnifyingGlass className="h-4 w-4 flex-shrink-0" style={{ color: C.faint }} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by role, company or skill"
            aria-label="Search jobs" className="min-w-0 flex-1 bg-transparent text-sm outline-none focus-visible:!outline-none" style={{ color: C.text }} />
        </label>
      </div>

      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3" aria-busy="true" aria-label="Loading jobs">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="rounded-2xl p-5 flex flex-col gap-3" style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
              <div className="w-11 h-11 rounded-xl animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              <div className="h-4 w-[70%] rounded-md animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              <div className="h-3 w-[45%] rounded-md animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              <div className="h-3 w-[85%] rounded-md animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              <div className="flex gap-1.5">
                <div className="h-[22px] w-12 rounded-lg animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
                <div className="h-[22px] w-14 rounded-lg animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              </div>
              <div className="mt-2 flex items-center justify-between">
                <div className="h-3 w-[40%] rounded-md animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
                <div className="h-9 w-[72px] rounded-[10px] animate-pulse motion-reduce:animate-none" style={{ background: C.skeleton }} />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="py-14 text-center">
          <p className="mb-3.5 text-sm" style={{ color: C.muted }}>{error} Check your connection and try again.</p>
          <button type="button" onClick={() => setRetry(r => r + 1)} className="h-10 px-4 rounded-xl text-sm font-semibold" style={secondary(C)}>Try again</button>
        </div>
      ) : !anyOpen && !filtered ? (
        <div className="rounded-2xl px-5 py-16 text-center" style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
          <Signpost className="w-9 h-9 mx-auto" style={{ color: C.faint }} />
          <p className="mt-3 mb-1 text-base font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>No jobs yet</p>
          <p className="text-sm" style={{ color: C.muted }}>New jobs and internships will appear here when they are posted.</p>
        </div>
      ) : !jobs.length ? (
        <div className="py-14 text-center">
          <p className="mb-3.5 text-sm" style={{ color: C.muted }}>No jobs match these filters.</p>
          <button type="button" onClick={clearFilters} className="h-10 px-4 rounded-xl text-sm font-semibold" style={secondary(C)}>Clear filters</button>
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {jobs.map(job => <JobCard key={job.id} job={job} C={C} onOpen={() => openDetail(job)} />)}
          </div>
          {hasMore && (
            <div className="flex justify-center">
              <button type="button" onClick={showMore} disabled={loadingMore} className="h-10 px-5 rounded-xl text-sm font-semibold disabled:opacity-60" style={secondary(C)}>
                {loadingMore ? 'Loading' : 'Show more'}
              </button>
            </div>
          )}
        </>
      )}

      {detail && typeof document !== 'undefined' && createPortal(
        <JobDetails job={detail.job} open={detail.open} check={detail.check} signedIn={detail.signedIn} match={detail.match} C={C} onRetry={() => openDetail(detail.job)} onClose={() => setDetail(null)} />,
        document.body,
      )}
    </div>
  );
}

function JobCard({ job, C, onOpen }: { job: Job; C: C; onOpen: () => void }) {
  return (
    <article className="rounded-2xl p-5 flex flex-col gap-3.5 transition-transform duration-200 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      style={{ background: C.card, border: `1px solid ${C.cardBorder}` }}>
      <div className="flex items-start justify-between gap-3">
        <Logo job={job} size={44} C={C} />
        {job.partner && <PartnerLabel C={C} />}
      </div>
      <div>
        <h2 className="text-[17px] leading-6 font-bold" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>{job.title}</h2>
        <p className="mt-0.5 text-sm" style={{ color: C.muted }}>{companyOf(job)}</p>
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[13px]" style={{ color: C.muted }}>
        {/* Two-tone, like the meta icons on the course and path cards. */}
        <span className="inline-flex items-center gap-1.5"><MapPin weight="duotone" className="w-4 h-4" />{job.location}</span>
        <span className="inline-flex items-center gap-1.5"><House weight="duotone" className="w-4 h-4" />{workModeLabel(job.work_mode)}</span>
        <span className="inline-flex items-center gap-1.5"><Briefcase weight="duotone" className="w-4 h-4" />{employmentTypeLabel(job.employment_type)}</span>
      </div>
      {job.skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {job.skills.map(skill => (
            <span key={skill} className="rounded-lg px-2 py-0.5 text-xs font-medium" style={{ background: C.pill, color: C.text }}>{skill}</span>
          ))}
        </div>
      )}
      <div className="mt-auto pt-3.5 flex items-center justify-between gap-3" style={{ borderTop: `1px solid ${C.divider}` }}>
        <Closes deadline={job.deadline} C={C} />
        {/* Apply lives in the details, which first check the job is still open. */}
        <button type="button" onClick={onOpen} className="shrink-0 h-9 px-4 rounded-[10px] text-[13px] font-semibold hover:opacity-90" style={PRIMARY}>Apply</button>
      </div>
    </article>
  );
}

/** When applications close: the date, or how soon in the last week, in the warning colour. */
function Closes({ deadline, C }: { deadline: string; C: C }) {
  const days = Math.round((Date.parse(deadline) - Date.parse(todayUtc())) / 86_400_000);
  const soon = days <= 7;
  const text = days <= 0 ? 'Closes today' : days === 1 ? 'Closes tomorrow' : soon ? `Closes in ${days} days` : `Closes ${formatDateKey(deadline)}`;
  const tone = soon ? (C.page === LIGHT_C.page ? '#B45309' : '#F5B454') : C.muted;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-medium" style={{ color: tone }}>
      <CalendarBlank className="w-4 h-4" weight="duotone" />{text}
    </span>
  );
}

/** Rich text from the job editor, or the plain lines older jobs hold. */
function RichText({ value, list, C }: { value: string | null; list: boolean; C: C }) {
  return <div className="rich-preview text-sm leading-[22px]" style={{ color: C.text, overflowWrap: 'anywhere' }}
    dangerouslySetInnerHTML={{ __html: sanitizeRichText(jobHtml(value, list)) }} />;
}

export type Check = 'checking' | 'done' | 'failed';

export function JobDetails({ job, open, check, signedIn, match, C, onRetry, onClose }: {
  job: Job; open: boolean; check: Check; signedIn: boolean; match?: JobMatch | null; C: C; onRetry: () => void; onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); }, []);
  const apply = applyTarget(job);
  const website = safeWebsite(job.partner?.website_url);
  // A remote job's location is often just "Remote": show it once.
  const facts = [...new Set([employmentTypeLabel(job.employment_type), workModeLabel(job.work_mode), job.location, ...(job.salary ? [job.salary] : [])])];
  const light = C.page === LIGHT_C.page;
  // Outlined, no fill: the theme's own divider is too faint to read as a pill edge.
  const pillEdge = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.18)';
  const heading = 'mb-2 text-base font-bold';
  const headingStyle = { color: C.text, fontFamily: DISPLAY_FONT };
  const warn = C.page === LIGHT_C.page ? { color: '#B45309', background: 'rgba(217,119,6,0.12)' } : { color: '#F5B454', background: 'rgba(245,180,84,0.14)' };

  return (
    <div className="fixed inset-0 z-[90]">
      <button type="button" aria-label="Close details" onClick={onClose} className="absolute inset-0 cursor-default" style={{ background: 'rgba(0,0,0,0.4)' }} />
      <aside role="dialog" aria-modal="true" aria-label={job.title} onKeyDown={e => { if (e.key === 'Escape') onClose(); }}
        className="absolute inset-y-0 right-0 flex w-full max-w-[540px] flex-col" style={{ background: C.card, boxShadow: '-16px 0 40px rgba(0,0,0,0.18)' }}>
        <div className="flex-1 overflow-y-auto px-7 py-6">
          <div className="flex items-start justify-between gap-3">
            <Logo job={job} size={56} C={C} />
            <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-[10px] grid place-items-center" style={{ background: C.pill, color: C.text }}>
              <X className="w-4 h-4" weight="bold" />
            </button>
          </div>
          {!open && (
            <div role="status" className="mt-4 rounded-xl px-3.5 py-3 text-sm" style={warn}>
              This opportunity is closed. Applications ended on {formatDateKey(job.deadline)}.
            </div>
          )}
          <h2 className="mt-4 text-[22px] leading-7 font-bold" style={headingStyle}>{job.title}</h2>
          <p className="text-[15px]" style={{ color: C.muted }}>{companyOf(job)}</p>
          {job.partner && <div className="mt-2.5"><PartnerLabel C={C} /></div>}

          <ul className="mt-5 flex flex-wrap gap-2" aria-label="About this job">
            {facts.map(fact => (
              <li key={fact} className="inline-flex items-center gap-1.5 rounded-full py-1.5 pl-2.5 pr-3 text-[13px] font-semibold" style={{ border: `1px solid ${pillEdge}`, color: C.text }}>
                <Check className="w-3.5 h-3.5" weight="bold" />{fact}
              </li>
            ))}
          </ul>
          {open && <div className="mt-3"><Closes deadline={job.deadline} C={C} /></div>}
          {/* One card throughout, so it can move from analyzing to the result. */}
          {match || (check === 'checking' && signedIn && job.skills.length > 0) ? <MatchCard match={match ?? undefined} C={C} />
            : check === 'done' && !signedIn && open && job.skills.length > 0 && <MatchCard visitorJobId={job.id} C={C} />}

          <h3 className={`mt-6 ${heading}`} style={headingStyle}>About the role</h3>
          <RichText value={job.description} list={false} C={C} />

          {hasText(job.responsibilities) && <>
            <h3 className={`mt-6 ${heading}`} style={headingStyle}>Responsibilities</h3>
            <RichText value={job.responsibilities} list C={C} />
          </>}

          {hasText(job.qualifications) && <>
            <h3 className={`mt-6 ${heading}`} style={headingStyle}>Qualifications</h3>
            <RichText value={job.qualifications} list C={C} />
          </>}

          {/* The match lists the same skills, each with what shows it. */}
          {job.skills.length > 0 && !match && <>
            <h3 className={`mt-6 ${heading}`} style={headingStyle}>Skills</h3>
            <div className="flex flex-wrap gap-1.5">
              {job.skills.map(skill => (
                <span key={skill} className="rounded-lg px-2.5 py-1 text-[13px] font-medium" style={{ background: C.pill, color: C.text }}>{skill}</span>
              ))}
            </div>
          </>}

          {job.partner && <>
            <h3 className={`mt-7 ${heading}`} style={headingStyle}>About the company</h3>
            {/* Square, on the card colour, lifted by a shadow rather than a grey fill. */}
            <section className="overflow-hidden" style={{ background: C.card, boxShadow: light ? '0 1px 3px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.08)' : '0 1px 3px rgba(0,0,0,0.5), 0 8px 24px rgba(0,0,0,0.45)' }}>
              {job.partner.cover_url && <img src={job.partner.cover_url} alt={`${job.partner.name} cover`} className="h-[132px] w-full object-cover" />}
              <div className={`px-[18px] pb-[18px] ${job.partner.cover_url ? '' : 'pt-[18px]'}`}>
                <div className={job.partner.cover_url ? 'relative -mt-[30px]' : ''}><Logo job={job} size={60} C={C} ring={C.card} /></div>
                <p className="mt-2.5 mb-1 text-base font-bold" style={headingStyle}>{job.partner.name}</p>
                {job.partner.description && <p className="text-sm leading-[22px]" style={{ color: C.muted }}>{job.partner.description}</p>}
                {website && (
                  <a href={website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex h-[34px] items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold hover:opacity-80"
                    style={{ background: C.pill, color: C.text }}>
                    Visit {linkHost(website)} <ArrowUpRight className="w-3.5 h-3.5" weight="bold" />
                  </a>
                )}
              </div>
            </section>
          </>}
        </div>

        <div className="px-7 pt-4 pb-5" style={{ borderTop: `1px solid ${C.divider}` }}>
          {check === 'checking' ? (
            <button type="button" disabled className="h-11 w-full rounded-xl text-[15px] font-semibold opacity-60" style={PRIMARY}>Checking this job</button>
          ) : check === 'failed' ? <>
            <button type="button" onClick={onRetry} className="h-11 w-full rounded-xl text-[15px] font-semibold hover:opacity-90" style={PRIMARY}>Try again</button>
            <p className="mt-2 text-center text-xs" style={{ color: C.muted }}>We could not check that this job is still open.</p>
          </> : open && !signedIn ? <>
            {/* Sign in or sign up, then straight back to this job on the student Job board. */}
            <Link href={signInHref(`/student?job=${job.id}#job-board`)} className="flex h-11 w-full items-center justify-center rounded-xl text-[15px] font-semibold hover:opacity-90" style={PRIMARY}>
              Sign in to apply
            </Link>
            <p className="mt-2 text-center text-xs" style={{ color: C.muted }}>Create a free account or sign in to see how to apply.</p>
          </> : open ? <>
            <a href={apply.href} target={apply.email ? undefined : '_blank'} rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-[15px] font-semibold hover:opacity-90" style={PRIMARY}>
              {apply.email ? 'Apply by email' : 'Apply on the company site'}
              {apply.email ? <EnvelopeSimple className="w-4 h-4" weight="bold" /> : <ArrowUpRight className="w-4 h-4" weight="bold" />}
            </a>
            <p className="mt-2 text-center text-xs" style={{ color: C.muted }}>{apply.note}</p>
          </> : (
            <button type="button" onClick={onClose} className="h-11 w-full rounded-xl text-[15px] font-semibold" style={{ background: C.pill, color: C.text }}>Back to job board</button>
          )}
        </div>
      </aside>
    </div>
  );
}

// How you match: the student's level on this job, opened into a row per skill with what shows it
// (lib/job-match). While the match is worked out the card says so, with the marker sweeping the
// bar; then the marker slides to the level and the bar fills. A visitor gets the card asking them
// to sign in.
const GOLD = '#D08C24';
const LEVELS = {
  strong: { step: 3 },
  medium: { step: 2 },
  low: { step: 1 },
} as const;

/** "Your learning and profile show 6 of the 8 skills this job asks for." */
function countNote(match: JobMatch) {
  const total = match.skills.length;
  const shown = match.skills.filter(r => r.shown).length;
  if (total === 1) return shown ? 'Your learning and profile show the skill this job asks for.' : 'Your learning and profile do not show the skill this job asks for yet.';
  if (!shown) return `Your learning and profile do not show any of the ${total} skills this job asks for yet.`;
  return `Your learning and profile show ${shown} of the ${total} skills this job asks for.`;
}
const KIND_ICON: Record<MatchKind, typeof Certificate> = {
  certification: Certificate, virtual_experience: Briefcase, learning_path: Path, course: MonitorPlay,
  project: PresentationChart, work: Buildings, profile: UserCircle,
};
/** The profile's Experience tab, where skills and education are added. */
const PROFILE_HREF = '/settings?tab=experience';
/** Long enough to read "Analyzing" even when the answer is already in. */
const ANALYZING_MS = 1200;
const SWEEP_CSS = `@keyframes job-match-sweep { 0%, 100% { left: 8%; } 50% { left: 92%; } }
@media (prefers-reduced-motion: reduce) { .job-match-sweep { animation: none !important; left: 50% !important; } .job-match-move { transition: none !important; } }`;

function MatchCard({ match, visitorJobId, C }: { match?: JobMatch; visitorJobId?: string; C: C }) {
  const [showing, setShowing] = useState(false);
  const [waited, setWaited] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => { const t = setTimeout(() => setWaited(true), ANALYZING_MS); return () => clearTimeout(t); }, []);
  const result = match && waited ? match : null;
  // The marker starts at the left and moves once the result is drawn, so the move is seen.
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => setSettled(true), 40);
    return () => clearTimeout(t);
  }, [result]);

  const light = C.page === LIGHT_C.page;
  const edge = light ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.18)';
  const neutral = light ? '#56687A' : '#8FA3B8';
  const level = result?.level ? LEVELS[result.level] : null;
  // A job with education but no skills: no level to show, only the education row.
  const educationOnly = !!result && !result.level;
  const analyzing = !visitorJobId && !result;
  // Strong in green, medium in the shared blue; low stays neutral so it does not read as a fail.
  const tone = result?.level === 'strong' ? (light ? '#00A855' : '#4ADE80') : result?.level === 'medium' ? '#3E93FF' : neutral;
  const filled = settled && level ? level.step : 0;
  const action = 'inline-flex h-[42px] flex-none items-center gap-2 rounded-xl px-4 text-sm font-semibold hover:opacity-80';

  return (
    <section className="mt-6 rounded-xl px-[18px] pt-[18px] pb-4" style={{ border: `1px solid ${edge}` }} aria-label="How you match" aria-busy={analyzing}>
      <style>{SWEEP_CSS}</style>
      <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: C.text }}>
        <span className="h-[18px] w-[18px] flex-none rounded-[3px]" style={{ background: 'linear-gradient(135deg, #F2BC55 0%, #E3A33B 45%, #B8731A 100%)' }} />
        How you match
        {!visitorJobId && !educationOnly && (
          <span className="relative ml-auto flex w-24 flex-none items-center gap-[3px]" role="img" aria-label={result ? `Match ${result.level}` : 'Analyzing'}>
            {[1, 2, 3].map(i => (
              <span key={i} className={`job-match-move h-2 flex-1 ${i === 1 ? 'rounded-l' : i === 3 ? 'rounded-r' : ''}`}
                style={{ background: i <= filled ? tone : C.pill, transition: `background-color 250ms ease ${(i - 1) * 180}ms` }} />
            ))}
            <span className={`absolute top-1/2 grid h-[26px] w-[26px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full ${analyzing ? 'job-match-sweep' : 'job-match-move'}`}
              style={{
                background: result ? tone : neutral,
                border: `2px solid ${C.card}`,
                ...(analyzing
                  ? { animation: 'job-match-sweep 1.4s ease-in-out infinite' }
                  : { left: `${settled && level ? [17, 50, 83][level.step - 1] : 8}%`, transition: 'left 700ms cubic-bezier(0.22, 1, 0.36, 1), background-color 250ms ease' }),
              }}>
              <Sparkle className="h-3.5 w-3.5" weight="fill" color="#fff" />
            </span>
          </span>
        )}
      </div>
      <h3 className="mt-2 text-xl font-black leading-tight" style={{ color: C.text, fontFamily: DISPLAY_FONT }}>
        {level ? <>Your skills match is <span style={{ color: tone }}>{result!.level}</span>, review match details</>
          : educationOnly ? 'Check the education this job asks for'
            : analyzing ? 'Analyzing your learning progress' : 'See how your learning matches this job'}
      </h3>
      {!educationOnly && (
        <p className="mt-1.5 text-sm" style={{ color: C.muted }}>
          {result ? countNote(result)
            : analyzing ? 'Checking your courses, experiences and certificates against the skills this job asks for.'
              : 'Sign in to see which of these skills your courses and certificates already show.'}
        </p>
      )}
      {result?.profileEmpty && (
        <p className="mt-3 flex items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px]" style={{ background: C.pill, color: C.text }}>
          <UserCirclePlus className="h-5 w-5 flex-none" weight="duotone" />
          <span>Add your experience, skills and projects to your profile for a fuller match.{' '}
            <a href={PROFILE_HREF} className="font-bold underline">Update your profile</a>
          </span>
        </p>
      )}
      {!analyzing && !educationOnly && (
        <div className="mt-3.5 flex gap-2">
          {result ? (
            <button type="button" onClick={() => setShowing(v => !v)} aria-expanded={showing} className={action} style={{ border: `1px solid ${edge}`, color: C.text }}>
              <Sparkle className="h-4 w-4" weight="fill" color={GOLD} />{showing ? 'Hide match details' : 'Show match details'}
            </button>
          ) : (
            <Link href={signInHref(`/student?job=${visitorJobId}#job-board`)} className={action} style={{ border: `1px solid ${edge}`, color: C.text }}>
              <Sparkle className="h-4 w-4" weight="fill" color={GOLD} />Sign in to see your match
            </Link>
          )}
        </div>
      )}
      {result && (
        // The match is a guide, never a bar to clear: students should apply whatever it says.
        <p className="mt-3 flex items-start gap-1.5 text-xs leading-[18px]" style={{ color: C.muted }}>
          <Info className="mt-px h-3.5 w-3.5 flex-none" weight="bold" />
          <span>This match uses your learning on this platform and what you have added to your profile, not your full experience. Whatever your match, you can still apply.</span>
        </p>
      )}
      {result && (showing || educationOnly) && (
        <div className="mt-3" style={{ borderTop: `1px solid ${C.divider}` }}>
          {result.education && <>
            <p className="mt-3.5 text-xs font-bold" style={{ color: C.muted }}>Education level</p>
            <EducationRow education={result.education} edge={edge} C={C} />
            {!educationOnly && <p className="mt-3.5 text-xs font-bold" style={{ color: C.muted }}>Skills</p>}
          </>}
          {!educationOnly && <ul>{result.skills.map((row, i) => <SkillRow key={row.skill} row={row} first={i === 0} edge={edge} C={C} />)}</ul>}
        </div>
      )}
    </section>
  );
}

/** Says plainly whether the education meets the employer's requirement; applying is still the student's call. */
function EducationRow({ education, edge, C }: { education: EducationMatch; edge: string; C: C }) {
  const { status, entry, inProgress } = education;
  const StateIcon = status === 'met' ? CheckCircle : status === 'studying' ? CircleDashed : status === 'unclear' ? Question : Circle;
  const has = (status === 'studying' || inProgress) ? `You are studying for ${entry}.` : `You have ${entry}.`;
  const detail = status === 'met' ? `Meets this. ${has}`
    : status === 'studying' ? `Meets this when you finish. ${has}`
      : status === 'below' ? `Does not meet this. ${has}`
        : status === 'unclear' ? 'We could not tell whether you meet the education requirement. Check the Qualifications section for details.'
          : 'No education on your profile yet.';
  return (
    <div className="flex items-start gap-3 py-3">
      <StateIcon className="mt-px h-[22px] w-[22px] flex-none" weight={status === 'met' ? 'fill' : 'regular'} color={status === 'met' ? C.green : C.faint} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold" style={{ color: C.text }}>{educationLevelLabel(education.required)} asked for</p>
        <div className="mt-0.5 flex items-start gap-1.5 text-[13px]" style={{ color: C.muted }}>
          <GraduationCap className="mt-[3px] h-3.5 w-3.5 flex-none" weight="duotone" /><span>{detail}</span>
        </div>
        {status === 'missing' && <ProfileLink edge={edge} C={C}>Add your education to your profile</ProfileLink>}
      </div>
    </div>
  );
}

function ProfileLink({ children, edge, C }: { children: string; edge: string; C: C }) {
  return (
    <a href={PROFILE_HREF} className="mt-1 inline-block text-xs font-semibold hover:opacity-80" style={{ color: C.muted, borderBottom: `1px dashed ${edge}` }}>
      {children}
    </a>
  );
}

function Evidence({ shown, edge, C }: { shown: NonNullable<SkillMatch['shown']>; edge: string; C: C }) {
  const link = { color: C.text, borderBottom: `1px solid ${edge}` };
  const title = shown.href
    ? <a href={shown.href} className="font-semibold" style={link} {...(shown.href.startsWith('https://') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{shown.title}</a>
    : <span className="font-semibold" style={{ color: C.text }}>{shown.title}</span>;
  if (shown.kind === 'profile') return <span>Listed on your profile</span>;
  if (shown.kind === 'work') return <span>From your role as {shown.title}{shown.place && <> at {shown.place}</>}</span>;
  if (shown.kind === 'project') return <span>Used in your project {title}</span>;
  return (
    <span>
      {shown.kind === 'certification' ? 'Passed' : 'Completed'} {title}
      {shown.score !== undefined && <> with {shown.score}%</>}
    </span>
  );
}

function SkillRow({ row, first, edge, C }: { row: SkillMatch; first: boolean; edge: string; C: C }) {
  const shown = row.shown;
  const learn = row.learn;
  const KindIcon = shown ? KIND_ICON[shown.kind] : MonitorPlay;
  const StateIcon = shown ? CheckCircle : learn?.progress != null ? CircleDashed : Circle;
  return (
    <li className="flex items-start gap-3 py-3" style={first ? undefined : { borderTop: `1px solid ${C.divider}` }}>
      <StateIcon className="mt-px h-[22px] w-[22px] flex-none" weight={shown ? 'fill' : 'regular'} color={shown ? C.green : C.faint} />
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold" style={{ color: C.text }}>{row.skill}</p>
        <div className="mt-0.5 flex items-start gap-1.5 text-[13px]" style={{ color: C.muted }}>
          {(shown || learn) && <KindIcon className="mt-[3px] h-3.5 w-3.5 flex-none" weight="duotone" />}
          {shown ? <Evidence shown={shown} edge={edge} C={C} /> : learn ? (
            <span>{learn.title}{learn.progress !== null && ', in progress'}</span>
          ) : (
            <span>Not taught on the platform yet</span>
          )}
        </div>
        {learn && learn.progress !== null && (
          <span className="mt-1.5 block h-1 w-[90px] overflow-hidden rounded" style={{ background: C.pill }}>
            <span className="block h-full" style={{ width: `${learn.progress}%`, background: '#3E93FF' }} />
          </span>
        )}
        {!shown && <div><ProfileLink edge={edge} C={C}>Have this skill? Add it to your profile</ProfileLink></div>}
      </div>
      {learn && (
        <a href={learn.href} className="inline-flex h-[34px] flex-none items-center gap-1.5 self-center whitespace-nowrap rounded-[10px] px-3 text-[13px] font-semibold hover:opacity-80"
          style={{ background: C.pill, color: C.text }}>
          {learn.progress !== null ? 'Continue' : 'Learn'}<ArrowRight className="h-3.5 w-3.5" weight="bold" />
        </a>
      )}
    </li>
  );
}
