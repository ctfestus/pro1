import { describe, expect, it } from 'vitest';
import { MAX_TOPICS, STORY_LIMITS, chartForNote, inkOn, newTask, newTopic, normalizeScrollStory, TOPIC_COLORS, scrollStoryImages, scrollStoryText, storyHolds, storyPlan, switchTask, topicStop, withChart } from '@/lib/scroll-story';
import { existsSync } from 'node:fs';
import { STORY_EXAMPLES } from '@/lib/scroll-story-examples';
import { isAnswerRight } from '@/lib/answer-rules';
import { collectRunnableSetup, extractDocImageUrls, lessonPlainText } from '@/lib/lesson-doc';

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
    expect(STORY_EXAMPLES).toHaveLength(8);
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

  it('keeps lesson elements as written, without a story inside a story', () => {
    const p = { type: 'paragraph', content: [{ type: 'text', text: 'Read this.' }] };
    const inner = { type: 'scrollStory', attrs: { story: starterScrollStory() } };
    const d = normalizeScrollStory({ topics: [{ visual: 'elements', doc: { type: 'doc', content: [p, inner, { type: 'callout', attrs: { title: 'Tip' }, content: [p, inner] }] } }] });
    expect(d.topics[0].doc).toEqual({ type: 'doc', content: [p, { type: 'callout', attrs: { title: 'Tip' }, content: [p] }] });
    expect(normalizeScrollStory({ topics: [{ visual: 'elements', doc: 'no' }] }).topics[0].doc).toBeNull();
  });

  it('gives the tutor, the clean-up and the code playground what is inside lesson elements', () => {
    const content = [{ type: 'image', attrs: { src: 'https://x.test/in.png' } }, { type: 'knowledgeCheck', attrs: { question: 'How many rows?', options: ['4', '5'], correctIndex: 1, explanation: 'Five were returned.' } }, { type: 'runnableCode', attrs: { language: 'sql', code: '', setupSql: 'CREATE TABLE t (a INT);' } }];
    const doc = { type: 'doc', content: [{ type: 'scrollStory', attrs: { story: { topics: [{ name: 'Try it', visual: 'elements', doc: { type: 'doc', content } }] } } }] };
    expect(extractDocImageUrls(doc)).toEqual(['https://x.test/in.png']);
    expect(collectRunnableSetup(doc).setupSql).toBe('CREATE TABLE t (a INT);');
    expect(lessonPlainText(doc)).toContain('How many rows?');
    // The tutor never sees the answer.
    expect(lessonPlainText(doc)).not.toContain('Five were returned');
  });

  it('marks the starter chart tasks, and repairs a broken one', () => {
    const fix = newTask('chart_fix'), find = newTask('chart_find');
    expect(isAnswerRight(fix, JSON.stringify(fix.chart))).toBe(false);
    expect(isAnswerRight(fix, JSON.stringify({ ...fix.chart, zero: true }))).toBe(true);
    expect(isAnswerRight(find, 'Highlands')).toBe(true);
    expect(normalizeScrollStory({ topics: [{ visual: 'task', task: fix }] }).topics[0].task).toEqual(fix);
    expect(normalizeScrollStory({ topics: [{ visual: 'task', task: { chart: { type: 'x', data: [{ label: 3, value: 'a' }] } } }] }).topics[0].task).toMatchObject({ type: 'chart_fix', chart: { type: 'column', data: [{ label: '3', value: 0 }] } });
  });

  it('gives a topic taller than the screen more scrolling, and a stop for each part of it', () => {
    const d = normalizeScrollStory({ topics: [{ visual: 'elements', doc: { type: 'doc', content: [] } }, {}] });
    const short = storyPlan(d), long = storyPlan(d, [2.4]);
    expect(long.topics[1].a - short.topics[1].a).toBeCloseTo(2.4);
    expect(storyHolds(long, false).length - storyHolds(short, false).length).toBe(3);
    expect(storyHolds(long, false).every((x, i, all) => !i || x > all[i - 1])).toBe(true);
  });

  it('shows nothing until the instructor has chosen a story', () => {
    const doc = { type: 'doc', content: [{ type: 'scrollStory', attrs: { story: null } }] };
    expect(extractDocImageUrls(doc)).toEqual([]);
    expect(lessonPlainText(doc)).toBe('');
  });

  it('opens on the star and the blue until the instructor chooses others', () => {
    expect(normalizeScrollStory({ title: 'Old story' })).toMatchObject({ icon: '', color: TOPIC_COLORS[0] });
    expect(normalizeScrollStory({ icon: 'database', color: TOPIC_COLORS[3] })).toMatchObject({ icon: 'database', color: TOPIC_COLORS[3] });
    expect(TOPIC_COLORS.map(inkOn)).toEqual(['#ffffff', '#ffffff', '#14202e', '#ffffff', '#ffffff', '#14202e']);
    expect(normalizeScrollStory({ color: 'red; }' }).color).toBe(TOPIC_COLORS[0]);
  });

  it('keeps the instructor\'s chart when a chart task changes kind', () => {
    const own = { ...newTask('chart_fix'), question: 'Make it fair.', chartTitle: 'Orders', chartSeries: ['2025', '2026'], chart: { type: 'bar' as const, data: [{ label: 'A', value: 1, values: [1, 2] }] } };
    const find = switchTask({ ...own, chartHideValues: true, multiSelect: true }, 'chart_find');
    expect(find).toMatchObject({ type: 'chart_find', question: 'Make it fair.', explanation: '', correctAnswer: '', chartTitle: 'Orders', chartSeries: ['2025', '2026'], chart: { type: 'bar', zero: true, data: own.chart.data } });
    expect(find.multiSelect ?? find.chartHideValues).toBeUndefined();
    expect(normalizeScrollStory({ topics: [{ visual: 'task', task: switchTask(newTask('chart_fix'), 'chart_find') }] }).topics[0].task).toMatchObject(newTask('chart_find'));
  });

  it('survives empty blocks and number labels in a story written elsewhere', () => {
    const s = normalizeScrollStory({ topics: [{ visual: 'elements', doc: { type: 'doc', content: [null, { type: 'paragraph' }] } }, { visual: 'task', task: { type: 'chart_find', chart: { data: [{ label: 2026, value: 5 }] } } }] });
    expect(s.topics[0].doc?.content).toEqual([{ type: 'paragraph' }]);
    expect(s.topics[1].task?.chart?.data?.[0].label).toBe('2026');
  });

  it('leaves the lesson\'s shared data alone in the examples', () => {
    for (const x of STORY_EXAMPLES) expect(collectRunnableSetup({ type: 'doc', content: [{ type: 'scrollStory', attrs: { story: x.story } }] }).setupSql).toBe('');
  });
});
