// @vitest-environment happy-dom
import { act, createElement as h, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { itemOffer } from '@/components/public-page/offer';
import { Outline, PathSteps } from '@/components/public-page/sections';
import { toolLabel } from '@/lib/tool-icons';
import { monthsFree } from '@/lib/pricing-offer';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const cleanup = () => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; };
const render = (node: ReactNode) => {
  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  act(() => root!.render(node));
  return container;
};
/** Elements whose own text is exactly this. */
const texts = (text: string) => [...document.body.querySelectorAll('*')].filter(el =>
  [...el.childNodes].filter(node => node.nodeType === 3).map(node => node.textContent).join('').trim() === text);
const control = (selector: string, name: string) =>
  [...document.body.querySelectorAll<HTMLElement>(selector)].find(el => el.textContent?.trim() === name)!;
const click = (el: HTMLElement) => act(() => el.click());

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const unlock = { plans: [{ id: 'pro', name: 'Pro', coverage: { courses: 3, certifications: 0 }, prices: [
  { id: 'y', durationMonths: 12, amount: 894, listAmount: 1490, currency: 'GHS' },
  { id: 'm', durationMonths: 1, amount: 89.4, listAmount: 149, currency: 'GHS' },
] }] };
const base = {
  kind: 'course' as const, itemId: 'c1', locked: false, unlock: null, paystackEnabled: true, signedOut: false,
  signInHref: '/auth?next=x', signupOpen: true, start: { onClick: vi.fn() }, startLabel: 'Start course', includes: ['Every lesson'],
};
const show = (props: Partial<Omit<typeof base, 'unlock'>> & { unlock?: any }) => {
  const offer = itemOffer({ ...base, ...props });
  const container = render(offer.body);
  return { offer, text: container.textContent ?? '' };
};

describe('the offer card', () => {
  it('leads with the monthly price of the plan, and says nothing about renewal', () => {
    const { offer, text } = show({ locked: true, unlock });
    expect(text).toContain('GHS 89.40');
    expect(text).toContain('Save 40%');
    expect(text).toContain('GHS 2.98');
    expect(text).not.toContain('894 ');
    expect(text).not.toMatch(/renew/i);
    expect(text).not.toContain('Unlimited certifications');
    expect(offer.ribbon).toBe('Pro plan');
    expect(offer.bar).toEqual({ title: 'From GHS 89.40', note: 'for 1 month with Pro', label: 'Enroll' });
    expect(control('a', 'Enroll with Pro').getAttribute('href')).toBe('/pricing?ref=c1&type=course');
  });

  it('offers the full learning library only when the plan opens every kind of learning', () => {
    expect(show({ locked: true, unlock }).text).toContain('Get this course and more');
    cleanup();
    const plan = { ...unlock.plans[0], coverage: { courses: 3, learning_paths: 1, virtual_experiences: 2 } };
    expect(show({ locked: true, unlock: { plans: [plan] } }).text).toContain('Get this course and our full learning library');
  });

  it('does not say From when there is only one price', () => {
    const { offer } = show({ locked: true, unlock: { plans: [{ ...unlock.plans[0], prices: [unlock.plans[0].prices[1]] }] } });
    expect(offer.bar.title).toBe('GHS 89.40');
  });

  it('sends a locked item with nothing on sale to the pricing page, never calling it free', () => {
    const { text } = show({ locked: true, signedOut: true });
    expect(text).not.toContain('Free');
    expect(document.querySelector('a')!.getAttribute('href')).toContain('/pricing');
  });

  it('offers a free start signed out, and asks for an account only where sign-ups are open', () => {
    expect(show({ signedOut: true }).text).toContain('Create an account to start.');
    cleanup();
    expect(show({ signedOut: true, signupOpen: false }).text).toContain('Sign in to start.');
  });

  it('starts the course for a learner with access, without a price', () => {
    const { text } = show({});
    expect(text).toContain('You have access');
    expect(text).not.toContain('Free');
    click(control('button', 'Start course'));
    expect(base.start.onClick).toHaveBeenCalledOnce();
  });
});

describe('the outline', () => {
  const groups = [
    { id: 'a', title: 'One', description: '<p>About one</p>', lessons: [{ id: '1', title: 'First' }, { id: '2', title: 'Second' }] },
    { id: 'b', title: 'Two', lessons: [{ id: '3', title: 'Third' }] },
  ];
  it('opens the first section, opens all, and numbers on through every section', () => {
    render(h(Outline, { heading: 'Course outline', groups }));
    expect(texts('About one')).toHaveLength(1);
    expect(texts('Third')).toHaveLength(0);
    click(control('button', 'Open all'));
    expect(texts('Third')[0].closest('li')?.textContent).toBe('3Third');
    click(control('button', 'Close all'));
    expect(texts('First')).toHaveLength(0);
  });
});

describe('the path steps', () => {
  const step = (id: string) => ({ id, slug: id, title: id.toUpperCase(), content_type: 'course' });
  it('shows tags and tools in place of the description, which stays for a step with neither', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false }))); // the uploaded tool logos
    render(h(PathSteps, {
      core: [{ ...step('a'), description: 'About a', tags: ['DAX'], tools: ['power bi'] }, { ...step('b'), description: 'About b', tags: [], tools: [] }],
      items: [], optional: false, publicIds: new Set<string>(), specializations: [],
    }));
    expect(texts('DAX').length).toBeGreaterThan(0);
    expect(texts('About a')).toHaveLength(0);
    expect(texts('About b')).toHaveLength(1);
  });

  it('shows the chosen specialization after the core, one certificate, and links only public items', () => {
    render(h(PathSteps, {
      core: [step('core')], items: [step('core'), step('fin'), step('hr')], optional: false, publicIds: new Set(['core', 'hr']),
      specializations: [{ name: 'Finance', description: null, itemIds: ['fin'] }, { name: 'People', description: null, itemIds: ['hr'] }],
    }));
    expect(texts('FIN')).toHaveLength(1);
    expect(texts('HR')).toHaveLength(0);
    expect(texts('FIN')[0].closest('a')).toBeNull();
    click(control('[role=tab]', 'People'));
    expect(texts('HR')[0].closest('a')?.getAttribute('href')).toBe('/hr?catalogueType=course');
    expect(texts('HR')[0].closest('li')?.textContent).toContain('2');
    expect(texts('Path certificate')).toHaveLength(1);
  });
});

it('names tools properly and counts whole free months', () => {
  expect(['power bi', 'sql', 'Excel', 'dbt Cloud'].map(toolLabel)).toEqual(['Power BI', 'SQL', 'Excel', 'dbt Cloud']);
  const row = (durationMonths: number, amount: number) => ({ id: String(durationMonths), durationMonths, amount, currency: 'GHS' }) as any;
  expect(monthsFree(row(12, 1490), [row(1, 149)])).toBe(2);
  expect(monthsFree(row(12, 894), [row(1, 89.4)])).toBe(2);
  expect(monthsFree(row(1, 149), [row(1, 149)])).toBe(0);
});
