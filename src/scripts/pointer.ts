import { gsap } from 'gsap';
import { env, $, $$ } from './env';

/** Short durations ("0:25") by film id, read once from the edit suite's clip data. */
let lengths: Map<string, string> | null = null;
function lengthOf(el: HTMLElement): string {
  if (el.dataset.cursorDuration) return el.dataset.cursorDuration;
  const id = el.dataset.film ?? el.closest<HTMLElement>('[data-film]')?.dataset.film;
  if (!id) return '';
  if (!lengths) {
    lengths = new Map();
    try {
      const list: { id: string; len?: string }[] = JSON.parse($('[data-clip-data]')?.textContent || '[]');
      list.forEach((c) => c.len && lengths!.set(c.id, c.len));
    } catch {
      /* no clip data on this page: labels fall back to text only */
    }
  }
  return lengths.get(id) ?? '';
}

/**
 * The cursor as a timeline playhead: a 1px REC line with a triangular head. Over playable
 * media it opens into a labelled disc ("PLAY ▸ 0:25"), over links it lies down into an
 * underline, and it stretches a little with pointer speed.
 */
export function initCursor() {
  const root = $('[data-cursor]');
  if (!root || !env.finePointer || env.reduced) return;
  const pos = root.querySelector<HTMLElement>('.cursor__pos')!;
  const vel = root.querySelector<HTMLElement>('.cursor__vel')!;
  const label = root.querySelector<HTMLElement>('[data-cursor-label]')!;
  const play = root.dataset.play || 'Play';
  const arrow = root.dataset.arrow || '▸';
  document.documentElement.classList.add('has-cursor');

  gsap.set(pos, { x: -100, y: -100 });
  const posX = gsap.quickTo(pos, 'x', { duration: 0.14, ease: 'power3.out' });
  const posY = gsap.quickTo(pos, 'y', { duration: 0.14, ease: 'power3.out' });
  const stretch = gsap.quickTo(vel, 'scaleX', { duration: 0.3, ease: 'power2.out' });

  let lastX = 0;
  let lastY = 0;
  let lastT = 0;
  let settle = 0;

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      posX(e.clientX);
      posY(e.clientY);
      // Velocity stretch: up to 1.6× wide at ~2.4 px/ms, easing back as soon as the pointer rests.
      const dt = e.timeStamp - lastT;
      if (lastT && dt > 0 && dt < 120) {
        const speed = Math.hypot(e.clientX - lastX, e.clientY - lastY) / dt;
        stretch(1 + Math.min(speed / 4, 0.6));
        clearTimeout(settle);
        settle = window.setTimeout(() => stretch(1), 90);
      }
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = e.timeStamp;
    },
    { passive: true },
  );

  let shown = '';
  document.addEventListener('pointerover', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    // Form fields keep the native cursor; [data-cursor-hide] zones draw their own playhead.
    const away = Boolean(t.closest('input, textarea, select, [data-cursor-hide]'));
    const labelled = away ? null : t.closest<HTMLElement>('[data-cursor-label]');
    const link = !away && !labelled && Boolean(t.closest('a, button, [role="button"], summary, label'));
    root.classList.toggle('is-away', away);
    root.classList.toggle('is-label', Boolean(labelled));
    root.classList.toggle('is-link', link);
    if (!labelled) return;
    const len = lengthOf(labelled);
    const key = len ? `${play}|${len}` : (labelled.dataset.cursorLabel ?? '');
    if (key === shown) return;
    shown = key;
    label.textContent = '';
    const line = (text: string, ltr = false) => {
      const s = document.createElement('span');
      s.textContent = text;
      if (ltr) s.dir = 'ltr';
      label.append(s);
    };
    if (len) {
      line(`${play} ${arrow}`);
      line(len, true);
    } else {
      line(labelled.dataset.cursorLabel ?? '');
    }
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
