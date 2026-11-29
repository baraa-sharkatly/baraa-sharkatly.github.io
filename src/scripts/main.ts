import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { env, $ } from './env';
import { initHud } from './hud';
import { initCursor, initMagnetic } from './pointer';
import { initHero } from './hero';
import { initStatement } from './statement';
import { initFeatured } from './featured';
import { initSuite } from './suite';
import { initCraft } from './craft';
import { initAbout, initContact } from './outro';
import { initViewer } from './viewer';
import { initLazy } from './lazy';

export let lenis: Lenis | null = null;

/** Scroll to an element, through Lenis when it's running. */
export function scrollToTarget(target: HTMLElement | number, immediate = false) {
  if (lenis) {
    lenis.scrollTo(target, { immediate, duration: 1.4 });
  } else {
    const top = typeof target === 'number' ? target : target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: immediate || env.reduced ? 'auto' : 'smooth' });
  }
}

function initScroll() {
  // Native scrolling on touch devices and for reduced motion; Lenis only where it helps.
  if (!env.reduced && env.finePointer) {
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95, anchors: false });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis?.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute('href')!.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    scrollToTarget(target);
    history.replaceState(null, '', `#${id}`);
    // Move focus for keyboard and screen reader users without a second jump.
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
}

/** Runs after the first frame is on screen so the bundle never delays first paint. */
export function boot() {
  requestAnimationFrame(() => setTimeout(() => void start(), 0));
}

/** Hands the main thread back between init steps so no single task blocks input for long. */
const yieldToMain = () =>
  new Promise<void>((resolve) => {
    const sched = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (sched?.yield) sched.yield().then(resolve);
    else setTimeout(resolve, 0);
  });

async function start() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  gsap.config({ nullTargetWarn: false });
  ScrollTrigger.config({ ignoreMobileResize: true });

  initScroll();

  const steps: [string, () => void][] = [
    ['viewer', initViewer],
    ['pointer', () => {
      initCursor();
      initMagnetic();
    }],
    ['hero', initHero],
    ['statement', initStatement],
    ['featured', initFeatured],
    ['suite', initSuite],
    ['craft', initCraft],
    ['about', initAbout],
    ['contact', initContact],
    // Last: its section triggers must be measured after every pin above exists.
    ['hud', initHud],
    // After every pin exists, so 'near the viewport' is measured on the final layout.
    ['lazy', () => {
      ScrollTrigger.refresh();
      initLazy();
    }],
  ];

  // One broken module must never take the rest of the page down with it.
  for (const [name, fn] of steps) {
    try {
      fn();
    } catch (err) {
      console.error(`[init:${name}]`, err);
    }
    await yieldToMain();
  }

  document.fonts?.ready.then(() => ScrollTrigger.refresh());
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });

  // Deep link to a section after pins are measured.
  const hash = location.hash.slice(1);
  if (hash && !hash.startsWith('film/')) {
    const el = document.getElementById(hash);
    if (el) requestAnimationFrame(() => scrollToTarget(el, true));
  }

  $('html')?.classList.add('is-ready');
}
