// The ready-made stories an instructor starts a Scroll story from. Loaded only when they open the
// choice, so learners never download them. Their pictures are in public/scroll-story.

import { newTopic, normalizeScrollStory, storyChart as chart, TOPIC_COLORS, type ScrollStoryData, type StorySide, type StoryTopic } from '@/lib/scroll-story';
import { normalizeLessonChart, type LessonChartData } from '@/lib/lesson-chart';

const pic = (name: string) => `/scroll-story/${name}.svg`;
const topic = (color: number, name: string, icon: string, visual: string | LessonChartData, notes: [string, string?][], alt = ''): Partial<StoryTopic> =>
  ({ name, icon, color: TOPIC_COLORS[color], ...(typeof visual === 'string' ? { visual: 'image', image: visual, alt } : { visual: 'chart', chart: visual }), notes: notes.map(([text, on = '']) => ({ text, on })) });
const story = (title: string, heading: string, topics: Partial<StoryTopic>[], sides?: StorySide[]) => normalizeScrollStory({ title, heading, topics, compare: { on: !!sides, sides } });
const side = (name: string, image: string, text: string, title: string): StorySide => ({ name, image, title, text });

const SALES: [string, number][] = [['Jan', 42], ['Feb', 45], ['Mar', 44], ['Apr', 51], ['May', 56], ['Jun', 62]];
const REGIONS: [string, number][] = [['Lakeside', 98], ['Capital', 95], ['Midlands', 93], ['Highlands', 91]];
const unit = '$ thousand';
const JUNE: [string, number][] = [['Lakeside', 164], ['Capital', 119], ['Midlands', 103], ['Highlands', 38]];
// January in grey beside June, so the region that fell stands out from the ones that grew.
const june = chart('column', 'Sales in January and June', 'Region', unit, JUNE, { legend: true, tint: '#9aa4b2' });
const change = normalizeLessonChart({ ...june, table: { ...june.table, columns: [{ name: 'January', unit }, { name: 'June', unit }], rows: june.table.rows.map((r, i) => ({ ...r, values: [[110, 95, 70, 65][i], ...r.values] })) } });

