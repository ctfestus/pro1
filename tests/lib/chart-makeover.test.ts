import { describe, it, expect } from 'vitest';

import {
  LAST_ROW, trendOf, aggFor, cardOf, compareOptions, fmtAmt, startCompare, passes,
  CHART_INK, canStack,
  baseCard, cardData, managerReply, fmtNum, normalizeSpec, cellsFromText, changeGroups, cmpKey, colsOf, dataOf, emptyLearnerVersion, exampleMakeover, fixChecks, goodCard, goodSpec,
  growthOf, headlineReview, markedChecks, missingRefs, normalizeLearnerVersion, normalizeMakeover, parseAmt, renameInMakeover, scoreOf, seriesOf, tableFromCells, tableOf, targetOf, unitMoney,
  type ChartMakeover, type LearnerVersion,
} from '@/lib/chart-makeover';
import { validateVirtualExperienceForPublish } from '@/lib/virtual-experience-validation';

/** The example with a good version that fixes the one chart. */
function oneChart(): ChartMakeover {
  const m = exampleMakeover();
  return { ...m, good: { ...m.good, specs: { c0: { ...m.one.spec!, type: 'bar', sort: 'desc', axisMin: 0, colours: 'focus', focus: 'Greater Accra', legend: false, labels: false, frame: false, background: false, title: 'Greater Accra drove Q3' } } } };
}

