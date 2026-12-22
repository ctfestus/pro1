'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Pause, Play } from '@phosphor-icons/react';
import { LEARNING_STEPS, SampleCertificateContext, SCENE_KEYFRAMES } from '@/components/landing/home/scenes';
import { Heading } from '@/components/landing/home/shared';
import type { SampleCertificate } from '@/lib/certificate';

/**
 * The three steps of learning on the platform, each beside an animated screen. A screen waits at
 * its first picture, plays once enough of it is in view, stops when it leaves, and starts again
 * when it comes back, so nobody arrives halfway through.
 */
export function HowLearningWorks({ font, certificate }: { font?: string; certificate: SampleCertificate | null }) {
  const [paused, setPaused] = useState(false);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const steps = [...(list.current?.children ?? [])] as HTMLElement[];
    const wait = (step: HTMLElement) => {
      step.style.setProperty('--ps', 'paused');
      const start = LEARNING_STEPS[steps.indexOf(step)].waitsAt;
      step.getAnimations({ subtree: true }).forEach(animation => { animation.currentTime = start; });
    };
    const seen = new IntersectionObserver(entries => entries.forEach(entry => {
      const step = entry.target.closest('li.hp-step') as HTMLElement;
      // Each step holds a wide and a phone screen; the hidden one has no size.
      if (!entry.boundingClientRect.width) return;
      if (entry.intersectionRatio >= 0.4) step.style.removeProperty('--ps');
      else if (entry.intersectionRatio < 0.15) wait(step);
      else step.style.setProperty('--ps', 'paused');
    }), { threshold: [0, 0.15, 0.4], rootMargin: '-72px 0px 0px 0px' });
    steps.forEach(step => {
      wait(step);
      step.querySelectorAll('.hp-scd, .hp-scm').forEach(screen => seen.observe(screen));
    });
    return () => seen.disconnect();
  }, []);

  return (
    <section id="how-learning-works" className="hp-w hp-s" style={{ '--ps': paused ? 'paused' : 'running' } as CSSProperties}>
      <style dangerouslySetInnerHTML={{ __html: SCENE_KEYFRAMES }} />
      <Heading title="How learning works" sub="Three steps, from your first lesson to a certificate that you can share." font={font} action={
        <button type="button" onClick={() => setPaused(p => !p)} className="hp-motion inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-[15px] font-bold"
          style={{ color: 'var(--text)', boxShadow: 'inset 0 0 0 1px var(--edge)' }}>
          {paused ? <Play size={16} weight="fill" aria-hidden="true" /> : <Pause size={16} weight="fill" aria-hidden="true" />}{paused ? 'Play' : 'Pause'}
        </button>
      } />
      <ol ref={list} className="hp-steps">
        {LEARNING_STEPS.map(({ icon: StepIcon, title, text, moments, screens }) => (
          <li key={title} className="hp-step">
            <div>
              <span className="grid h-14 w-14 place-items-center rounded-[10px]" style={{ background: '#DCEBFF', color: '#1D4ED8' }}><StepIcon size={30} weight="duotone" aria-hidden="true" /></span>
              <h3 className="mt-5 text-[26px] leading-8 font-bold tracking-[-0.02em]" style={{ fontFamily: font }}>{title}</h3>
              <p className="mt-2.5 text-[17px] leading-[26px]" style={{ color: 'var(--text)' }}>{text}</p>
              <ol className="mt-5">{moments}</ol>
            </div>
            <SampleCertificateContext.Provider value={certificate}>{screens}</SampleCertificateContext.Provider>
          </li>
        ))}
      </ol>
    </section>
  );
}
