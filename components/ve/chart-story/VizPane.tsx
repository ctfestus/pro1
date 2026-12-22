// The chart types a built chart can take, as the chart tools list them.

import type { StoryChartType } from '@/lib/chart-story';

type Kind = { type: StoryChartType; stacked: boolean; label: string; icon: string };

export const kindsOf = (two: boolean): Kind[] => [
  ...(two ? [{ type: 'bar' as const, stacked: true, label: 'Stacked bar', icon: 'sbar' }, { type: 'column' as const, stacked: true, label: 'Stacked column', icon: 'scol' }] : []),
  { type: 'bar', stacked: false, label: two ? 'Clustered bar' : 'Bar', icon: 'bar' },
  { type: 'column', stacked: false, label: two ? 'Clustered column' : 'Column', icon: 'column' },
  { type: 'line', stacked: false, label: 'Line', icon: 'line' },
  { type: 'area', stacked: false, label: 'Area', icon: 'area' },
  { type: 'waterfall', stacked: false, label: 'Waterfall', icon: 'waterfall' },
  { type: 'funnel', stacked: false, label: 'Funnel', icon: 'funnel' },
  { type: 'scatter', stacked: false, label: 'Scatter', icon: 'scatter' },
  { type: 'pie', stacked: false, label: 'Pie', icon: 'pie' },
  { type: 'donut', stacked: false, label: 'Donut', icon: 'donut' },
  { type: 'treemap', stacked: false, label: 'Treemap', icon: 'treemap' },
];