describe('chart makeover format settings', () => {
  it('formats numbers plain, with commas or short', () => {
    expect(fmtNum(1840, 'plain')).toBe('1840');
    expect(fmtNum(1840, 'comma')).toBe('1,840');
    expect(fmtNum(1840, 'short')).toBe('1.8K');
    expect(fmtNum(412, 'short')).toBe('412');
    expect(fmtNum(0.9, 'short')).toBe('0.9');
    expect(fmtNum(0.25, 'short')).toBe('0.25');
    expect(fmtNum(2_450_000, 'short')).toBe('2.5M');
  });

  it('reads an older saved chart with the settings it always had', () => {
    const s = normalizeSpec({ type: 'bar' });
    expect([s.fmt, s.labelPos, s.legendPos, s.axisTitles, s.fontSize, s.lineW, s.markers, s.tint]).toEqual(['plain', 'outside', 'top', false, 'medium', 'medium', true, '']);
  });

  it('turns a format change in the good version into a check learners can meet', () => {
    const m = exampleMakeover();
    m.good.specs = { c0: { ...m.one.spec!, fmt: 'short', tint: '#0F9D8A' } };
    const checks = markedChecks(m);
    expect(checks.map(x => x.c.key)).toEqual(['fmt', 'tint']);
    const lv: LearnerVersion = { ...emptyLearnerVersion(), specs: { c0: { ...m.one.spec!, fmt: 'short' } } };
    expect(fixChecks(m, lv).map(c => [c.text, c.pass])).toEqual([['Show numbers in short form, such as 1.8K', true], ['Use teal as the main colour', false]]);
  });

  it('reads an older saved chart with no note and no reference line', () => {
    const s = normalizeSpec({ type: 'bar' });
    expect([s.note, s.noteOn, s.refLine, s.refValue, s.refLabel]).toEqual(['', '', 'none', 0, '']);
  });

  it('marks a note on the right item, whatever its wording, and a reference line by kind and value', () => {
    const m = exampleMakeover();
    m.good.specs = { c0: { ...m.one.spec!, note: 'Biggest region', noteOn: 'Greater Accra', refLine: 'value', refValue: 300, refLabel: 'Target' } };
    expect(markedChecks(m).map(x => x.c.key)).toEqual(['note', 'ref']);
    const mine = (p: Partial<typeof m.one.spec>) => fixChecks(m, { ...emptyLearnerVersion(), specs: { c0: { ...m.one.spec!, ...p } } }).map(c => c.pass);
    expect(mine({ note: 'Led Q3', noteOn: 'Greater Accra', refLine: 'value', refValue: 300 })).toEqual([true, true]);
    expect(mine({ note: 'Led Q3', noteOn: 'Ashanti', refLine: 'average' })).toEqual([false, false]);
    expect(fixChecks(m, emptyLearnerVersion()).map(c => c.text)).toEqual(['Add a note on Greater Accra', 'Add a reference line at 300']);
  });

  it('marks colours set on single items by the colour each item shows, however it was set', () => {
    const m = exampleMakeover();
    m.good.specs = { c0: { ...m.one.spec!, fills: { 'Greater Accra': '#E8730C', Volta: 'grey' } } };
    expect(markedChecks(m).map(x => x.c.key)).toEqual(['fills']);
    expect(fixChecks(m, emptyLearnerVersion()).map(c => c.text)).toEqual(['Colour Greater Accra orange and Volta grey']);
    const mine = (p: Partial<typeof m.one.spec>) => fixChecks(m, { ...emptyLearnerVersion(), specs: { c0: { ...m.one.spec!, ...p } } })[0].pass;
    expect(mine({ fills: { 'Greater Accra': '#E8730C', Volta: 'grey' } })).toBe(true);
    // Highlight with an orange main colour greys Volta and colours Greater Accra orange: the same picture.
    expect(mine({ colours: 'focus', focus: 'Greater Accra', tint: '#E8730C' })).toBe(true);
    expect(mine({ fills: { 'Greater Accra': '#D64554', Volta: 'grey' } })).toBe(false);
  });

  it('keeps standard and custom colours on single items from saved work, and drops anything else', () => {
    expect(normalizeSpec({ type: 'bar', fills: { Volta: 'grey', Ashanti: '#123456', Central: 'red', '': 'grey' } }).fills).toEqual({ Volta: 'grey', Ashanti: '#123456' });
    expect(normalizeSpec({ tint: '#7c3aed' }).tint).toBe('#7c3aed');
    expect(normalizeSpec({ tint: 'purple' }).tint).toBe('');
  });

  it('reads the subtitle, value axis and pie label settings, defaulting for older saved charts', () => {
    expect(normalizeSpec({ type: 'column' })).toMatchObject({ hideAxis: false, pieLabel: 'pct' });
    expect(normalizeSpec({ type: 'column' }).subtitle).toBeUndefined();
    expect(normalizeSpec({ type: 'pie', subtitle: '', hideAxis: true, pieLabel: 'catVal' })).toMatchObject({ subtitle: '', hideAxis: true, pieLabel: 'catVal' });
    expect(normalizeSpec({ pieLabel: 'everything' }).pieLabel).toBe('pct');
  });

  it('starts the main colour check off when the good version uses a custom colour', () => {
    const m = exampleMakeover();
    m.good.specs = { c0: { ...m.one.spec!, tint: '#0F9D8A' } };
    expect(markedChecks(m).map(x => x.c.key)).toEqual(['tint']);
    m.good.specs = { c0: { ...m.one.spec!, tint: '#7c3aed' } };
    expect(markedChecks(m)).toEqual([]);
    expect(changeGroups(m)[0].items.map(c => c.text)).toEqual(['Main colour: Blue to Custom colour']);
  });

  it('starts the item colour check off when an item uses a custom colour', () => {
    const m = exampleMakeover();
    const label = tableOf(m, m.one.table)!.rows[0].label;
    m.good.specs = { c0: { ...m.one.spec!, fills: { [label]: '#E8730C' } } };
    expect(markedChecks(m).map(x => x.c.key)).toEqual(['fills']);
    m.good.specs = { c0: { ...m.one.spec!, fills: { [label]: '#7c3aed' } } };
    expect(markedChecks(m)).toEqual([]);
  });
});

