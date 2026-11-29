import { gsap } from 'gsap';
import { env, $, $$ } from './env';

/** A playhead-style cursor: a dot, a lagging ring, and a label over playable media. */
export function initCursor() {
  const root = $('[data-cursor]');
  if (!root || !env.finePointer || env.reduced) return;
  const ring = root.querySelector<HTMLElement>('.cursor__ring')!;
  const dot = root.querySelector<HTMLElement>('.cursor__dot')!;
  const label = root.querySelector<HTMLElement>('[data-cursor-label]')!;
  document.documentElement.classList.add('has-cursor');

  gsap.set([ring, dot], { x: -100, y: -100 });
  const ringX = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
  const ringY = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
  const dotX = gsap.quickTo(dot, 'x', { duration: 0.08, ease: 'none' });
  const dotY = gsap.quickTo(dot, 'y', { duration: 0.08, ease: 'none' });

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      ringX(e.clientX);
      ringY(e.clientY);
      dotX(e.clientX);
      dotY(e.clientY);
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (e) => {
    const t = e.target as HTMLElement;
    const labelled = t.closest<HTMLElement>('[data-cursor-label]');
    const link = t.closest('a, button, input, [role="button"]');
    root.classList.toggle('is-label', Boolean(labelled));
    root.classList.toggle('is-link', Boolean(link) && !labelled);
    label.textContent = labelled?.dataset.cursorLabel ?? '';
  });

  document.addEventListener('pointerleave', () => root.classList.add('is-hidden'));
  document.addEventListener('pointerenter', () => root.classList.remove('is-hidden'));
}

/** Buttons that lean toward the pointer, then spring back. */
export function initMagnetic() {
  if (!env.finePointer || env.reduced) return;
  $$('[data-magnetic]').forEach((el) => {
    const x = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' });
    const y = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' });
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      x((e.clientX - (r.left + r.width / 2)) * 0.3);
      y((e.clientY - (r.top + r.height / 2)) * 0.35);
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    });
  });
}
