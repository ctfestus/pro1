'use client';

/**
 * A cover video (lib/course-schema CoverVideo). Nothing plays on its own: it shows the video's
 * still with a play button, and pressing play loads the Bunny player in its place, with sound.
 *
 * With `floatOnScroll`, a playing video whose spot scrolls out of view carries on in a small
 * player at the bottom right; scrolling back returns it. It is the same element restyled, never
 * moved in the DOM, so the iframe keeps playing instead of reloading. Closing the small player
 * stops the video.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import type { CoverVideo } from '@/lib/course-schema';
import { videoLength } from '@/components/CoverVideoField';

const PLAY_PATH = 'M8 5.5v13l11-6.5z';

/**
 * The play mark on a video's picture, with the video's length in the corner. The circle and the
 * triangle are one drawing, so they cannot drift apart while a card lifts or the preview grows.
 * Turns blue when the pointer is on the `group` around it.
 */
function PlayMark({ video, size }: { video: CoverVideo; size: number }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 z-[2] grid place-items-center">
      <svg viewBox="0 0 40 40" width={size} height={size} className="block">
        <circle cx="20" cy="20" r="20" className="fill-[rgba(16,24,40,0.72)] transition-[fill] duration-200 group-hover:fill-[#3E93FF]" />
        <path d="M15.75 14 L26.25 20 L15.75 26 Z" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round" />
      </svg>
      {video.duration > 0 && (
        <span className="absolute bottom-2 right-2 rounded px-1.5 text-xs font-bold leading-5 tabular-nums" style={{ color: '#FFFFFF', background: 'rgba(16,24,40,0.78)' }}>{videoLength(video.duration)}</span>
      )}
    </span>
  );
}

export function CoverVideoPlayer({ video, floatOnScroll = false, startPlaying = false, poster, embedded = false }: {
  video: CoverVideo; floatOnScroll?: boolean; startPlaying?: boolean;
  /** A still to show instead of the video's own (the hover preview passes the cover image it already has). */
  poster?: string;
  /** Inside a frame that already rounds and clips it (the hover preview's cover): no frame of its own. */
  embedded?: boolean;
}) {
  const [playing, setPlaying] = useState(startPlaying);
  const [offscreen, setOffscreen] = useState(false);
  const slotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const slot = slotRef.current;
    if (!floatOnScroll || !playing || !slot) return;
    const observer = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting), { threshold: 0.2 });
    observer.observe(slot);
    return () => observer.disconnect();
  }, [floatOnScroll, playing]);

  const floating = floatOnScroll && playing && offscreen;
  const stop = () => { setPlaying(false); setOffscreen(false); };

  return (
    <div ref={slotRef} className="relative aspect-video w-full">
      <div
        className={floating
          ? 'fixed bottom-4 right-4 z-[60] aspect-video w-[min(340px,calc(100vw-32px))] overflow-hidden rounded-[14px] bg-black'
          : `absolute inset-0 overflow-hidden bg-black ${embedded ? '' : 'rounded-2xl'}`}
        style={{ boxShadow: floating ? '0 20px 50px -12px rgba(0,0,0,0.45)' : embedded ? undefined : '0 24px 60px -20px rgba(0,0,0,0.55)' }}
      >
        {playing ? (
          <iframe
            src={`${video.embedUrl}?autoplay=true&preload=true&responsive=true`}
            title={video.title || 'Video'}
            className="h-full w-full border-0"
            allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" onClick={() => setPlaying(true)} aria-label={`Play ${video.title || 'video'}`} className="group relative block h-full w-full text-left">
            {(poster || video.thumbnail) && <img src={poster || video.thumbnail!} alt="" className="h-full w-full object-cover" />}
            <PlayMark video={video} size={embedded ? 40 : 52} />
          </button>
        )}
        {floating && (
          <button type="button" onClick={stop} aria-label="Close video" className="absolute right-2 top-2 grid h-[26px] w-[26px] place-items-center rounded-full text-white" style={{ background: 'rgba(0,0,0,0.55)' }}>
            <X weight="bold" className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * The header of a content page that has a cover video: the site's primary colour, the page's own
 * heading on the left at a reading width, and the player on the right. The player shows the cover
 * image (`poster`), as the cards do, so the course has one picture everywhere.
 * Stacks on a phone.
 */
export function CoverVideoHero({ video, poster, color, children }: { video: CoverVideo; poster?: string; color: string; children: React.ReactNode }) {
  return (
    <section className="w-full" style={{ background: color }}>
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-5 py-10 sm:px-10 sm:py-14 lg:flex-row lg:items-center lg:justify-between lg:gap-16 lg:px-16 lg:py-[72px] xl:px-[160px]">
        <div className="min-w-0 lg:max-w-[540px] lg:flex-1">{children}</div>
        <div className="w-full lg:max-w-[520px] lg:flex-1">
          <CoverVideoPlayer video={video} poster={poster || undefined} floatOnScroll />
        </div>
      </div>
    </section>
  );
}

/**
 * A play button, always showing, on a card whose content has a cover video, so it reads as a video.
 * The video itself plays from the card's hover preview (CataloguePreview) and the content page.
 */
export function VideoBadge({ video }: { video: CoverVideo }) {
  return <PlayMark video={video} size={40} />;
}

/**
 * "Watch video" on a learning path card. That card has no hover preview (its cover gives way to
 * the details on hover), so it opens the video in a pop-up over the page instead.
 */
export function WatchVideoButton({ video }: { video: CoverVideo }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        className="inline-flex h-9 items-center gap-2 rounded-full bg-white px-3.5 text-[13px] font-bold shadow-[0_2px_8px_rgba(16,24,40,0.12)]" style={{ color: '#111827' }}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d={PLAY_PATH} /></svg>
        Watch video
      </button>
      {open && <VideoPopup video={video} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The card's video, playing in a pop-up over the page. Escape, the X or a click outside closes it. */
function VideoPopup({ video, onClose }: { video: CoverVideo; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; };
  }, [onClose]);

  // Portalled to the body, but React still bubbles its clicks to the card's link: stop them here
  // so a click in the pop-up never opens the content behind it.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={video.title || 'Video'}
      className="fixed inset-0 z-[100] grid place-items-center p-4"
      style={{ background: 'rgba(15,23,42,0.7)' }}
      onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <div className="relative w-full max-w-[880px]">
        <button type="button" onClick={onClose} aria-label="Close video"
          className="absolute -top-12 right-0 grid h-9 w-9 place-items-center rounded-full text-white" style={{ background: 'rgba(255,255,255,0.15)' }}>
          <X weight="bold" className="h-4 w-4" />
        </button>
        <CoverVideoPlayer video={video} startPlaying />
      </div>
    </div>,
    document.body,
  );
}