describe('chart makeover checks', () => {
  it('lists each change between the bad and the good chart, with the title off by default', () => {
    const m = oneChart();
    const items = changeGroups(m)[0].items.map(c => c.key);
    expect(items).toEqual(['type', 'sort', 'axis', 'colour', 'legend', 'labels', 'frame', 'background', 'title']);
    expect(markedChecks(m).map(x => x.c.key)).not.toContain('title');
  });

  it('marks an untouched version as failing every check and the good version as passing them', () => {
    const m = oneChart();
    expect(fixChecks(m, emptyLearnerVersion()).every(c => !c.pass)).toBe(true);
    const fixed: LearnerVersion = { ...emptyLearnerVersion(), specs: { c0: goodSpec(m, m.one) } };
    expect(fixChecks(m, fixed).every(c => c.pass)).toBe(true);
    expect(scoreOf(fixChecks(m, fixed))).toBe(100);
  });

  it('accepts another chart type when the instructor allows it', () => {
    const m = oneChart();
    const lv: LearnerVersion = { ...emptyLearnerVersion(), specs: { c0: { ...goodSpec(m, m.one), type: 'column' } } };
    const typeCheck = () => fixChecks(m, lv)[0];
    expect(typeCheck().pass).toBe(false);
    m.also = { 'c0:type': ['column'] };
    expect(typeCheck().pass).toBe(true);
  });

  it('marks a highlight by what the chart shows, not only the Highlight setting', () => {
    const m = oneChart();
    const colour = (p: Partial<typeof m.one.spec>) => {
      const lv: LearnerVersion = { ...emptyLearnerVersion(), specs: { c0: { ...goodSpec(m, m.one), ...p } } };
      return fixChecks(m, lv).find(c => c.key === 'c0:colour')!.pass;
    };
    expect(colour({})).toBe(true);
    // A second item filled red: two items in colour, so not "the only item in colour".
    expect(colour({ fills: { Ashanti: '#D64554' } })).toBe(false);
    // The highlighted item filled grey: nothing stands out.
    expect(colour({ fills: { 'Greater Accra': 'grey' } })).toBe(false);
    // A different hue on the highlighted item still highlights it; the hue is the main colour's check.
    expect(colour({ fills: { 'Greater Accra': '#E8730C' } })).toBe(true);
    expect(colour({ focus: 'Ashanti' })).toBe(false);
  });

  it('switching a check off leaves it out of the score', () => {
    const m = oneChart();
    const before = markedChecks(m).length;
    m.marks = { 'c0:legend': false };
    expect(markedChecks(m)).toHaveLength(before - 1);
  });

  it('marks dashboard visuals by name, including one to delete', () => {
    const m = { ...exampleMakeover(), mode: 'dash' as const };
    const labels = fixChecks(m, emptyLearnerVersion()).map(c => c.text);
    expect(labels).toEqual(['GHS 1.14m Q3 sales: show growth of 6% up vs Q2 on this card', '7,950 Q3 orders: remove this visual']);
    const lv: LearnerVersion = { ...emptyLearnerVersion(), removed: { k2: true }, cards: { k1: { cmp: 'growth', cmpValue: '+6', cmpLabel: 'VS Q2' } } };
    expect(fixChecks(m, lv).every(c => c.pass)).toBe(true);
  });
});

