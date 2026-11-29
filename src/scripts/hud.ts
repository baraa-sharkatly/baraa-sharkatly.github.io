import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { env, $, $$, timecode } from './env';

const ROLL_MS = 320;
const ROLL_STAGGER_MS = 24;

/** What each rolling label currently says, and the timer that flattens it back to text. */
const rolling = new WeakMap<HTMLElement, { text: string; timer: number }>();

/**
 * Swap a label's text with a vertical slot-roll, one cell per character (CSS: `.roll`).
 * Arabic letters must stay joined, so RTL text rolls as a single cell; digits always split.
 */
function rollText(el: HTMLElement, next: string, animate: boolean) {
  const state = rolling.get(el);
  const prev = state?.text ?? el.textContent ?? '';
  if (prev === next) return;
  window.clearTimeout(state?.timer);

  if (!animate || env.reduced) {
    el.textContent = next;
    rolling.set(el, { text: next, timer: 0 });
    return;
  }

  const cells = (text: string) => (env.rtl && /\D/.test(text) ? [text] : Array.from(text));
  const from = cells(prev);
  const to = cells(next);
  el.replaceChildren(
    ...to.map((char, i) => {
      const cell = document.createElement('span');
      cell.className = 'roll';
      cell.style.setProperty('--i', String(i));
      const incoming = document.createElement('span');
      incoming.className = 'roll__in';
      incoming.textContent = char;
      const outgoing = document.createElement('span');
      outgoing.className = 'roll__out';
      outgoing.textContent = from[i] ?? '';
      cell.append(outgoing, incoming);
      return cell;
    }),
  );
  const timer = window.setTimeout(() => (el.textContent = next), ROLL_MS + to.length * ROLL_STAGGER_MS + 60);
  rolling.set(el, { text: next, timer });
}

/** Milliseconds the opening sequence takes: the clock starts when it ends. Read from CSS so there is one source. */
function introLength(): number {
  const root = document.documentElement;
  if (root.classList.contains('no-intro')) return 500;
  return parseFloat(getComputedStyle(root).getPropertyValue('--in-blink')) || 0;
}

/**
 * The HUD reads the page like a camera monitor: which shot is live, and a timecode that
 * rolls in real time while the camera waits at the top, then runs from 00:00 to the full
 * runtime of every film in the reel as you scroll.
 */
export function initHud() {
  const hud = $('[data-hud]');
  const tc = $('[data-hud-tc]');
  const shotNo = $('[data-hud-shot-no]');
  const shotMove = $('[data-hud-shot-move]');
  const fill = $('[data-scrubber-fill]');
  const scrubber = $('[data-scrubber]');
  const marks = $$('[data-scrubber-mark]');
  const sections = $$('[data-section]');
  if (!hud) return;

  const runtime = Number(document.body.dataset.runtime || 780);
  const shotMoves = JSON.parse(hud.dataset.moves || '[]') as string[];

  let active = -1;
  const setActive = (i: number) => {
    if (i === active) return;
    const first = active === -1;
    active = i;
    marks.forEach((m, idx) => m.classList.toggle('is-active', idx === i));
    marks.forEach((m, idx) => {
      const a = m.querySelector('a');
      if (idx === i) a?.setAttribute('aria-current', 'true');
      else a?.removeAttribute('aria-current');
    });
    if (shotNo) rollText(shotNo, String(i + 1).padStart(2, '0'), !first);
    if (shotMove && shotMoves[i]) rollText(shotMove, shotMoves[i], !first);
  };

  // The hero's last beat (letterbox + subtitle, see hero.ts) already belongs to shot 02,
  // so while shot 01 is live the hero can pull the label forward.
  let live = 0;
  let cutAhead = false;
  const show = () => setActive(live === 0 && cutAhead ? 1 : live);

  document.addEventListener('hero:cut', (e) => {
    cutAhead = Boolean((e as CustomEvent<boolean>).detail);
    show();
  });

  // Neighbouring ranges can overlap (the statement starts inside the hero's last bar), so
  // the live shot is always the last active one, re-read on every toggle in either direction.
  const ranges: ScrollTrigger[] = [];
  sections.forEach((section, i) => {
    ranges.push(
      ScrollTrigger.create({
        trigger: section,
        start: 'top 55%',
        end: 'bottom 55%',
        onToggle: (self) => {
          // `self` covers a toggle fired while this trigger is still being created.
          const last = Math.max(ranges.map((r) => r.isActive).lastIndexOf(true), self.isActive ? i : -1);
          if (last === -1) return;
          live = last;
          show();
        },
      }),
    );
  });

  // Marker positions follow the real layout (pins make sections very different lengths).
  const placeMarks = () => {
    const max = ScrollTrigger.maxScroll(window) || 1;
    sections.forEach((section, i) => {
      const st = ScrollTrigger.getAll().find((s) => s.trigger === section && s.vars.start === 'top 55%');
      const y = st ? st.start + window.innerHeight * 0.55 : section.offsetTop;
      const pos = Math.min(1, Math.max(0, i === 0 ? 0 : y / max));
      marks[i]?.style.setProperty('--pos', `${pos * 100}%`);
    });
  };
  ScrollTrigger.addEventListener('refresh', placeMarks);

  /* ── Timecode: real time until the first scroll, scroll-driven after ── */
  let waiting = Boolean(tc) && !env.reduced && window.scrollY === 0;
  if (tc && waiting) {
    const startAt = introLength();
    let lastFrame = -1;
    const tick = () => {
      if (!waiting) return;
      const seconds = Math.max(0, (performance.now() - startAt) / 1000);
      const frame = Math.floor(seconds * 24);
      // 24 writes a second, not 60: only touch the DOM when the frame number changes.
      if (frame !== lastFrame) {
        lastFrame = frame;
        tc.textContent = timecode(seconds);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      if (fill) fill.style.transform = `scaleX(${self.progress})`;
      if (waiting && self.scroll() <= 0) return;
      waiting = false;
      if (tc) tc.textContent = timecode(self.progress * runtime);
    },
  });

  /* ── Scrubber steps aside while the edit suite's own timeline is under it ── */
  const strip = $('#index .timeline');
  if (scrubber && strip) {
    // Distance from the viewport bottom to the scrubber's top edge (layout values, so the
    // hidden state's transform doesn't feed back into the measurement).
    const band = () => scrubber.offsetHeight + (parseFloat(getComputedStyle(scrubber).bottom) || 0);
    ScrollTrigger.create({
      trigger: strip,
      start: () => `top bottom-=${band()}`,
      end: () => `bottom bottom-=${band()}`,
      toggleClass: { targets: scrubber, className: 'is-hidden' },
    });
  }

  show();
}