export const STORY_EXAMPLES: { name: string; about: string; story: ScrollStoryData }[] = [
  { name: 'Looking inside a total', about: 'Break one number into parts and find the problem it hides.', story: story('Look inside the total', 'Four ways to look at the same sales', [
      topic(0, 'Sales by region', 'chart-bar', chart('column', 'June sales by region', 'Region', unit, JUNE), [['Total sales reached $424K in June, the highest month in the report.'], ['Lakeside is the largest region, with $164K.', 'Lakeside'], ['Highlands is the smallest region. The strong regions hide it in the total.', 'Highlands']]),
      topic(1, 'Highlands trend', 'decline', chart('line', 'Highlands sales, January to June', 'Month', unit, [['Jan', 65], ['Feb', 61], ['Mar', 56], ['Apr', 50], ['May', 44], ['Jun', 38]], { tint: '#c42f42', lineW: 'thick' }), [['Highlands on its own tells a different story. Sales fell from $65K to $38K.', 'Jun']]),
      topic(2, 'Share of June sales', 'chart-pie', chart('pie', 'Share of June sales', 'Region', unit, JUNE, { colours: 'rainbow' }), [['Highlands makes up 9% of June sales. In January it was 19%.', 'Highlands']]),
      topic(3, 'Change since January', 'trend', change, [['Lakeside, Capital and Midlands all grew. Together they added $111K.'], ['Highlands lost $27K. This is the exception your report must mention.', 'Highlands']]),
    ], [side('Total only', '', '"Sales grew 25% between January and June."', 'What it says'), side('Total and exception', '', '"Sales grew 25%, but Highlands fell from $65K to $38K and needs a review."', 'What it says')]) },
  { name: 'Choosing a chart', about: 'Show the same numbers as three charts, and which one answers the question.', story: story('One question, three charts', 'The same six months of sales, drawn three ways', [
      topic(0, 'As a pie chart', 'chart-pie', chart('pie', 'Sales, January to June', 'Month', unit, SALES, { colours: 'rainbow' }), [['The slices are almost the same size, so the growth is hard to see.'], ['June is the largest slice, but a pie chart does not show that sales were rising toward it.', 'Jun']]),
      topic(1, 'As a column chart', 'chart-bar', chart('column', 'Sales, January to June', 'Month', unit, SALES), [['Now you can compare the months. The columns get taller toward June.'], ['You can also see that March slipped slightly, from $45K to $44K.', 'Mar']]),
      topic(2, 'As a line chart', 'chart-line', chart('line', 'Sales, January to June', 'Month', unit, SALES), [['The line shows the direction at once. Sales rose from $42K to $62K.'], ['Most of the growth came after March. This is the point to report.', 'Mar']]),
    ], [side('Pie chart', pic('pie-chart'), 'How a total is shared between a few parts. It does not show change over time.', 'Use it to show'), side('Line chart', pic('line-chart'), 'How a number changes over time. This answers the question "Are sales growing?"', 'Use it to show')]) },
  { name: 'Right way versus wrong way', about: 'Show a misleading chart, then the honest version of it.', story: story('Same numbers, different message', 'Three steps to an honest chart', [
      topic(3, 'The wrong way', 'warning', chart('column', 'Sales by region, June', 'Region', unit, REGIONS, { axisMin: 90, labels: false }), [['Lakeside looks far ahead, and Highlands looks as if it sold almost nothing.'], ['Look at the bottom of the chart. The axis starts at 90, not at zero.', 'Highlands']]),
      topic(1, 'The right way', 'success', chart('column', 'Sales by region, June', 'Region', unit, REGIONS), [['With the axis at zero, the four regions are close to each other.'], ['Highlands sold $91K. Lakeside sold only about 8% more.', 'Highlands']]),
      topic(0, 'A clearer way', 'target', chart('bar', 'All four regions sold between $91K and $98K', 'Region', unit, REGIONS, { grid: false }), [['The title now states the message, so readers do not have to work it out.']]),
    ], [side('Axis starts at 90', pic('axis-cut'), '"Lakeside sells eight times more than Highlands." This is false.', 'What readers believe'), side('Axis starts at zero', pic('axis-zero'), '"All four regions perform at a similar level." This is true.', 'What readers believe')]) },
  { name: 'Walking through a screen', about: 'Point out where to look on an Excel or Power BI screen.', story: story('Where to look first', 'Read any sales sheet in three steps', [
      topic(0, 'Read the headings', 'table', pic('sheet-headings'), [['Start with row 1. The headings tell you what each column holds.'], ['Each row below is one region, with its units, price and sales.']], 'A sales sheet with its heading row marked: Region, Units, Price and Sales.'),
      topic(1, 'Read the formula', 'formula', pic('sheet-formula'), [['Click a sales cell, then look at the formula bar at the top.'], ['Sales is units multiplied by price. For Lakeside, 120 x $15 gives $1,800.']], 'A sales cell is selected, and the formula bar shows units multiplied by price.'),
      topic(2, 'Check the total', 'success', pic('sheet-total'), [['Click the total. The formula adds D2 to D5, so all four regions are included.'], ['If a new region is added later, check that the total still covers every row.']], 'The total cell is selected, and the formula bar shows a sum of D2 to D5.'),
    ], [side('A typed total', pic('total-typed'), 'The number stays the same when the sales change, so the report becomes wrong.', 'What happens next'), side('A formula total', pic('total-formula'), 'Excel calculates the total again each time a sales figure changes.', 'What happens next')]) },
  { name: 'Opening a virtual experience', about: 'Introduce the business problem before the tasks start.', story: story('Customers are leaving', 'What you need to know on your first day', [
      topic(0, 'The company', 'company', chart('column', 'Customers in January', 'Region', 'Thousand', [['Lakeside', 180], ['Capital', 150], ['Midlands', 110], ['Highlands', 80]], {}, 'Customers'), [['The company started the year with 520,000 customers in four regions.'], ['Lakeside is the largest region, with 180,000 customers.', 'Lakeside']]),
      topic(3, 'The problem', 'decline', chart('line', 'Total customers, January to June', 'Month', 'Thousand', [['Jan', 520], ['Feb', 514], ['Mar', 505], ['Apr', 497], ['May', 488], ['Jun', 476]], { axisMin: 440 }, 'Customers'), [['The number of customers has fallen every month this year.'], ['By June the company had lost 44,000 customers.', 'Jun']]),
      topic(2, 'Where it is happening', 'location', chart('column', 'Customers lost by June', 'Region', 'Thousand', [['Highlands', 34], ['Midlands', 12], ['Capital', 4]], {}, 'Customers'), [['Lakeside gained 6,000 customers. The other three regions lost customers.'], ['Highlands lost 34,000 customers, more than Midlands and Capital together. Your work is to find out why.', 'Highlands']]),
      topic(1, 'Your task', 'target', pic('your-task'), [['Your manager needs an answer before the end of the week.'], ['You will finish with one chart and one clear recommendation.']], 'Your work this week. 1: clean the customer list. 2: find where customers leave. 3: report to your manager with one chart and one recommendation.'),
    ]) },
  { name: 'Blank story', about: 'One topic with a sample chart to replace.', story: story('', '', [newTopic(0)]) },
];
