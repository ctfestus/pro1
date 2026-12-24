'use client';

/**
 * Read access to the merged tool-icon set: the uploaded rows (table `tool_icons`) layered over
 * the built-in defaults.
 *
 * One fetch per page load, shared by every consumer through a module-level cache. Tool logos are
 * decoration on five different surfaces, several of which render many at once -- a per-component
 * fetch would mean a burst of identical requests for a handful of 16-pixel images.
 *
 * A failed read is never fatal: consumers fall back to the built-in defaults, so a logo can go
 * missing but a page cannot break, and the next mount retries.
 */
import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_TOOL_ICONS, normalizeToolName, resolveToolIcon, toolLabel } from '@/lib/tool-icons';

type IconMap = Record<string, string>;
/** `names` holds only the display names set by hand, keyed like the icons. */
type ToolSet = { icons: IconMap; names: Record<string, string> };

const DEFAULTS: ToolSet = { icons: DEFAULT_TOOL_ICONS, names: {} };

let cache: ToolSet | null = null;
let inFlight: Promise<ToolSet> | null = null;
const listeners = new Set<(set: ToolSet) => void>();

function load(): Promise<ToolSet> {
  if (cache) return Promise.resolve(cache);
  if (!inFlight) {
    inFlight = fetch('/api/tool-icons')
      .then(res => (res.ok ? res.json() : { icons: [] }))
      .then(({ icons }) => {
        const merged: ToolSet = { icons: { ...DEFAULT_TOOL_ICONS }, names: {} };
        for (const row of icons ?? []) {
          if (row?.name && row?.image) merged.icons[row.name] = row.image;
          if (row?.name && row?.label) merged.names[row.name] = row.label;
        }
        cache = merged;
        listeners.forEach(notify => notify(merged));
        return merged;
      })
      .catch(() => {
        // Clear the in-flight promise rather than caching the failure, so the next mount tries
        // again instead of showing defaults for the rest of the session.
        inFlight = null;
        return DEFAULTS;
      });
  }
  return inFlight;
}

/**
 * Drop the cache after the set changes, and refetch immediately if anything is listening, so
 * a mounted surface shows the new logo rather than the old one until it happens to remount.
 */
export function refreshToolIcons() {
  cache = null;
  inFlight = null;
  if (listeners.size) void load();
}

/**
 * Returns a lookup: pass the typed tool name, get a deliverable icon URL or undefined.
 *
 * Renders with the defaults immediately and re-renders once the uploaded set arrives, so a page
 * never waits on a decorative image to show its content.
 */
export function useToolIcons(): (name: string) => string | undefined {
  const icons = useToolIconMap();
  return useCallback((name: string) => resolveToolIcon(icons, name), [icons]);
}

/**
 * The whole set, for the one caller that needs to OFFER tools rather than draw one: a picker has
 * to know what exists. Everywhere else wants the lookup above.
 */
export function useToolIconMap(): IconMap {
  return useToolSet().icons;
}

/** Returns a lookup: pass a tool as stored or typed, get the name to show for it. */
export function useToolNames(): (name: string) => string {
  const { names } = useToolSet();
  return useCallback((name: string) => names[normalizeToolName(name)] ?? toolLabel(name), [names]);
}

function useToolSet(): ToolSet {
  const [set, setSet] = useState<ToolSet>(cache ?? DEFAULTS);

  useEffect(() => {
    let alive = true;
    const notify = (next: ToolSet) => { if (alive) setSet(next); };
    listeners.add(notify);
    load().then(notify);
    return () => { alive = false; listeners.delete(notify); };
  }, []);

  return set;
}