describe('chart makeover data and cards', () => {
  const m = exampleMakeover();
  const region = tableOf(m, 'region')!;

  it('draws the category and the first number, and a scatter plots two numbers', () => {
    const t = m.one;
    expect(colsOf(t, region, 'column')).toEqual(['Region', 'Sales']);
    expect(dataOf(t, region, 'scatter').rows[0]).toMatchObject({ l: 'Ashanti', v: 268, x: 1840 });
    expect(dataOf({ ...t, cols: ['Region'] }, region, 'column').ok).toBe(false);
    expect(dataOf({ ...t, cols: ['Region', 'Orders'] }, region, 'bar')).toMatchObject({ ok: true, valueName: 'Orders', unit: 'Orders' });
  });

  it('sums money in its unit, counts text and keeps a custom label', () => {
    expect(unitMoney('GHS thousand, Q3 2026')).toEqual({ cur: 'GHS', scale: 1000 });
    expect(cardData({ id: 'k', kind: 'kpi', w: 2, table: 'region', field: 'Sales', agg: 'sum' }, region)).toMatchObject({ value: 'GHS 1.14m', label: 'Sum of Sales', amt: 1140000 });
    expect(cardData({ id: 'k', kind: 'kpi', w: 2, table: 'region', field: 'Region', agg: 'sum', label: 'Regions' }, region)).toMatchObject({ value: '8', label: 'Regions' });
    expect(cardData({ id: 'k', kind: 'kpi', w: 2, table: 'region', field: 'Orders', agg: 'avg' }, region).value).toBe('994');
  });

  it('reads growth from the sign and works out a target', () => {
    expect(growthOf({ cmpValue: '-4%' })).toMatchObject({ ok: true, n: -4, txt: '4% down' });
    expect(growthOf({ cmpValue: '0' })).toMatchObject({ ok: true, txt: 'No change' });
    expect(growthOf({ cmpValue: 'soon' }).ok).toBe(false);
    expect(parseAmt('GHS 1.2m')).toBe(1200000);
    expect(parseAmt('950k')).toBe(950000);
    expect(targetOf({ cmpValue: 'GHS 1.2m', amt: 1140000, cur: 'GHS' })).toMatchObject({ ok: true, pct: 95, good: false, txt: 'GHS 1.20m' });
  });

  it('treats the same comparison typed two ways as one', () => {
    const k1 = m.tiles[0];
    const a = goodCard(m, k1), b = { ...baseCard(k1, region), cmp: 'growth' as const, cmpValue: '+6', cmpLabel: ' vs q2 ' };
    expect(cmpKey(a)).toBe(cmpKey(b));
  });
});

describe('chart makeover tables', () => {
  it('reads a paste with a header, units and thousands separators', () => {
    const t = tableFromCells(cellsFromText('Region\tSales (GHS thousand)\tOrders\nAshanti\t1,268\t40\nVolta\tGHS 49\t7'), 't1', 'Sales')!;
    expect(t.cat).toBe('Region');
    expect(t.columns).toEqual([{ name: 'Sales', unit: 'GHS thousand' }, { name: 'Orders', unit: '' }]);
    expect(t.rows).toEqual([{ label: 'Ashanti', values: [1268, 40] }, { label: 'Volta', values: [49, 7] }]);
  });

  it('reads numbers without a header and refuses text only', () => {
    expect(tableFromCells(cellsFromText('A,1\nB,2'), 't', 'x')?.columns).toEqual([{ name: 'Value 1', unit: '' }]);
    expect(tableFromCells(cellsFromText('Only text'), 't', 'x')).toBeNull();
  });

  it('normalizes saved data it cannot trust', () => {
    const m = normalizeMakeover({ mode: 'dash', tables: [{ id: 'a', columns: [{ name: 'V' }], rows: [{ label: 'x', values: ['7'] }] }], tiles: [{ kind: 'chart', spec: { type: 'radar' } }], headline: 'shout' });
    expect(m.tables[0].rows[0].values).toEqual([0]);
    expect(m.tiles[0].spec?.type).toBe('column');
    expect(m.headline).toBe('pick');
    expect(normalizeMakeover(null).tables.length).toBe(2);
  });
});

describe('chart makeover validation', () => {
  const config = (req: Record<string, unknown>) => ({
    company: 'AFC', role: 'Analyst', tagline: 'Fix charts.',
    modules: [{ id: 'm1', title: 'Charts', lessons: [{ id: 'l1', title: 'Fix it', body: '<p>Go.</p>', requirements: [{ id: 'r', type: 'chart_makeover', label: 'Fix the chart', ...req }] }] }],
  });

  it('accepts the example', () => {
    expect(validateVirtualExperienceForPublish(config({ description: 'Please fix this.', makeover: exampleMakeover() }))).toEqual([]);
  });

  it('flags a missing brief, repeated labels, negative values and an empty right headline', () => {
    const m = exampleMakeover();
    m.tables[0].rows[1] = { label: 'Ashanti', values: [-5, 1] };
    m.heads = ['One', ''];
    m.right = 1;
    const messages = validateVirtualExperienceForPublish(config({ description: '', makeover: m })).map(i => i.message);
    expect(messages).toEqual(expect.arrayContaining([
      'Module 1, mission 1, task 1 needs a brief.',
      'Module 1, mission 1, task 1: Row labels in Sales by region must be different.',
      'Module 1, mission 1, task 1: Values in Sales by region must be numbers of zero or more.',
      'Module 1, mission 1, task 1 needs at least two headlines and a right one.',
    ]));
  });
});

