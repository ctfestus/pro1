import { describe, it, expect } from 'vitest';

// The AI block contract shared by the course generators and the inline "Ask AI" assistant.
// The load-bearing test is the first one: a block type the AI is told about but that
// buildLessonNodes cannot convert would be silently dropped from every generated lesson.

import { buildLessonNodes, buildLessonDoc, AI_BLOCK_TYPES, type AiBlock } from '@/lib/lesson-blocks';
import { LESSON_BLOCK_GUIDE, lessonBlockSchema } from '@/lib/lesson-blocks-ai';

// One minimal-but-valid block per advertised type, and the lesson node it must become.
const SAMPLES: Record<string, { block: AiBlock; node: string }> = {
  paragraph:      { block: { type: 'paragraph', text: 'Hello' }, node: 'paragraph' },
  heading:        { block: { type: 'heading', level: 4, text: 'Title' }, node: 'heading' },
  bulletList:     { block: { type: 'bulletList', items: ['a', 'b'] }, node: 'bulletList' },
  orderedList:    { block: { type: 'orderedList', items: ['a', 'b'] }, node: 'orderedList' },
  blockquote:     { block: { type: 'blockquote', text: 'Quoted' }, node: 'blockquote' },
  table:          { block: { type: 'table', rows: [{ cells: ['A', 'B'] }, { cells: ['1', '2'] }] }, node: 'table' },
  callout:        { block: { type: 'callout', variant: 'tip', title: 'T', text: 'B' }, node: 'callout' },
  knowledgeCheck: { block: { type: 'knowledgeCheck', question: 'Q', options: ['a', 'b'], correctIndex: 1 }, node: 'knowledgeCheck' },
  runnableCode:   { block: { type: 'runnableCode', language: 'sql', code: 'SELECT 1' }, node: 'runnableCode' },
  promptBlock:    { block: { type: 'promptBlock', prompt: 'Summarize this' }, node: 'promptBlock' },
  flipCards:      { block: { type: 'flipCards', parts: [{ front: 'F', back: 'B' }] }, node: 'flipCardDeck' },
  accordion:      { block: { type: 'accordion', parts: [{ title: 'S', body: 'B' }] }, node: 'accordion' },
  tabs:           { block: { type: 'tabs', parts: [{ label: 'One', body: 'B' }] }, node: 'tabs' },
  carousel:       { block: { type: 'carousel', parts: [{ title: 'S', body: 'B' }] }, node: 'carousel' },
  timeline:       { block: { type: 'timeline', parts: [{ date: '2020', title: 'T', body: 'B' }] }, node: 'timeline' },
  stepCards:      { block: { type: 'stepCards', parts: [{ title: 'Step 1', body: 'B' }] }, node: 'stepCards' },
  guidedSteps:    { block: { type: 'guidedSteps', parts: [{ title: 'Step 1', body: 'B' }] }, node: 'stepper' },
  iconGrid:       { block: { type: 'iconGrid', parts: [{ icon: 'table', title: 'Tables', body: 'B' }] }, node: 'iconGrid' },
  chart:          { block: { type: 'chart', series: ['Sales'], data: [{ label: 'A', values: [3] }, { label: 'B', values: [5] }], charts: [{ caption: 'C', chart: 'column' }] }, node: 'lessonChart' },
};

describe('every advertised block type is buildable', () => {
  it('has a sample and a converter case for each entry in AI_BLOCK_TYPES', () => {
    for (const type of AI_BLOCK_TYPES) {
      const sample = SAMPLES[type];
      expect(sample, `no sample for ${type}`).toBeTruthy();
      const nodes = buildLessonNodes([sample.block]);
      expect(nodes.length, `${type} produced no node`).toBe(1);
      expect(nodes[0].type).toBe(sample.node);
    }
  });

  it('names every type in the prompt guide, so the model knows it exists', () => {
    for (const type of AI_BLOCK_TYPES) {
      expect(LESSON_BLOCK_GUIDE, `guide does not mention ${type}`).toContain(`"${type}"`);
    }
  });
});

