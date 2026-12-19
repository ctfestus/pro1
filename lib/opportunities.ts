// Opportunities: jobs and internships staff post for students (migration 260).
// The job types, the validation both the staff form and app/api/partners/jobs apply, and the
// deadline rule both the student list and the staff list use.

import { toPlainText } from '@/lib/plain-text';

export const EMPLOYMENT_TYPES = [
  { value: 'full_time',        label: 'Full-time' },
  { value: 'part_time',        label: 'Part-time' },
  { value: 'internship',       label: 'Internship' },
  { value: 'national_service', label: 'National service' },
  { value: 'contract',         label: 'Contract' },
  { value: 'freelance',        label: 'Freelance' },
  { value: 'graduate_trainee', label: 'Graduate trainee' },
  { value: 'other',            label: 'Other' },
] as const;
export type EmploymentType = typeof EMPLOYMENT_TYPES[number]['value'];

export const WORK_MODES = [
  { value: 'on_site', label: 'On-site' },
  { value: 'hybrid',  label: 'Hybrid' },
  { value: 'remote',  label: 'Remote' },
] as const;
export type WorkMode = typeof WORK_MODES[number]['value'];

/** The lowest education a job asks for (migration 261); How you match compares the student's. */
export const EDUCATION_LEVELS = [
  { value: 'none',     label: 'None' },
  { value: 'diploma',  label: 'Diploma or HND' },
  { value: 'bachelor', label: "Bachelor's degree" },
  { value: 'master',   label: "Master's degree" },
] as const;
export type EducationLevel = typeof EDUCATION_LEVELS[number]['value'];
export const educationLevelLabel = (v: string) => EDUCATION_LEVELS.find(l => l.value === v)?.label ?? v;

export const employmentTypeLabel = (v: string) => EMPLOYMENT_TYPES.find(t => t.value === v)?.label ?? v;
export const workModeLabel = (v: string) => WORK_MODES.find(m => m.value === v)?.label ?? v;

/** The partner behind a partner job: shown under About the company. */
export type JobPartner = {
  name: string;
  logo_url: string | null;
  cover_url: string | null;
  description: string | null;
  website_url: string | null;
};

export type Job = {
  id: string;
  partner_id: string | null;
  company_name: string;
  company_logo: string | null;
  title: string;
  employment_type: EmploymentType;
  work_mode: WorkMode;
  location: string;
  /** "YYYY-MM-DD": the last day to apply. */
  deadline: string;
  salary: string | null;
  description: string;
  responsibilities: string;
  qualifications: string | null;
  skills: string[];
  /** NULL or 'none': no education requirement is shown. */
  min_education: EducationLevel | null;
  application_url: string | null;
  application_email: string | null;
  status: 'published' | 'closed';
  created_at: string;
  partner: JobPartner | null;
};

export const JOB_FIELDS =
  'id,partner_id,company_name,company_logo,title,employment_type,work_mode,location,deadline,salary,description,responsibilities,qualifications,skills,min_education,application_url,application_email,status,created_at,'
  + 'partner:partners(name,logo_url,cover_url,description,website_url)';

/** Today as "YYYY-MM-DD" in UTC. A job is open through the end of its deadline day in UTC. */
export const todayUtc = (now = new Date()) => now.toISOString().slice(0, 10);

export const isJobOpen = (job: Pick<Job, 'status' | 'deadline'>, today = todayUtc()) =>
  job.status === 'published' && job.deadline >= today;

/** What staff see in the Status column. */
export function jobStatusLabel(job: Pick<Job, 'status' | 'deadline'>, today = todayUtc()): 'Published' | 'Expired' | 'Closed' {
  if (job.status === 'closed') return 'Closed';
  return job.deadline < today ? 'Expired' : 'Published';
}

/** Plain lines, as jobs saved before rich text hold their responsibilities and qualifications. */
export const jobLines = (text: string | null | undefined) =>
  (text ?? '').split('\n').map(line => line.trim()).filter(Boolean);

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * About the role, Responsibilities and Qualifications as editor HTML. They are rich text; jobs
 * saved before that hold plain lines, which become paragraphs, or bullets for the two lists.
 * Not a sanitiser: render the result through sanitizeRichText.
 */
export function jobHtml(value: string | null | undefined, list: boolean): string {
  const text = value ?? '';
  if (/<\/?(p|br|ul|ol|li|h[1-4]|b|strong|i|em|u|s|a|blockquote|span|div)\b[^>]*>/i.test(text)) return text;
  const lines = jobLines(text).map(escapeHtml);
  if (!lines.length) return '';
  return list ? `<ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul>` : lines.map(line => `<p>${line}</p>`).join('');
}

