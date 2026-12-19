import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cleanSkills, hasText, isEmail, isJobOpen, jobFormErrors, jobHtml, jobLines, jobRowFromForm, jobStatusLabel, safeApplicationUrl,
  type JobForm,
} from '@/lib/opportunities';

const form = (patch: Partial<JobForm> = {}): JobForm => ({
  partner_id: null,
  company_name: 'Volta Shared Services',
  company_logo: null,
  title: 'Finance Intern',
  employment_type: 'internship',
  work_mode: 'on_site',
  location: 'Tema, Ghana',
  deadline: '2027-02-15',
  salary: '',
  description: 'A six-month internship.',
  responsibilities: ' <ul><li>Reconcile accounts</li><li>Prepare schedules</li></ul> ',
  qualifications: '',
  skills: ['Excel'],
  min_education: 'none',
  apply_method: 'link',
  apply_to: 'https://voltashared.com/careers',
  ...patch,
});

describe('application links', () => {
  it('accepts an https link', () => {
    expect(safeApplicationUrl(' https://example.com/jobs/1 ')).toBe('https://example.com/jobs/1');
  });

  it.each([
    'http://example.com/jobs',
    'javascript:alert(1)',
    'https://user:secret@example.com/jobs',
    'https://localhost/jobs',
    'example.com/jobs',
  ])('rejects %s', url => {
    expect(safeApplicationUrl(url)).toBeNull();
  });

  it('accepts one email address and nothing else', () => {
    expect(isEmail('jobs@company.com')).toBe(true);
    expect(isEmail('jobs@company.com, hr@company.com')).toBe(false);
    expect(isEmail('jobs@company.com?cc=all@company.com')).toBe(false);
    expect(isEmail('not an email')).toBe(false);
  });
});

describe('deadlines', () => {
  it('keeps a job open through its deadline day and hides it the day after', () => {
    expect(isJobOpen({ status: 'published', deadline: '2027-01-30' }, '2027-01-30')).toBe(true);
    expect(isJobOpen({ status: 'published', deadline: '2027-01-30' }, '2027-01-31')).toBe(false);
  });

  it('hides a closed job whatever its deadline', () => {
    expect(isJobOpen({ status: 'closed', deadline: '2099-01-01' }, '2027-01-01')).toBe(false);
  });

  it('labels staff statuses', () => {
    expect(jobStatusLabel({ status: 'published', deadline: '2027-01-30' }, '2027-01-01')).toBe('Published');
    expect(jobStatusLabel({ status: 'published', deadline: '2026-12-12' }, '2027-01-01')).toBe('Expired');
    expect(jobStatusLabel({ status: 'closed', deadline: '2027-01-30' }, '2027-01-01')).toBe('Closed');
  });
});

describe('jobFormErrors', () => {
  it('passes a complete external job', () => {
    expect(jobFormErrors(form(), { partnerJob: false, isNew: true, today: '2026-12-18' })).toEqual({});
  });

  it('names every missing required field', () => {
    const errors = jobFormErrors(form({
      company_name: ' ', title: '', employment_type: '', work_mode: 'anywhere', location: '',
      deadline: '', description: '<p></p>', responsibilities: '<ul><li> </li></ul>', apply_to: '',
    }), { partnerJob: false, isNew: true, today: '2026-12-18' });
    expect(Object.keys(errors).sort()).toEqual([
      'apply_to', 'company_name', 'deadline', 'description', 'employment_type', 'location', 'responsibilities', 'title', 'work_mode',
    ]);
  });

  it('requires a partner for a partner job', () => {
    expect(jobFormErrors(form({ company_name: '' }), { partnerJob: true, isNew: true, today: '2026-12-18' }))
      .toEqual({ partner_id: 'Choose the partner this job is for.' });
  });

  it('refuses a past deadline on a new job but not when editing an old one', () => {
    expect(jobFormErrors(form({ deadline: '2026-12-01' }), { partnerJob: false, isNew: true, today: '2026-12-18' }).deadline).toBeTruthy();
    expect(jobFormErrors(form({ deadline: '2026-12-01' }), { partnerJob: false, isNew: false, today: '2026-12-18' }).deadline).toBeUndefined();
  });

  it('checks the email when applying by email', () => {
    expect(jobFormErrors(form({ apply_method: 'email', apply_to: 'https://voltashared.com' }), { partnerJob: false, isNew: true, today: '2026-12-18' }).apply_to)
      .toBeTruthy();
  });
});

