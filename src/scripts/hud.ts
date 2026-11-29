import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { $, $$, timecode } from './env';

/**
 * The HUD reads the page like a camera monitor: which shot is live, and a timecode that
 * runs from 00:00 to the full runtime of every film in the reel as you scroll.
 */
export function initHud() {
  const hud = $('[data-hud]');
  const tc = $('[data-hud-tc]');
  const shotNo = $('[data-hud-shot-no]');
  const shotMove = $('[data-hud-shot-move]');
  const fill = $('[data-scrubber-fill]');
  const marks = $$('[data-scrubber-mark]');
  const sections = $$('[data-section]');
  if (!hud) return;

  const runtime = Number(document.body.dataset.runtime || 780);
  const shotMoves = JSON.parse(hud.dataset.moves || '[]') as string[];

  const setActive = (i: number) => {
    marks.forEach((m, idx) => m.classList.toggle('is-active', idx === i));
    marks.forEach((m, idx) => {
      const a = m.querySelector('a');
      if (idx === i) a?.setAttribute('aria-current', 'true');
      else a?.removeAttribute('aria-current');
    });
    if (shotNo) shotNo.textContent = String(i + 1).padStart(2, '0');
    if (shotMove && shotMoves[i]) shotMove.textContent = shotMoves[i];
  };

  sections.forEach((section, i) => {
    ScrollTrigger.create({
      trigger: section,
      start: 'top 55%',
      end: 'bottom 55%',
      onToggle: (self) => self.isActive && setActive(i),
    });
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

  ScrollTrigger.create({
    start: 0,
    end: 'max',
    onUpdate: (self) => {
      if (fill) fill.style.transform = `scaleX(${self.progress})`;
      if (tc) tc.textContent = timecode(self.progress * runtime);
    },
  });

  setActive(0);
}