/** Whether editor HTML holds any words: an emptied editor still leaves an empty paragraph. */
export const hasText = (html: string | null | undefined) => toPlainText(html).trim().length > 0;

/** An https link with a real host and no user name or password in it, or null. */
export function safeApplicationUrl(value: string): string | null {
  try {
    const url = new URL(value.trim());
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** One plain address: nothing that would add a second recipient or headers to the mailto link. */
export const isEmail = (value: string) => /^[^\s@<>()",;:?&=/\\]+@[^\s@<>()",;:?&=/\\]+\.[^\s@<>()",;:?&=/\\]+$/.test(value.trim());

/** The host a link opens, for "Opens example.com in a new tab". */
export function linkHost(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
}

const MAX_SKILLS = 20;
const MAX_SKILL_LENGTH = 40;

/** Trimmed, without blanks or case-insensitive repeats. */
export function cleanSkills(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const skill = raw.trim().slice(0, MAX_SKILL_LENGTH);
    if (!skill || seen.has(skill.toLowerCase())) continue;
    seen.add(skill.toLowerCase());
    out.push(skill);
    if (out.length === MAX_SKILLS) break;
  }
  return out;
}

/** What the staff form sends. */
export type JobForm = {
  partner_id: string | null;
  company_name: string;
  company_logo: string | null;
  title: string;
  employment_type: string;
  work_mode: string;
  location: string;
  deadline: string;
  salary: string;
  description: string;
  responsibilities: string;
  qualifications: string;
  skills: string[];
  min_education: string;
  apply_method: 'link' | 'email';
  apply_to: string;
};

export type JobFormField =
  | 'partner_id' | 'company_name' | 'title' | 'employment_type' | 'work_mode' | 'location'
  | 'deadline' | 'description' | 'responsibilities' | 'apply_to';

/** Every missing or invalid field with its message. Empty when the job can be saved. */
export function jobFormErrors(form: JobForm, opts: { partnerJob: boolean; today?: string; isNew: boolean }): Partial<Record<JobFormField, string>> {
  const errors: Partial<Record<JobFormField, string>> = {};
  const today = opts.today ?? todayUtc();
  if (opts.partnerJob && !form.partner_id) errors.partner_id = 'Choose the partner this job is for.';
  if (!opts.partnerJob && !form.company_name.trim()) errors.company_name = "Enter the company's name.";
  if (!form.title.trim()) errors.title = 'Enter a job title.';
  if (!EMPLOYMENT_TYPES.some(t => t.value === form.employment_type)) errors.employment_type = 'Choose a job type.';
  if (!WORK_MODES.some(m => m.value === form.work_mode)) errors.work_mode = 'Choose a work arrangement.';
  if (!form.location.trim()) errors.location = 'Enter a location.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.deadline) || Number.isNaN(Date.parse(form.deadline))) errors.deadline = 'Pick the last day to apply.';
  else if (opts.isNew && form.deadline < today) errors.deadline = 'The deadline cannot be in the past.';
  if (!hasText(form.description)) errors.description = 'Describe the role.';
  if (!hasText(form.responsibilities)) errors.responsibilities = 'List what the person will do.';
  if (form.apply_method === 'email') {
    if (!isEmail(form.apply_to)) errors.apply_to = 'Enter one email address, like jobs@company.com';
  } else if (!safeApplicationUrl(form.apply_to)) {
    errors.apply_to = 'Enter a full link that starts with https://';
  }
  return errors;
}

const optional = (value: string) => value.trim() || null;

/** The row to write, from a form that has passed jobFormErrors. */
export function jobRowFromForm(form: JobForm) {
  const link = form.apply_method === 'link';
  const skills = cleanSkills(form.skills);
  return {
    partner_id: form.partner_id || null,
    company_name: form.company_name.trim(),
    company_logo: form.partner_id ? null : form.company_logo || null,
    title: form.title.trim(),
    employment_type: form.employment_type,
    work_mode: form.work_mode,
    location: form.location.trim(),
    deadline: form.deadline,
    salary: optional(form.salary),
    description: form.description.trim(),
    responsibilities: form.responsibilities.trim(),
    qualifications: hasText(form.qualifications) ? form.qualifications.trim() : null,
    skills,
    // Anything else (an old client, a typo) saves as no requirement rather than failing the job.
    min_education: EDUCATION_LEVELS.some(l => l.value === form.min_education) && form.min_education !== 'none' ? form.min_education : null,
    application_url: link ? safeApplicationUrl(form.apply_to) : null,
    application_email: link ? null : form.apply_to.trim(),
    // What the student search matches: role, company and skills.
    search_text: [form.title, form.company_name, ...skills].map(part => part.trim().toLowerCase()).join('\n'),
  };
}
