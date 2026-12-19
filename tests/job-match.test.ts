import { describe, expect, it } from 'vitest';
import { matchJob, namesSkill, type Finished, type Teaching } from '@/lib/job-match';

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

  it('sets the level from the share of skills shown', () => {
    const done = [course('SQL'), course('Excel'), course('Tableau')];
    expect(matchJob(['SQL', 'Excel', 'Tableau', 'Python', 'R'], done, []).level).toBe('strong');
    expect(matchJob(['SQL', 'Python', 'R'], done, []).level).toBe('medium');
    expect(matchJob(['Python'], done, []).level).toBe('early');
  });
});