describe('chart makeover manager reply', () => {
  const attempt = (m: ChartMakeover, pass: boolean[], head?: boolean) => {
    const checks = fixChecks(m, emptyLearnerVersion()).map((c, i) => ({ ...c, pass: pass[i] ?? false }));
    const all = head === undefined ? checks : [...checks, { text: 'Picked the right headline', pass: head, key: 'headline' }];
    const score = scoreOf(all);
    return { version: emptyLearnerVersion(), pick: -1, write: '', score, passed: score >= 70, checks: all };
  };

  it('praises a full fix and has nothing left to ask', () => {
    const m = oneChart();
    const n = fixChecks(m, emptyLearnerVersion()).length;
    const r = managerReply(m, attempt(m, Array(n).fill(true), true));
    expect(r.opening).toMatch(/ready to send/);
    expect(r.close).toBe('');
    expect(r.headline).toMatch(/makes the point/);
  });

  it('points to what is still open and asks for another look when it does not pass', () => {
    const m = oneChart();
    const r = managerReply(m, attempt(m, [true], false));
    expect(r.opening).toMatch(/not ready to send/);
    expect(r.works).toBe('I like the chart type.');
    expect(r.headline).toMatch(/does not make the point/);
    expect(r.close).toMatch(/checklist and send it back/);
  });

  it('leaves the headline out when the task has none', () => {
    const m = oneChart();
    expect(managerReply(m, attempt(m, [])).headline).toBe('');
  });
});

describe('headlineReview', () => {
  it('sets the AI review fields only for a written headline', () => {
    const m = normalizeMakeover({ headline: 'write', point: 'Greater Accra led Q3' });
    expect(headlineReview(m)).toMatchObject({ aiReview: true, expectedAnswer: 'Greater Accra led Q3' });
    expect(headlineReview({ ...m, headline: 'pick' })).toEqual({ aiReview: undefined, expectedAnswer: undefined, context: undefined });
  });
});

describe('text boxes', () => {
  const withText = (): ChartMakeover => {
    const m = exampleMakeover();
    return { ...m, mode: 'dash', tiles: [{ id: 'x1', kind: 'text', w: 3, table: '', label: 'Board notes', textSize: 'large' }, ...m.tiles] };
  };

  it('keeps text boxes and their words when saved', () => {
    const m = normalizeMakeover(JSON.parse(JSON.stringify(withText())));
    expect(m.tiles[0]).toMatchObject({ id: 'x1', kind: 'text', label: 'Board notes', textSize: 'large', table: '' });
    const l = normalizeLearnerVersion({ ...emptyLearnerVersion(), added: [{ id: 'x9', kind: 'chart', label: 'Mine' }] });
    expect(l.added?.[0]).toMatchObject({ id: 'x9', kind: 'text', label: 'Mine' });
  });

  it('never marks a text box, even when the good version removes or rewords it', () => {
    const m = withText();
    const before = changeGroups(m).length;
    const changed: ChartMakeover = { ...m, good: { ...m.good, removed: { ...m.good.removed, x1: true }, cards: { ...m.good.cards, x1: { label: 'New words' } }, added: [{ id: 'x2', kind: 'text', w: 3, table: '', label: 'Added' }] } };
    expect(changeGroups(changed).length).toBe(before);
    expect(changeGroups(changed).some(g => g.id === 'x1' || g.id === 'x2')).toBe(false);
    expect(missingRefs(changed)).toEqual([]);
  });

  it('counts an added text box as a change in the manager reply', () => {
    const m = oneChart();
    const checks = fixChecks(m, emptyLearnerVersion()).map(c => ({ ...c, pass: false }));
    const a = { version: emptyLearnerVersion(), pick: -1, write: '', score: 0, passed: false, checks };
    const added = { ...a, version: { ...a.version, added: [{ id: 'x1', kind: 'text' as const, w: 6, table: '', label: 'Note' }] } };
    expect(managerReply(m, a).opening).toMatch(/still reads much like/);
    expect(managerReply(m, added).opening).toMatch(/moving in the right direction/);
  });
});

