import { describe, expect, it } from 'vitest';
import { MAX_TOPICS, STORY_LIMITS, chartForNote, newTopic, normalizeScrollStory, scrollStoryImages, scrollStoryText, storyHolds, storyPlan, topicStop, withChart } from '@/lib/scroll-story';
import { existsSync } from 'node:fs';
import { STORY_EXAMPLES } from '@/lib/scroll-story-examples';
import { extractDocImageUrls, lessonPlainText } from '@/lib/lesson-doc';

const starterScrollStory = () => structuredClone(STORY_EXAMPLES[0].story);

describe('scroll story', () => {
  it('keeps a saved story unchanged when it is read back', () => {
    const d = normalizeScrollStory(JSON.parse(JSON.stringify(starterScrollStory())));
    expect(normalizeScrollStory(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(d).toEqual(starterScrollStory());
  });

  it('repairs bad input: limits, colors, and at least one topic to show', () => {
    const d = normalizeScrollStory({ title: 'x'.repeat(500), topics: Array.from({ length: 9 }, () => ({ name: 4, color: 'red', hidden: true, notes: 'no' })), compare: { on: 'yes' } });
    expect(d.title).toHaveLength(STORY_LIMITS.title);
    expect(d.topics).toHaveLength(MAX_TOPICS);
    expect(d.topics[0]).toMatchObject({ name: '', color: newTopic(0).color, hidden: false, notes: [{ text: '', on: '' }] });
    expect(d.compare.on).toBe(false);
    expect(normalizeScrollStory({ topics: [] }).topics).toHaveLength(1);
  });

  it('plans topics one after another, skipping hidden topics and empty notes', () => {
    const d = starterScrollStory();
    d.topics[1].hidden = true;
    const before = storyPlan(d).end;
    d.topics[0].notes.push({ text: '  ', on: '' });
    const p = storyPlan(d);
    expect(p.end).toBe(before);
    expect(p.topics.map(q => q.i)).toEqual([0, 2, 3]);
    p.topics.forEach((q, k) => { expect(topicStop(q)).toBeLessThan(q.z); if (k) expect(q.a).toBeGreaterThan(p.topics[k - 1].z); });
    expect(storyHolds(p, true).every((x, i, all) => x <= p.end && (!i || x > all[i - 1]))).toBe(true);
    expect(storyPlan({ ...d, compare: { ...d.compare, on: false } }).end).toBeLessThan(p.end);
  });

  it('highlights a note\'s item, and leaves the chart alone when the item is gone', () => {
    const c = starterScrollStory().topics[0].chart;
    expect(chartForNote(c, 'Highlands').charts[0].spec).toMatchObject({ colours: 'focus', focus: 'Highlands' });
    expect(chartForNote(c, 'Removed')).toBe(c);
  });

  it('keeps a note on its item when the item is renamed, and only then', () => {
    const t = starterScrollStory().topics[0], rows = t.chart.table.rows;
    const renamed = withChart(t, { ...t.chart, table: { ...t.chart.table, rows: rows.map(r => (r.label === 'Highlands' ? { ...r, label: 'Uplands' } : r)) } });
    expect(renamed.notes.map(n => n.on)).toEqual(['', 'Lakeside', 'Uplands']);
    // A new file with as many rows is not a rename.
    expect(withChart(t, { ...t.chart, table: { ...t.chart.table, rows: rows.map((r, i) => ({ ...r, label: `New ${i}` })) } }).notes).toEqual(t.notes);
  });

  it('gives a picture its description and an unnamed topic a name, and drops an address that is too long', () => {
    const d = normalizeScrollStory({ topics: [{ visual: 'image', image: 'https://x.test/a.png', alt: 'A sales sheet' }, { image: `https://x.test/${'a'.repeat(2100)}` }] });
    expect(scrollStoryText(d)).toContain('Topic 1\nA sales sheet');
    expect(d.topics[1].image).toBe('');
  });

  it('gives the tutor its words and the clean-up its pictures', () => {
    const d = starterScrollStory();
    d.topics[0].image = 'https://x.test/a.png';
    d.compare.sides[1].image = 'https://x.test/b.png';
    d.topics[1].hidden = true;
    const doc = { type: 'doc', content: [{ type: 'scrollStory', attrs: { story: d } }] };
    expect(extractDocImageUrls(doc)).toEqual(['https://x.test/a.png', 'https://x.test/b.png']);
    expect(lessonPlainText(doc)).toContain('Highlands lost $27K');
    expect(scrollStoryText(d)).not.toContain('Highlands trend');
  });

  it('ships examples whose charts draw every value and whose pictures exist', () => {
    expect(STORY_EXAMPLES).toHaveLength(6);
    for (const { story } of STORY_EXAMPLES) {
      expect(normalizeScrollStory(JSON.parse(JSON.stringify(story)))).toEqual(story);
      for (const { image } of [...story.topics, ...story.compare.sides]) if (image) expect(existsSync(`public${image}`), image).toBe(true);
      // Deleting a lesson must never delete the platform's own pictures.
      expect(scrollStoryImages(story)).toEqual([]);
      for (const t of story.topics) {
        const labels = t.chart.table.rows.map(r => r.label);
        // The chart drawing shows negative values as zero.
        expect(t.chart.table.rows.flatMap(r => r.values).every(v => v >= 0)).toBe(true);
        for (const n of t.notes) if (n.on) expect(labels).toContain(n.on);
      }
    }
  });

  it('shows nothing until the instructor has chosen a story', () => {
    const doc = { type: 'doc', content: [{ type: 'scrollStory', attrs: { story: null } }] };
    expect(extractDocImageUrls(doc)).toEqual([]);
    expect(lessonPlainText(doc)).toBe('');
  });
});
