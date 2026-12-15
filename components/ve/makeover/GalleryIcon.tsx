import type React from 'react';

// The Build visual gallery's icons, in the manner of a BI tool's visual gallery: thin dark
// outlines, one series in the workspace yellow and the other in grey or left empty (our own drawings,
// not a vendor's icon set). Outlines and greys follow the text colour, so they read in both themes.

const ACCENT = '#F2C811';

/** `gap` is the pane colour, used for empty fills such as the donut's hole. */
export function GalleryIcon({ type, gap, size = 24 }: { type: string; gap: string; size?: number }) {
  const ln = { stroke: 'currentColor', strokeWidth: 1, strokeLinejoin: 'round' as const };
  const blue = { ...ln, fill: ACCENT };
  const grey = { ...ln, fill: 'currentColor', fillOpacity: 0.22 };
  const empty = { ...ln, fill: gap };
  const axis = <path d="M3.5 3v17.5H21" fill="none" {...ln} />;
  let body: React.ReactNode = null;
  switch (type) {
    case 'sbar':
      body = <>{axis}<rect x="3.5" y="5" width="7" height="4" {...blue} /><rect x="10.5" y="5" width="6" height="4" {...grey} /><rect x="3.5" y="13" width="5" height="4" {...blue} /><rect x="8.5" y="13" width="4" height="4" {...grey} /></>;
      break;
    case 'scol':
      body = <>{axis}<rect x="6" y="12" width="4" height="8.5" {...blue} /><rect x="6" y="6" width="4" height="6" {...grey} /><rect x="14" y="14" width="4" height="6.5" {...blue} /><rect x="14" y="9" width="4" height="5" {...grey} /></>;
      break;
    case 'bar':
      body = <>{axis}<rect x="3.5" y="4.5" width="9" height="3" {...blue} /><rect x="3.5" y="7.5" width="13" height="3" {...grey} /><rect x="3.5" y="12.5" width="6" height="3" {...blue} /><rect x="3.5" y="15.5" width="10" height="3" {...grey} /></>;
      break;
    case 'column':
      body = <>{axis}<rect x="5.5" y="10" width="3" height="10.5" {...blue} /><rect x="8.5" y="6" width="3" height="14.5" {...grey} /><rect x="13.5" y="13" width="3" height="7.5" {...blue} /><rect x="16.5" y="8" width="3" height="12.5" {...grey} /></>;
      break;
    case 'line':
      body = <>{axis}<polyline points="5,17 9,11 13,14 20,7" fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinejoin="round" /><polyline points="5,13 9,15 13,10 20,12" fill="none" stroke={ACCENT} strokeWidth={1.6} strokeLinejoin="round" /></>;
      break;
    case 'area':
      body = <>{axis}<path d="M4 20.5V13l4.5-5 4 4 7.5-7v15.5z" {...grey} /><path d="M4 20.5V16l5-3 4 2.5 7-3.5v8.5z" {...blue} /></>;
      break;
    case 'waterfall':
      body = <>{axis}<rect x="5" y="12" width="3" height="8.5" {...blue} /><rect x="9" y="7" width="3" height="5" {...grey} /><rect x="13" y="7" width="3" height="4" {...empty} /><rect x="17" y="11" width="3" height="9.5" {...blue} /></>;
      break;
    case 'funnel':
      body = <><rect x="3" y="3.5" width="18" height="4" {...blue} /><rect x="5.5" y="8.5" width="13" height="4" {...blue} /><rect x="8" y="13.5" width="8" height="3" {...grey} /><rect x="10" y="17.5" width="4" height="3" {...grey} /></>;
      break;
    case 'scatter':
      body = <>{axis}<rect x="6" y="14.5" width="2.4" height="2.4" fill="currentColor" /><rect x="9.5" y="9.5" width="2.4" height="2.4" fill={ACCENT} /><rect x="13" y="13" width="2.4" height="2.4" fill={ACCENT} /><rect x="16.5" y="6" width="2.4" height="2.4" fill="currentColor" /><rect x="12" y="5" width="2.4" height="2.4" fill={ACCENT} /><rect x="17" y="11" width="2.4" height="2.4" fill={ACCENT} /></>;
      break;
    case 'pie':
      body = <><circle cx="12" cy="12" r="8.5" {...empty} /><path d="M12 12V3.5A8.5 8.5 0 0 1 19.36 16.25Z" {...blue} /></>;
      break;
    case 'donut':
      body = <><circle cx="12" cy="12" r="8.5" {...grey} /><path d="M12 3.5A8.5 8.5 0 0 1 19.36 16.25L15.9 14.25A4.5 4.5 0 0 0 12 7.5Z" {...blue} /><circle cx="12" cy="12" r="4.5" {...empty} /></>;
      break;
    case 'treemap':
      body = <><rect x="3.5" y="3.5" width="9" height="17" {...blue} /><rect x="12.5" y="3.5" width="8" height="8" {...empty} /><rect x="12.5" y="11.5" width="4" height="9" {...empty} /><rect x="16.5" y="11.5" width="4" height="9" {...grey} /></>;
      break;
    case 'table':
      body = <><rect x="3.5" y="4.5" width="17" height="15" {...empty} /><path d="M3.5 9.5h17M3.5 14.5h17M9.2 4.5v15M14.8 4.5v15" fill="none" {...ln} /></>;
      break;
    case 'card':
      body = <><rect x="3" y="5.5" width="18" height="13" rx="1" {...empty} /><text x="12" y="14.8" textAnchor="middle" fontSize="7.5" fontFamily="Arial, sans-serif" fontWeight="700" fill="currentColor">123</text></>;
      break;
    case 'kpiV':
      body = <><rect x="3" y="4.5" width="18" height="15" rx="1" {...empty} /><path d="M6 13l3-5 3 5z" {...blue} /><path d="M13.5 8l3 5 3-5z" {...grey} /><path d="M6 16.5h12" fill="none" {...ln} /></>;
      break;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{body}</svg>;
}

/** The pane's tab icons, drawn to match the gallery: Build visual (a chart with a plus), Format visual
 *  (a paint roller). */
export function PaneTabIcon({ tab, gap, size = 24 }: { tab: 'build' | 'format'; gap: string; size?: number }) {
  const ln = { stroke: 'currentColor', strokeWidth: 1, strokeLinejoin: 'round' as const };
  const axis = <path d="M3.5 6v14.5H17" fill="none" {...ln} />;
  let body: React.ReactNode;
  if (tab === 'build') {
    body = <>{axis}<rect x="6" y="12" width="3" height="8.5" {...ln} fill={ACCENT} /><rect x="11" y="9" width="3" height="11.5" {...ln} fill={gap} /><path d="M18.5 3.5v7M15 7h7" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" /></>;
  } else {
    body = <><rect x="3.5" y="3.5" width="14" height="5.5" rx="1" {...ln} fill={ACCENT} /><path d="M17.5 6.25h3v5H12v3" fill="none" {...ln} strokeWidth={1.2} /><rect x="10.5" y="14.25" width="3" height="6.5" rx="0.8" {...ln} fill={gap} /></>;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{body}</svg>;
}

export type ToolIconName = 'undo' | 'compare' | 'newVisual' | 'numCard' | 'viz' | 'table' | 'sum' | 'search' | 'edit' | 'restore' | 'tour' | 'textBox';

/** The window's other icons (ribbon, panes, field list), in the same thin outline with a yellow accent. */
export function ToolIcon({ name, gap, size = 24 }: { name: ToolIconName; gap: string; size?: number }) {
  const ln = { stroke: 'currentColor', strokeWidth: 1, strokeLinejoin: 'round' as const };
  const pen = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const cols = <><path d="M3.5 6v14.5H17" fill="none" {...ln} /><rect x="6" y="12" width="3" height="8.5" {...ln} fill={ACCENT} /><rect x="11" y="9" width="3" height="11.5" {...ln} fill={gap} /></>;
  let body: React.ReactNode;
  switch (name) {
    case 'undo':
      body = <><path d="M8.5 5L4 9.5 8.5 14" {...pen} /><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-4" {...pen} /></>;
      break;
    case 'compare':
      body = <><rect x="7.5" y="3.5" width="13" height="10" {...ln} fill={gap} /><rect x="3.5" y="9.5" width="13" height="10" {...ln} fill={gap} /><rect x="6" y="14" width="2.5" height="4" {...ln} fill={ACCENT} /><rect x="9.5" y="12" width="2.5" height="6" {...ln} fill={gap} /></>;
      break;
    case 'newVisual':
      body = <>{cols}<path d="M18.5 3.5v7M15 7h7" {...pen} /></>;
      break;
    case 'textBox':
      body = <><rect x="3.5" y="5.5" width="17" height="13" rx="1" {...ln} fill={gap} strokeDasharray="2 1.5" /><path d="M8.5 9h7M12 9v6.5" {...pen} stroke={ACCENT} strokeWidth={1.8} /></>;
      break;
    case 'numCard':
      body = <><rect x="3" y="5.5" width="18" height="13" rx="1" {...ln} fill={gap} /><text x="12" y="13.3" textAnchor="middle" fontSize="6.5" fontFamily="Arial, sans-serif" fontWeight="700" fill="currentColor">123</text><path d="M7 15.8h10" stroke={ACCENT} strokeWidth={1.6} /></>;
      break;
    case 'viz':
      body = cols;
      break;
    case 'table':
      body = <><rect x="3.5" y="4.5" width="17" height="15" {...ln} fill={gap} /><rect x="3.5" y="4.5" width="17" height="4" {...ln} fill={ACCENT} /><path d="M3.5 12.5h17M3.5 16h17M9.2 8.5v11" fill="none" {...ln} /></>;
      break;
    case 'sum':
      body = <path d="M17.5 5H6.5l6 7-6 7h11" {...pen} />;
      break;
    case 'search':
      body = <><circle cx="10.5" cy="10.5" r="6" {...pen} /><path d="M15 15l5 5" {...pen} /></>;
      break;
    case 'edit':
      body = <><path d="M15.5 4.5l4 4L9 19l-5 1 1-5z" {...ln} fill={gap} /><path d="M5 15l4 4-5 1z" {...ln} fill={ACCENT} /><path d="M13.5 6.5l4 4" fill="none" {...ln} /></>;
      break;
    case 'tour':
      // A guided tour: a window with one area picked out, and the pointer on it.
      body = <><rect x="2.5" y="4" width="18" height="13.5" rx="1" {...ln} fill={gap} /><path d="M2.5 7.5h18" fill="none" {...ln} /><rect x="5.5" y="10" width="7" height="4.5" {...ln} fill={ACCENT} /><path d="M13.5 12.5v8.2l2.2-2 1.6 3.2 1.6-.8-1.6-3.1h3z" {...ln} fill={gap} /></>;
      break;
    case 'restore':
      body = <><path d="M4.5 4.5v5h5" {...pen} /><path d="M4.8 9.3A8 8 0 1 1 5 15" {...pen} /></>;
      break;
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: 'none' }}>{body}</svg>;
}