describe('chart makeover series', () => {
  /** The example's one chart showing Sales and Orders as two series in one unit, so they can stack: stacked when sent,
   *  clustered in the good version. */
  function twoSeries(): ChartMakeover {
    const m = exampleMakeover();
    m.tables = m.tables.map(t => (t.id === m.one.table ? { ...t, columns: t.columns.map(c => ({ ...c, unit: 'GHS thousand' })) } : t));
    const tbl = tableOf(m, m.one.table)!;
    m.one = { ...m.one, cols: [tbl.cat, 'Sales', 'Orders'], spec: { ...m.one.spec!, type: 'column', stacked: true, colours: 'rainbow', fills: {} } };
    m.good.specs = { c0: { ...m.one.spec!, stacked: false, colours: 'one', seriesFills: { Sales: 'grey' } } };
    return m;
  }
  const mine = (m: ChartMakeover, p: Partial<NonNullable<ChartMakeover['one']['spec']>>) => fixChecks(m, { ...emptyLearnerVersion(), specs: { c0: { ...m.one.spec!, ...p } } }).map(c => c.pass);

  it('draws two or more number fields as series on column, bar, line and area charts only', () => {
    const m = twoSeries(), tbl = tableOf(m, m.one.table);
    expect(seriesOf(m.one, tbl, 'column')?.names).toEqual(['Sales', 'Orders']);
    expect(seriesOf(m.one, tbl, 'column')?.vals[0]).toEqual(tbl!.rows[0].values.slice(0, 2));
    expect(seriesOf(m.one, tbl, 'pie')).toBeNull();
    expect(seriesOf({ ...m.one, cols: [tbl!.cat, 'Sales'] }, tbl, 'column')).toBeNull();
  });

  it('checks stacked or clustered as the visual type and the series colours, not colours the chart does not draw', () => {
    const m = twoSeries();
    expect(changeGroups(m)[0].items.map(c => c.text)).toEqual(['Visual type: Stacked column to Clustered column', 'Series colours: default to Sales grey']);
    expect(mine(m, {})).toEqual([false, false]);
    expect(mine(m, { stacked: false })).toEqual([true, false]);
    expect(mine(m, { stacked: false, seriesFills: { Sales: 'grey' } })).toEqual([true, true]);
    expect(mine(m, { stacked: false, seriesFills: { Sales: 'grey', Orders: '' } })).toEqual([true, false]);
  });

  it('keeps the old type check on a chart with one series and starts a custom series colour unchecked', () => {
    const m = twoSeries();
    m.good.specs.c0 = { ...m.good.specs.c0, seriesFills: { Sales: '#7c3aed' } };
    expect(markedChecks(m).map(x => x.c.key)).toEqual(['type']);
    m.one = { ...m.one, cols: undefined };
    expect(changeGroups(m)[0].items.map(c => c.text)).toEqual(['Colours: a colour per item to one colour']);
  });

  it('passes a series colour picked by hand that matches the one drawn, and fails a chart type that draws no series', () => {
    const m = twoSeries();
    // Orders keeps the default palette colour in the good version; the same colour picked with the custom swatch looks the same.
    expect(mine(m, { stacked: false, seriesFills: { Sales: 'grey', Orders: CHART_INK.light.cat[1].toUpperCase() } })).toEqual([true, true]);
    expect(mine(m, { stacked: false, seriesFills: { Sales: 'grey', Orders: CHART_INK.dark.cat[1] } })).toEqual([true, true]);
    // A pie draws no series, so it cannot show the series colours, whatever is stored.
    expect(mine(m, { type: 'pie', seriesFills: { Sales: 'grey' } })[1]).toBe(false);
  });

  it('stacks only fields in the same unit', () => {
    const m = exampleMakeover(), tbl = tableOf(m, m.one.table)!;
    expect(canStack(tbl, ['Sales', 'Orders'])).toBe(false);
    expect(canStack({ ...tbl, columns: [{ name: 'Sales', unit: 'GHS thousand' }, { name: 'Orders', unit: 'ghs thousand ' }] }, ['Sales', 'Orders'])).toBe(true);
  });

  it('grades fields in different units as clustered, as they are drawn, whatever the stacked setting says', () => {
    // The example's own units: Sales in GHS thousand, Orders a count. A stacked setting still draws clustered.
    const m = twoSeries(), ex = exampleMakeover();
    m.tables = ex.tables;
    expect(changeGroups(m)[0].items.map(c => c.text)).toEqual(['Series colours: default to Sales grey']);
    m.good.specs.c0 = { ...m.good.specs.c0, type: 'bar' };
    expect(mine(m, { type: 'bar', stacked: true })[0]).toBe(true);
    expect(mine(m, { type: 'bar', stacked: false })[0]).toBe(true);
  });

  it('moves series colours to a renamed column', () => {
    const m = twoSeries();
    const r = renameInMakeover(m, tableOf(m, m.one.table)!.id, 'column', 'Sales', 'Revenue');
    expect(r.one.cols).toContain('Revenue');
    expect(r.good.specs.c0.seriesFills).toEqual({ Revenue: 'grey' });
  });
});

