import { gsap } from 'gsap';
import { autoplayAllowed, dir, env, $, $$, timecode } from './env';
import { ensureSrc } from './videos';

/**
 * Shot 01 — Dolly in.
 * Intro: the name settles from ultra-wide to condensed while the frame's shutter opens.
 * Scroll: the camera pushes into the showreel; the name splits and flies past the lens.
 */
export function initHero() {
  const stage = $('[data-hero-stage]');
  const frame = $('[data-hero-frame]');
  const tilt = $('[data-hero-tilt]');
  const video = $<HTMLVideoElement>('[data-hero-video]');
  const toggle = $<HTMLButtonElement>('[data-hero-toggle]');
  const tc = $('[data-hero-tc]');
  const rows = $$('[data-hero-row]');
  const fades = $$('[data-hero-fade]');
  if (!stage || !frame || !tilt || !video || !toggle) return;

  /* ── Showreel playback ── */
  let userPaused = !autoplayAllowed;
  let inView = true;
  let raf = 0;

  const setPressed = (playing: boolean) => {
    toggle.setAttribute('aria-pressed', String(playing));
    toggle.setAttribute('aria-label', (playing ? toggle.dataset.labelPause : toggle.dataset.labelPlay) ?? '');
  };

  const tick = () => {
    if (tc) tc.textContent = timecode(video.currentTime);
    raf = requestAnimationFrame(tick);
  };

  // The reel waits until shortly after load so it never competes with first paint; the
  // poster (same first frame) holds the shot until then.
  let ready = false;
  const play = () => {
    if (!ready) return;
    ensureSrc(video);
    video.play().catch(() => setPressed(false));
  };
  const arm = () =>
    window.setTimeout(() => {
      ready = true;
      if (inView && !userPaused && !document.hidden) play();
    }, 1200);
  if (document.readyState === 'complete') arm();
  else window.addEventListener('load', arm, { once: true });

  video.addEventListener('playing', () => {
    video.classList.add('is-playing');
    setPressed(true);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  });
  video.addEventListener('pause', () => {
    setPressed(false);
    cancelAnimationFrame(raf);
  });

  toggle.addEventListener('click', () => {
    if (video.paused) {
      userPaused = false;
      play();
    } else {
      userPaused = true;
      video.pause();
    }
  });

  new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      if (inView && !userPaused && !document.hidden) play();
      else if (!inView) video.pause();
    },
    { threshold: 0.05 },
  ).observe(stage);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else if (inView && !userPaused) play();
  });

  if (env.reduced) return;

  // The intro itself (name settling, shutter opening) is pure CSS in Hero.astro so it
  // starts on first paint instead of waiting for this bundle.
  const [rowA, rowB] = rows;

  /* ── Pointer: a hand-held camera, barely ── */
  if (env.finePointer) {
    const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.9, ease: 'power3.out' });
    const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.9, ease: 'power3.out' });
    const ax = gsap.quickTo(rowA, 'x', { duration: 1.1, ease: 'power3.out' });
    const bx = gsap.quickTo(rowB, 'x', { duration: 1.1, ease: 'power3.out' });
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!inView || window.scrollY > window.innerHeight) return;
        const nx = e.clientX / window.innerWidth - 0.5;
        const ny = e.clientY / window.innerHeight - 0.5;
        ry(nx * 8);
        rx(-ny * 6);
        ax(nx * -28);
        bx(nx * 28);
      },
      { passive: true },
    );
  }

  /* ── Scroll: dolly in ── */
  const fillScale = () => {
    const h = frame.offsetHeight || 1;
    const w = frame.offsetWidth || 1;
    // Fill the viewport height; on narrow screens also cover the width.
    const s = window.innerWidth < 640 ? Math.max(window.innerHeight / h, window.innerWidth / w) : window.innerHeight / h;
    return s * 1.02;
  };

  gsap
    .timeline({
      scrollTrigger: {
        trigger: stage,
        start: 'top top',
        end: '+=120%',
        pin: true,
        scrub: 0.6,
        invalidateOnRefresh: true,
      },
      defaults: { ease: 'none' },
    })
    .to(frame, { scale: fillScale, borderRadius: 0, duration: 1 }, 0)
    .to(tilt, { rotationX: 0, rotationY: 0, duration: 0.3 }, 0)
    .to(rowA, { xPercent: -70 * dir, scale: 1.9, opacity: 0, duration: 0.8, ease: 'power2.in' }, 0)
    .to(rowB, { xPercent: 70 * dir, scale: 1.9, opacity: 0, duration: 0.8, ease: 'power2.in' }, 0)
    .to(fades, { opacity: 0, y: -40, duration: 0.35 }, 0)
    .to(frame.querySelectorAll('.hero__osd, .corners, .hero__toggle'), { opacity: 0, duration: 0.25 }, 0.6);
}
