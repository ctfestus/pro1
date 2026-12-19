import { describe, expect, it } from 'vitest';
import { degreeRank, matchEducation, matchJob, mentionsSkill, namesSkill, type Finished, type Teaching } from '@/lib/job-match';

const course = (title: string, labels: string[] = []): Finished => ({ kind: 'course', title, href: `/${title}`, labels });

describe('namesSkill', () => {
  it('ignores case and punctuation, and matches whole words either way', () => {
    expect(namesSkill('Excel', 'Microsoft Excel')).toBe(true);
    expect(namesSkill('Microsoft Excel', 'excel')).toBe(true);
    expect(namesSkill('Power BI', 'power-bi')).toBe(true);
    expect(namesSkill('SQL', 'MySQL')).toBe(false);
  });
  it('needs short names to match whole', () => {
    expect(namesSkill('R', 'R')).toBe(true);
    expect(namesSkill('R', 'R Studio')).toBe(false);
    expect(namesSkill('AI', 'AI for analysts')).toBe(false);
  });

  // Cases from the Codex review of the first version.
  it('never lets a general skill stand for a more specific one', () => {
    expect(namesSkill('Data Analysis', 'Data')).toBe(false);
    expect(namesSkill('Data Engineering', 'Data')).toBe(false);
    expect(namesSkill('Advanced Excel', 'Excel')).toBe(false);
    expect(matchJob(['Data Analysis', 'Data Science'], [{ kind: 'profile', title: '', labels: ['Data'] }], []).level).toBe('low');
  });

  it('treats spellings of one skill as the same', () => {
    expect(namesSkill('Power BI', 'PowerBI')).toBe(true);
    expect(namesSkill('Power BI', 'Microsoft Power BI')).toBe(true);
    expect(namesSkill('Data visualization', 'Data Visualisation')).toBe(true);
    expect(namesSkill('JavaScript', 'JS')).toBe(true);
  });
});

describe('mentionsSkill', () => {
  it('finds a skill as words of its own, short ones too', () => {
    expect(mentionsSkill('R', 'I use R and AI daily')).toBe(true);
    expect(mentionsSkill('AI', 'I use R and AI daily')).toBe(true);
    expect(mentionsSkill('Power BI', 'Built the report in PowerBI')).toBe(true);
    expect(mentionsSkill('SQL', 'Worked in MySQL')).toBe(false);
  });

  it('ignores a skill right after a negation', () => {
    expect(mentionsSkill('SQL', 'No SQL experience')).toBe(false);
    expect(mentionsSkill('Excel', 'Built models without Excel')).toBe(false);
    expect(mentionsSkill('SQL', 'A lack of SQL skills')).toBe(false);
    expect(mentionsSkill('SQL', 'No problem writing SQL every week')).toBe(true);
  });

  it('does not count a role that says it lacks the skill', () => {
    const role: Finished = { kind: 'work', title: 'Clerk', labels: [], text: ['No SQL experience'] };
    expect(matchJob(['SQL'], [role], []).skills[0].shown).toBeUndefined();
  });
});

describe('matchJob', () => {
  it('shows a skill with the strongest evidence, a certification before a course', () => {
    const cert: Finished = { kind: 'certification', title: 'Data Analyst Certification', href: '/certificate/1', labels: ['SQL'], score: 86 };
    const m = matchJob(['SQL'], [course('SQL Basics'), cert], []);
    expect(m.skills[0].shown).toEqual({ kind: 'certification', title: 'Data Analyst Certification', href: '/certificate/1', score: 86 });
  });

  it('matches on a title that contains the skill', () => {
    expect(matchJob(['Excel'], [course('Excel Fundamentals')], []).skills[0].shown?.title).toBe('Excel Fundamentals');
  });

  it('points a missing skill to a started course first, then any course that teaches it', () => {
    const teaching: Teaching[] = [
      { title: 'Power BI Basics', href: '/a', labels: ['Power BI'], progress: null },
      { title: 'Power BI Essentials', href: '/b', labels: ['Power BI'], progress: 40 },
    ];
    expect(matchJob(['Power BI'], [], teaching).skills[0].learn).toEqual({ title: 'Power BI Essentials', href: '/b', progress: 40 });
    expect(matchJob(['Python'], [], teaching).skills[0]).toEqual({ skill: 'Python' });
  });

  it('sets the level from the share of skills shown: 75% strong, 40% medium', () => {
    const done = [course('SQL'), course('Excel'), course('Tableau')];
    expect(matchJob(['SQL', 'Excel', 'Tableau', 'Python'], done, []).level).toBe('strong');
    expect(matchJob(['SQL', 'Excel', 'Tableau', 'Python', 'R'], done, []).level).toBe('medium');
    expect(matchJob(['SQL', 'Python'], done, []).level).toBe('medium');
    expect(matchJob(['SQL', 'Python', 'R'], done, []).level).toBe('low');
    expect(matchJob(['SQL', ...Array.from({ length: 19 }, (_, i) => `Skill ${i}`)], done, []).level).toBe('low');
  });

  it('has no level for a job that lists no skills', () => {
    const m = matchJob([], [], [], { education: [], required: 'bachelor', empty: true });
    expect(m.level).toBeNull();
    expect(m.education?.status).toBe('missing');
  });
});