describe('containers', () => {
  it('gives a section its nested children instead of a paragraph body', () => {
    const [tabs] = buildLessonNodes([{
      type: 'tabs',
      parts: [{
        label: 'Practice',
        children: [{ type: 'knowledgeCheck', question: 'Q', options: ['a', 'b'], correctIndex: 0 }],
      }],
    }]);
    const panel = tabs.content?.[0];
    expect(panel?.type).toBe('tabPanel');
    expect(panel?.attrs?.label).toBe('Practice');
    expect(panel?.content?.[0]?.type).toBe('knowledgeCheck');
  });

  it('falls back to a paragraph body, and always emits one so the node is valid', () => {
    const [accordion] = buildLessonNodes([{ type: 'accordion', parts: [{ title: 'S' }] }]);
    expect(accordion.content?.[0]?.content).toEqual([{ type: 'paragraph' }]);
  });

  it('nests blocks inside a callout via children', () => {
    const [callout] = buildLessonNodes([{
      type: 'callout',
      title: 'Watch out',
      children: [{ type: 'bulletList', items: ['one'] }],
    }]);
    expect(callout.content?.[0]?.type).toBe('bulletList');
  });

  it('stops recursing on a self-referencing tree instead of hanging', () => {
    const deep: AiBlock = { type: 'tabs', parts: [{ label: 'a' }] };
    let cursor = deep;
    for (let i = 0; i < 12; i++) {
      const next: AiBlock = { type: 'tabs', parts: [{ label: `t${i}` }] };
      cursor.parts![0].children = [next];
      cursor = next;
    }
    expect(() => buildLessonNodes([deep])).not.toThrow();
  });
});

describe('validation', () => {
  it('drops blocks with nothing usable in them', () => {
    expect(buildLessonNodes([
      { type: 'paragraph', text: '' },
      { type: 'tabs', parts: [] },
      { type: 'runnableCode', language: 'sql', code: '' },
      { type: 'knowledgeCheck', question: 'Q', options: ['only one'] },
      { type: 'somethingNew' },
      null,
      'not a block',
    ])).toEqual([]);
  });

  it('falls back to safe values for out-of-range attrs', () => {
    const [callout] = buildLessonNodes([{ type: 'callout', variant: 'purple', title: 'T' }]);
    expect(callout.attrs?.variant).toBe('note');
    const [check] = buildLessonNodes([{ type: 'knowledgeCheck', question: 'Q', options: ['a', 'b'], correctIndex: 9 }]);
    expect(check.attrs?.correctIndex).toBe(0);
  });

  it('accepts the names a model reaches for instead of the canonical type', () => {
    expect(buildLessonNodes([{ type: 'flashcards', parts: [{ front: 'F', back: 'B' }] }])[0].type).toBe('flipCardDeck');
    expect(buildLessonNodes([{ type: 'stepper', parts: [{ title: 'S' }] }])[0].type).toBe('stepper');
    expect(buildLessonNodes([{ type: 'quiz', question: 'Q', options: ['a', 'b'] }])[0].type).toBe('knowledgeCheck');
  });

  it('builds a doc with an empty paragraph rather than an invalid empty doc', () => {
    expect(buildLessonDoc([])).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
  });
});

describe('lessonBlockSchema (the generators cannot skip a response schema)', () => {
  const branches = (lessonBlockSchema() as any).anyOf as any[];
  const byType: Record<string, any> = Object.fromEntries(branches.map((b) => [b.properties.type.enum[0], b]));

  it('has one branch per advertised block type', () => {
    expect(Object.keys(byType).sort()).toEqual([...AI_BLOCK_TYPES].sort());
  });

  it('requires the field each block carries its content in', () => {
    // Left optional, the model answers with a plausible field from another block type and
    // omits the real one -- a promptBlock with a title and no prompt, tabs with no bodies.
    for (const [type, branch] of Object.entries(byType)) {
      expect(branch.required.filter((r: string) => r !== 'type').length, `${type} requires nothing`).toBeGreaterThan(0);
      const parts = branch.properties.parts;
      if (parts) expect(parts.items.required.length, `${type} sections require nothing`).toBeGreaterThan(0);
    }
    expect(byType.promptBlock.required).toContain('prompt');
    expect(byType.knowledgeCheck.required).toContain('options');
    expect(byType.tabs.properties.parts.items.required).toContain('body');
    expect(byType.flipCards.properties.parts.items.required).toEqual(['front', 'back']);
  });

  it('builds a valid lesson node from each branch shape', () => {
    for (const type of Object.keys(byType)) {
      expect(buildLessonNodes([SAMPLES[type].block]).length, `${type} sample does not convert`).toBe(1);
    }
  });
});

