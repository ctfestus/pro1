import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('course open access is explicit', () => {
  const courseRoute = read('app/api/course/route.ts');
  const formsRoute = read('app/api/forms/route.ts');
  const editor = read('components/FormEditor.tsx');
  const createEditor = read('app/create/page.tsx');
  const catalog = read('components/student/courses-paths.tsx');
  const overview = read('components/student/overview.tsx');
  const sharedAccess = read('lib/student-content-access.ts');
  const migration = read('migrations/174_available_to_everyone.sql');
  const schema = read('festman-fresh-schema.sql');

  it('never grants direct access from an empty cohort list', () => {
    expect(courseRoute).toContain('hasPublishedStudentContentAccess');
    expect(sharedAccess).toContain('if (input.availableToEveryone === true) return true');
    expect(sharedAccess).not.toMatch(/cohortIds\.length === 0 \|\|/);
    expect(courseRoute).toContain("select.includes('available_to_everyone')");
  });

  it('persists an explicit Everyone choice in course authoring', () => {
    expect(editor).toContain("setCourseAvailableToEveryone(course.available_to_everyone === true)");
    // Sent when changed in the editor (lib/free-promotions promotionToSend), so a save cannot undo the Free access tab.
    expect(editor).toContain("promotionToSend({ free: courseAvailableToEveryone");
    expect(formsRoute).toContain('available_to_everyone: courseAvailableToEveryone');
    // Open access sits on top of cohorts (migration 265): turning it on keeps them.
    expect(formsRoute).not.toContain('courseAvailableToEveryone ? []');
    expect(formsRoute).not.toContain('submittedCourseCohorts');
    // A new course is created as a draft that nobody can access until the instructor chooses;
    // the choice itself is made in the one editor (components/FormEditor), checked above.
    expect(createEditor).toContain('available_to_everyone: false');
    expect(createEditor).not.toContain('available_to_everyone: true');
    expect(editor).toContain('No cohort selected. Only a plan or path that includes this course gives access.');
    expect(editor).not.toContain('No cohort selected -- course will be public.');
  });

  it('includes explicit global courses in both student discovery surfaces', () => {
    expect(catalog).toContain('available_to_everyone.eq.true,cohort_ids.cs.');
    expect(overview).toContain('available_to_everyone.eq.true,cohort_ids.cs.');
  });

  it('does not backfill unassigned courses as global', () => {
    expect(migration).not.toMatch(/UPDATE public\.courses/);
    expect(migration).toContain("status = 'published' AND available_to_everyone");
    expect(migration).toContain('courses_everyone_has_no_cohorts');
    expect(migration).toContain("conname = 'courses_everyone_has_no_cohorts'");
    expect(migration).toContain("conname = 'certifications_everyone_has_no_cohorts'");
    const coursePolicy = schema.slice(
      schema.indexOf('CREATE POLICY "courses: participants select"'),
      schema.indexOf('CREATE POLICY', schema.indexOf('CREATE POLICY "courses: participants select"') + 20),
    );
    expect(coursePolicy).toContain("status = 'published' AND available_to_everyone");
  });
});