describe('the good version keeps its own layout', () => {
  it('saves where the instructor moved visuals, and drops broken places', () => {
    const m = exampleMakeover();
    const pos = { c1: { x: 8, y: 16, w: 640, h: 400 } };
    const out = normalizeMakeover({ ...m, good: { ...m.good, pos: { ...pos, c2: { x: 'left' } } } });
    expect(out.good.pos).toEqual(pos);
    expect(normalizeMakeover(m).good.pos).toBeUndefined();
  });
});

describe('number cards from the data', () => {
  const month = { id: 'm', name: 'By month', cat: 'Month', columns: [{ name: 'Sales', unit: '$ thousand' }, { name: 'Orders', unit: '' }, { name: 'Budget', unit: '$ thousand' }], rows: [['Jan', 352, 10, 340], ['Jul', 372, 12, 375], ['Aug', 381, 9, 390]].map(([label, ...values]) => ({ label: String(label), values: values as number[] })) };
  const card = { id: 'k', kind: 'kpi' as const, w: 2, table: 'm', field: 'Sales', agg: 'sum' as const };

  it('shows the latest row and compares the same row of a budget column', () => {
    const k = cardOf(card, month, { row: LAST_ROW, cmp: 'target', cmpFrom: 'col:Budget' });
    expect(k).toMatchObject({ value: '$381k', of: 'Aug', cmpLabel: 'Budget', cmpAmt: 390000 });
    expect(targetOf(k)).toMatchObject({ pct: 98, state: 'near', good: false });
    expect(targetOf(cardOf(card, month, { cmp: 'target', cmpFrom: 'col:Budget' }))).toMatchObject({ amt: 1105000, state: 'good' });
  });

  it('works out the change from an earlier row, and offers none for a total', () => {
    expect(growthOf(cardOf(card, month, { row: LAST_ROW, cmp: 'growth', cmpFrom: 'prev' }))).toMatchObject({ n: 2.4, txt: '2.4% up', good: true });
    expect(compareOptions(card, month, 'growth', { row: LAST_ROW }).map(o => o.from)).toEqual(['prev', 'first', 'col:Budget']);
    expect(compareOptions(card, month, 'growth').map(o => o.from)).toEqual(['col:Budget']);
    expect(growthOf(cardOf(card, month, { cmp: 'growth', cmpFrom: 'prev' })).ok).toBe(false);
  });

  it('starts from the data only when it clearly has what is needed', () => {
    expect(startCompare(card, month, 'target')).toMatchObject({ cmpFrom: 'col:Budget' });
    expect(startCompare(card, month, 'growth')).toMatchObject({ cmpFrom: '' });
  });

  it('reads a cost as good when it is lower', () => {
    const k = { amt: 90, cur: '', cmpValue: '100' };
    expect(targetOf({ ...k, lowGood: true })).toMatchObject({ state: 'good' });
    expect(targetOf(k)).toMatchObject({ state: 'near' });
    expect(targetOf({ ...k, amt: 40 })).toMatchObject({ state: 'bad' });
    expect(targetOf({ ...k, amt: 105, lowGood: true })).toMatchObject({ state: 'near' });
    expect(growthOf({ cmpValue: '-4%', lowGood: true })).toMatchObject({ good: true });
  });

  it('keeps percentages and decimals', () => {
    expect([fmtAmt(12.4, '%'), fmtAmt(4.6, ''), fmtAmt(4.6, '$'), fmtAmt(7950, ''), fmtAmt(1141000, '$', 1), fmtAmt(8, '%', 1)]).toEqual(['12.4%', '4.6', '$4.60', '7,950', '$1.1m', '8.0%']);
    const pct = { id: 'p', name: '', cat: 'Month', columns: [{ name: 'Margin', unit: '%' }], rows: [{ label: 'Jan', values: [10] }, { label: 'Feb', values: [12.4] }] };
    expect(growthOf(cardOf({ ...card, field: 'Margin' }, pct, { row: LAST_ROW, cmp: 'growth', cmpFrom: 'prev' }))).toMatchObject({ show: '2.4 points' });
    expect(aggFor(pct.columns[0])).toBe('avg');
  });

  it('accepts a comparison that comes to the same, typed or from the data', () => {
    const base = exampleMakeover(), m = { ...base, mode: 'dash' as const, tables: [month], tiles: [card], good: { ...base.good, removed: {}, cards: { k: { row: LAST_ROW, cmp: 'growth' as const, cmpFrom: 'prev', lowGood: true } } } };
    const keys = (k: object) => markedChecks(m).filter(({ g, c }) => passes(m, { ...emptyLearnerVersion(), cards: { k } }, g, c)).map(({ c }) => c.key);
    expect(markedChecks(m).map(({ c }) => c.key)).toEqual(['value', 'cmp', 'low']);
    expect(keys({ row: 'Aug', cmp: 'growth', cmpValue: '2.4' })).toEqual(['value', 'cmp']);
    expect(keys({ row: LAST_ROW, cmp: 'growth', cmpFrom: 'first' })).toEqual(['value']);
    expect(keys({ row: LAST_ROW, cmp: 'growth', cmpFrom: 'prev', lowGood: true })).toEqual(['value', 'cmp', 'low']);
  });

  it('keeps settings on save, follows a renamed column, and reports a missing one', () => {
    const base = exampleMakeover(), m = normalizeMakeover({ ...base, mode: 'dash', tables: [month], tiles: [{ ...card, row: 'Aug', dec: 1 }], good: { ...base.good, removed: {}, specs: {}, cards: { k: { cmp: 'target', cmpFrom: 'col:Budget', lowGood: true } } } })!;
    expect(m.tiles[0]).toMatchObject({ row: 'Aug', dec: 1 });
    const n = renameInMakeover(renameInMakeover(m, 'm', 'column', 'Budget', 'Plan'), 'm', 'label', 'Aug', 'August');
    expect([n.good.cards.k.cmpFrom, n.tiles[0].row]).toEqual(['col:Plan', 'August']);
    expect(missingRefs(n).join()).toMatch(/Plan.*not in/);
  });
});

describe('a card for one row', () => {
  it('has no trend when its table is not by period', () => {
    const m = exampleMakeover(), card = { id: 'k', kind: 'kpi' as const, w: 2, table: 'region', field: 'Sales' };
    expect(trendOf(m, card, { trend: 'area' })).not.toBeNull();
    expect(trendOf(m, card, { trend: 'area', row: m.tables[0].rows[0].label })).toBeNull();
  });
});