describe('profile evidence', () => {
  const project: Finished = { kind: 'project', title: 'Loan arrears dashboard', href: 'https://example.com/p', labels: ['Power BI'], text: ['Built in Power BI'] };
  const role: Finished = { kind: 'work', title: 'Data Intern', place: 'Adinkra', labels: [], text: ['Wrote SQL reports every week'] };
  const listed: Finished = { kind: 'profile', title: '', labels: ['Python'] };

  it('shows skills from projects, roles and the skills list, after what the platform checked', () => {
    const m = matchJob(['Power BI', 'SQL', 'Python', 'Excel'], [listed, role, project, course('Excel Fundamentals')], []);
    expect(m.skills.map(s => s.shown?.kind)).toEqual(['project', 'work', 'profile', 'course']);
    expect(m.skills[1].shown).toEqual({ kind: 'work', title: 'Data Intern', place: 'Adinkra' });
  });

  it('prefers a completed course to the skills list for the same skill', () => {
    const listedSql: Finished = { kind: 'profile', title: '', labels: ['SQL'] };
    expect(matchJob(['SQL'], [listedSql, course('SQL Basics')], []).skills[0].shown?.kind).toBe('course');
  });

  it('passes on whether the profile is empty', () => {
    expect(matchJob(['SQL'], [], [], { education: [], required: null, empty: true }).profileEmpty).toBe(true);
  });
});

describe('education', () => {
  it('reads the level from common degree names', () => {
    expect(degreeRank('BSc')).toBe(2);
    expect(degreeRank('B.Sc. (Hons)')).toBe(2);
    expect(degreeRank('Bachelor of Arts')).toBe(2);
    expect(degreeRank('HND')).toBe(1);
    expect(degreeRank('MBA')).toBe(3);
    expect(degreeRank('PhD')).toBe(4);
    expect(degreeRank('Certificate in Accounting')).toBe(0);
    expect(degreeRank('Other')).toBeNull();
  });

  it('meets, studies towards, falls below, cannot tell, or has none', () => {
    const bsc = { degree: 'BSc', field: 'Economics', school: 'University of Ghana' };
    expect(matchEducation('bachelor', [bsc])).toEqual({ required: 'bachelor', status: 'met', entry: 'BSc Economics, University of Ghana' });
    expect(matchEducation('master', [bsc, { degree: 'MSc', field: 'Finance', school: 'KNUST', current: true }]).status).toBe('studying');
    expect(matchEducation('master', [bsc]).status).toBe('below');
    expect(matchEducation('diploma', [{ degree: 'Certificate', field: 'Accounting', school: 'ICAG', current: false }]).status).toBe('below');
    expect(matchEducation('bachelor', [{ degree: 'High School', school: 'Achimota School', current: false }]).status).toBe('below');
    expect(matchEducation('bachelor', [{ degree: 'Other', school: 'Achimota School', current: false }]).status).toBe('unclear');
    expect(matchEducation('master', [{ ...bsc, current: true }])).toEqual({ required: 'master', status: 'below', entry: 'BSc Economics, University of Ghana', inProgress: true });
    expect(matchEducation('bachelor', [{ degree: 'Certificate in Accounting', school: 'ICAG' }]).status).toBe('below');
    expect(matchEducation('diploma', []).status).toBe('missing');
  });

  it('is left out when the job asks for none', () => {
    expect(matchJob(['SQL'], [], []).education).toBeNull();
  });
});