describe('block icons', () => {
  it('keeps a known icon key on callouts and on each section', () => {
    const [callout] = buildLessonNodes([{ type: 'callout', variant: 'tip', title: 'T', text: 'B', icon: 'warning' }]);
    expect(callout.attrs?.icon).toBe('warning');
    const [steps] = buildLessonNodes([{ type: 'stepCards', parts: [{ title: 'Clean', icon: 'clean', body: 'B' }] }]);
    expect(steps.content?.[0]?.attrs?.icon).toBe('clean');
    const [timeline] = buildLessonNodes([{ type: 'timeline', parts: [{ date: 'Week 1', title: 'T', icon: 'database', body: 'B' }] }]);
    expect(timeline.content?.[0]?.attrs?.icon).toBe('database');
    const [tabs] = buildLessonNodes([{ type: 'tabs', parts: [{ label: 'Excel', icon: 'excel', body: 'B' }] }]);
    expect(tabs.content?.[0]?.attrs?.icon).toBe('excel');
    const [accordion] = buildLessonNodes([{ type: 'accordion', parts: [{ title: 'S', icon: 'tip', body: 'B' }] }]);
    expect(accordion.content?.[0]?.attrs?.icon).toBe('tip');
    const [guided] = buildLessonNodes([{ type: 'guidedSteps', parts: [{ title: 'Load', icon: 'excel', body: 'B' }] }]);
    expect(guided.content?.[0]?.attrs?.icon).toBe('excel');
  });

  it('drops an invented key instead of storing it', () => {
    const [steps] = buildLessonNodes([{ type: 'stepCards', parts: [{ title: 'S', icon: 'spreadsheet-magic', body: 'B' }] }]);
    expect(steps.content?.[0]?.attrs?.icon).toBe('');
  });

  it('stores a flip card with no icon the way the editor does', () => {
    const [deck] = buildLessonNodes([{ type: 'flipCards', parts: [{ front: 'F', back: 'B' }, { front: 'G', back: 'C', icon: 'brain' }] }]);
    expect(deck.content?.map((card) => card.attrs?.icon)).toEqual(['none', 'brain']);
  });

  it('lists every icon key in the guide', () => {
    expect(LESSON_BLOCK_GUIDE).toContain('chart-bar, chart-line');
    expect(LESSON_BLOCK_GUIDE).toContain('mobile-money');
  });
});

describe('icon grid', () => {
  it('builds items with icons, a heading and a style, and drops items with no title', () => {
    const [grid] = buildLessonNodes([{
      type: 'iconGrid', title: 'What you will learn', style: 'compact',
      parts: [{ icon: 'table', title: 'Tables', body: 'Structure data' }, { icon: 'made-up', title: 'Charts' }, { icon: 'sum', body: 'no title' }],
    }]);
    expect(grid.attrs).toMatchObject({ title: 'What you will learn', style: 'compact', columns: '2' });
    expect(grid.content?.map((item) => item.attrs)).toEqual([
      { icon: 'table', title: 'Tables', text: 'Structure data' },
      { icon: '', title: 'Charts', text: '' },
    ]);
  });

  it('falls back to the cards style and skips a grid with no usable items', () => {
    expect(buildLessonNodes([{ type: 'iconGrid', style: 'other', parts: [{ title: 'A' }] }])[0].attrs?.style).toBe('cards');
    expect(buildLessonNodes([{ type: 'iconGrid', parts: [{ body: 'x' }] }])).toEqual([]);
  });
});

describe('chart', () => {
  const block: AiBlock = {
    type: 'chart', layout: 'two', title: 'Sales', category: 'Region', unit: 'GHS', series: ['Q2', 'Q3'],
    data: [{ label: 'Accra', values: [62, 70] }, { label: 'Kumasi', values: [58, 60] }, { label: 'Bad', values: [-1, 2] }],
    charts: [{ caption: 'Cut', chart: 'column', axisMin: 45 }, { caption: 'Zero', chart: 'pie', colours: 'nonsense' }],
    takeaway: 'Cut axes exaggerate.',
  };

  it('builds two charts from one table and drops rows with negative values', () => {
    const [node] = buildLessonNodes([block]);
    const chart = (node.attrs as { chart: { layout: string; table: { cat: string; columns: { name: string; unit: string }[]; rows: { label: string }[] }; charts: { caption: string; spec: { type: string; axisMin: number; colours: string; legend: boolean } }[]; takeaway: string } }).chart;
    expect(node.type).toBe('lessonChart');
    expect(chart.layout).toBe('two');
    expect(chart.table.cat).toBe('Region');
    expect(chart.table.columns).toEqual([{ name: 'Q2', unit: 'GHS' }, { name: 'Q3', unit: 'GHS' }]);
    expect(chart.table.rows.map((r) => r.label)).toEqual(['Accra', 'Kumasi']);
    expect(chart.charts.map((c) => c.caption)).toEqual(['Cut', 'Zero']);
    expect(chart.charts[0].spec).toMatchObject({ type: 'column', axisMin: 45, colours: 'one', legend: true });
    expect(chart.charts[1].spec).toMatchObject({ type: 'pie', colours: 'rainbow', legend: true });
    expect(chart.takeaway).toBe('Cut axes exaggerate.');
  });

  it('shows one chart when only one is given, and skips a chart with fewer than two rows', () => {
    const one = buildLessonNodes([{ ...block, layout: 'two', charts: [{ caption: 'Only', chart: 'bar' }] }])[0];
    expect((one.attrs as { chart: { layout: string } }).chart.layout).toBe('one');
    expect(buildLessonNodes([{ ...block, data: [{ label: 'A', values: [1] }] }])).toEqual([]);
  });
});