describe('jobRowFromForm', () => {
  it('stores one application method, trimmed lines and clean skills', () => {
    const row = jobRowFromForm(form({ skills: [' Excel ', 'excel', '', 'SQL'], qualifications: '<p><br></p>' }));
    expect(row.application_url).toBe('https://voltashared.com/careers');
    expect(row.application_email).toBeNull();
    expect(row.responsibilities).toBe('<ul><li>Reconcile accounts</li><li>Prepare schedules</li></ul>');
    expect(row.qualifications).toBeNull();
    expect(row.skills).toEqual(['Excel', 'SQL']);
    expect(row.salary).toBeNull();
    expect(row.search_text).toBe('finance intern\nvolta shared services\nexcel\nsql');
  });

  it('drops an external logo from a partner job, which shows the partner logo', () => {
    expect(jobRowFromForm(form({ partner_id: 'p1', company_logo: 'https://img/logo.png' })).company_logo).toBeNull();
  });

  it('keeps the email for an email application', () => {
    const row = jobRowFromForm(form({ apply_method: 'email', apply_to: ' jobs@volta.com ' }));
    expect(row.application_email).toBe('jobs@volta.com');
    expect(row.application_url).toBeNull();
  });
});

describe('jobHtml', () => {
  it('keeps editor HTML and turns the plain lines of older jobs into paragraphs or bullets', () => {
    expect(jobHtml('<p>Hi</p>', true)).toBe('<p>Hi</p>');
    expect(jobHtml('Reconcile accounts\n\n Prepare <schedules> ', true)).toBe('<ul><li>Reconcile accounts</li><li>Prepare &lt;schedules&gt;</li></ul>');
    expect(jobHtml('Join the team.\nWe report monthly.', false)).toBe('<p>Join the team.</p><p>We report monthly.</p>');
    expect(jobHtml(null, true)).toBe('');
  });

  it('counts an emptied editor as empty', () => {
    expect(hasText('<p><br></p>')).toBe(false);
    expect(hasText('<ul><li>SQL</li></ul>')).toBe(true);
  });
});

describe('helpers', () => {
  it('splits lines and skills', () => {
    expect(jobLines(' a \n\n b ')).toEqual(['a', 'b']);
    expect(jobLines(null)).toEqual([]);
    expect(cleanSkills('Excel')).toEqual([]);
  });
});

// No database runs in these tests, so the migration's link and email checks are read as regular
// expressions here: what the API accepts must pass them, and what the reviewer found must not.
describe('database checks on where to apply', () => {
  const sql = readFileSync(join(process.cwd(), 'migrations/260_job_opportunities.sql'), 'utf8');
  const pattern = (column: string) => {
    const found = sql.match(new RegExp(`CHECK \\(${column} ~ '([^']+)'\\)`));
    if (!found) throw new Error(`no check on ${column}`);
    return new RegExp(found[1].replaceAll('[:space:]', '\\s'));
  };

  it('accepts every link the API stores and refuses incomplete ones', () => {
    const url = pattern('application_url');
    for (const link of ['https://voltashared.com/careers', 'https://careers.acme.co/jobs/12?ref=x#a', 'https://acme.com:8443/a']) {
      expect(url.test(safeApplicationUrl(link)!)).toBe(true);
    }
    for (const bad of ['https://', 'https://localhost/a.b', 'http://acme.com', 'https://ac me.com']) expect(url.test(bad)).toBe(false);
  });

  it('accepts every email the API stores and refuses blank or extended ones', () => {
    const email = pattern('application_email');
    for (const ok of ['jobs@volta.com', 'first.last@sub.co.gh']) {
      expect(isEmail(ok)).toBe(true);
      expect(email.test(ok)).toBe(true);
    }
    for (const bad of ['', 'a@b', 'a@b.com?cc=x@y.com', 'a b@c.com']) expect(email.test(bad)).toBe(false);
  });
});
