// Converts one interactive lesson block into another (guided steps -> collapsible sections, etc.)
// without losing what the author wrote. Pure JSON in, JSON out; the editor swaps the node.
//
// Each item becomes { title, icon, body }. Blocks whose items hold rich content (block+) convert
// freely among themselves. Flip cards and icon grid hold plain-text attributes, so they convert
// into the rich blocks and into each other, but rich blocks are never flattened into them.

import type { JSONContent } from '@tiptap/core';

export type ConvertibleBlock =
  | 'accordion' | 'stepper' | 'tabs' | 'timeline' | 'stepCards' | 'carousel'
  | 'flipCardDeck' | 'iconGrid';

interface BlockSpec {
  label: string;
  item: string;
  max: number;
  rich: boolean;
}

export const CONVERTIBLE_BLOCKS: Record<ConvertibleBlock, BlockSpec> = {
  accordion: { label: 'Collapsible sections', item: 'accordionItem', max: Infinity, rich: true },
  stepper: { label: 'Guided steps', item: 'step', max: 12, rich: true },
  tabs: { label: 'Tabs', item: 'tabPanel', max: 12, rich: true },
  timeline: { label: 'Timeline', item: 'timelineEntry', max: 30, rich: true },
  stepCards: { label: 'Step cards', item: 'stepCard', max: Infinity, rich: true },
  carousel: { label: 'Carousel', item: 'carouselSlide', max: 20, rich: true },
  flipCardDeck: { label: 'Flip cards', item: 'flipCard', max: 24, rich: false },
  iconGrid: { label: 'Icon grid', item: 'iconGridItem', max: 12, rich: false },
};

interface Item { title: string; icon: string; body: JSONContent[] }

const str = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const paragraph = (text: string): JSONContent => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' });
const plainText = (nodes: JSONContent[]): string =>
  nodes.map((n) => (n.type === 'text' ? n.text ?? '' : plainText(n.content ?? []))).join('');

function readItem(type: ConvertibleBlock, node: JSONContent): Item {
  const a = node.attrs ?? {};
  const body = node.content ?? [];
  switch (type) {
    case 'tabs':
      return { title: str(a.label), icon: str(a.icon), body };
    case 'timeline': {
      // The date has nowhere else to go, so it leads the title.
      const date = str(a.date);
      const title = str(a.title);
      return { title: date && title ? `${date}: ${title}` : date || title, icon: str(a.icon), body };
    }
    case 'stepCards': {
      const hTitle = str(a.highlightTitle);
      const hBody = str(a.highlightBody);
      const highlight: JSONContent[] = hTitle || hBody ? [{
        type: 'blockquote',
        content: [
          ...(hTitle ? [{ type: 'paragraph', content: [{ type: 'text', text: hTitle, marks: [{ type: 'bold' }] }] }] : []),
          ...(hBody ? [paragraph(hBody)] : []),
        ],
      }] : [];
      return { title: str(a.title), icon: str(a.icon), body: [...body, ...highlight] };
    }
    case 'carousel': {
      const cover = str(a.cover);
      return { title: str(a.title), icon: '', body: cover ? [{ type: 'image', attrs: { src: cover, alt: str(a.coverAlt) } }, ...body] : body };
    }
    case 'flipCardDeck':
      return { title: str(a.front), icon: str(a.icon) === 'none' ? '' : str(a.icon), body: [paragraph(str(a.back))] };
    case 'iconGrid':
      return { title: str(a.title), icon: str(a.icon), body: [paragraph(str(a.text))] };
    default:
      return { title: str(a.title), icon: str(a.icon), body };
  }
}

function writeItem(type: ConvertibleBlock, { title, icon, body }: Item): JSONContent {
  const item = CONVERTIBLE_BLOCKS[type].item;
  const content = body.length ? body : [{ type: 'paragraph' }];
  switch (type) {
    case 'accordion': return { type: item, attrs: { title, icon, open: false }, content };
    case 'tabs': return { type: item, attrs: { label: title, icon }, content };
    case 'timeline': return { type: item, attrs: { date: '', title, icon }, content };
    case 'stepCards': return { type: item, attrs: { title, icon, highlightTitle: '', highlightBody: '' }, content };
    case 'carousel': return { type: item, attrs: { title }, content };
    case 'flipCardDeck': return { type: item, attrs: { front: title, back: plainText(body), icon: icon || 'none', iconUrl: '' } };
    case 'iconGrid': return { type: item, attrs: { icon, title, text: plainText(body) } };
    default: return { type: item, attrs: { title, icon }, content };
  }
}

/** The blocks this one can turn into without dropping content. */
export function conversionTargets(node: JSONContent): ConvertibleBlock[] {
  const from = node.type as ConvertibleBlock;
  const spec = CONVERTIBLE_BLOCKS[from];
  if (!spec) return [];
  const count = node.content?.length ?? 0;
  return (Object.keys(CONVERTIBLE_BLOCKS) as ConvertibleBlock[]).filter((to) => {
    const target = CONVERTIBLE_BLOCKS[to];
    return to !== from && count <= target.max && (target.rich || !spec.rich);
  });
}

export function convertBlock(node: JSONContent, to: ConvertibleBlock): JSONContent {
  const from = node.type as ConvertibleBlock;
  const items = (node.content ?? []).map((child) => writeItem(to, readItem(from, child)));
  const accentColor = str(node.attrs?.accentColor);
  return { type: to, attrs: accentColor ? { accentColor } : {}, content: items };
}
