import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { autoplayAllowed, dir, env, $, $$, timecode } from './env';
import { ensureSrc } from './videos';

/** Progress of the pin at which the letterbox closes and the HUD cuts to shot 02. */
const CUT = 0.8;

/**
 * Resolves when every finite CSS animation under `root` has finished (the opening sequence),
 * or after `timeout` ms. Looping animations (REC dot, scroll cue) never finish, so they are
 * left out; a cancelled animation rejects, which counts as done.
 */
function introSettled(root: HTMLElement, timeout = 3200): Promise<void> {
  const finite = root
    .getAnimations({ subtree: true })
    .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? 0));
  return Promise.race([
    Promise.all(finite.map((a) => a.finished.catch(() => undefined))).then(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, timeout)),
  ]);
}

/**
 * Shot 01 — Dolly in.
 * Intro: pure CSS (Hero.astro + global.css), so it starts on first paint.
 * Scroll: the camera pushes into the showreel; the name's letters fly past the lens, then
 * letterbox bars close over the full-bleed reel and the statement's first line subtitles it.
 */
export function initHero() {
  const hero = $('#top');
  const stage = $('[data-hero-stage]');
  const frame = $('[data-hero-frame]');
  const tilt = $('[data-hero-tilt]');
  const video = $<HTMLVideoElement>('[data-hero-video]');
  const toggle = $<HTMLButtonElement>('[data-hero-toggle]');
  const tc = $('[data-hero-tc]');
  if (!hero || !stage || !frame || !tilt || !video || !toggle) return;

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
      if (inView && !userPaused && !document.hidden && !viewerOpen) play();
      else if (!inView) video.pause();
    },
    { threshold: 0.05 },
  ).observe(stage);

  // The silent loop steps aside while the sound reel (or any film) plays in the viewer.
  let viewerOpen = false;
  document.addEventListener('viewer:toggle', (e) => {
    viewerOpen = Boolean((e as CustomEvent<boolean>).detail);
    if (viewerOpen) video.pause();
    else if (inView && !userPaused && !document.hidden) play();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    else if (inView && !userPaused && !viewerOpen) play();
  });

  if (env.reduced) return;

  // Each row exists twice (solid behind the frame, outline in front of it); every transform
  // goes to both copies so the pair never drifts apart.
  const rowsA = $$('[data-hero-row="a"]', stage);
  const rowsB = $$('[data-hero-row="b"]', stage);

  /* ── Scroll: dolly in ──
     The pin is created now, synchronously, so every ScrollTrigger below the hero measures
     the final layout. The timeline it drives is built later (see buildDolly). */
  let dolly: gsap.core.Timeline | null = null;
  let cut = false;

  const drive = (progress: number, immediate = false) => {
    if (!dolly) return;
    // Same feel as `scrub: 0.6`, done by hand because the timeline joins the trigger late.
    gsap.to(dolly, { progress, duration: immediate ? 0 : 0.6, ease: 'power3.out', overwrite: true });
  };

  // The HUD (hud.ts) rolls its shot label to 02 on this, ahead of the statement's own trigger.
  const setCut = (next: boolean) => {
    if (next === cut) return;
    cut = next;
    document.dispatchEvent(new CustomEvent('hero:cut', { detail: cut }));
  };

  hero.classList.add('has-dolly');
  const pin = ScrollTrigger.create({
    trigger: stage,
    start: 'top top',
    end: '+=120%',
    pin: true,
    onUpdate: (self) => {
      drive(self.progress);
      setCut(self.progress >= CUT);
    },
    onRefresh: (self) => {
      // Sizes changed: re-run the function-based values (fill scale, letter travel) from a
      // clean start, then return to where the scroll is.
      dolly?.progress(0).invalidate();
      drive(self.progress, true);
      setCut(self.progress >= CUT);
    },
  });

  /* ── Pointer: a hand-held camera, barely ── */
  if (env.finePointer) {
    const rx = gsap.quickTo(tilt, 'rotationX', { duration: 0.9, ease: 'power3.out' });
    const ry = gsap.quickTo(tilt, 'rotationY', { duration: 0.9, ease: 'power3.out' });
    const ax = gsap.quickTo(rowsA, 'x', { duration: 1.1, ease: 'power3.out' });
    const bx = gsap.quickTo(rowsB, 'x', { duration: 1.1, ease: 'power3.out' });
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!inView || pin.progress > 0.02) return;
        const nx = e.clientX / window.innerWidth - 0.5;
        const ny = e.clientY / window.innerHeight - 0.5;
        ry(nx * 8);
        rx(-ny * 6);
        ax(nx * -28);
        bx(nx * 28);
      },
      { passive: true },
    );
    // Once the dolly starts the camera squares up, so the frame can fill the screen flat.
    ScrollTrigger.create({
      trigger: stage,
      start: 'top top-=1',
      onEnter: () => {
        rx(0);
        ry(0);
      },
    });
  }

  const fillScale = () => {
    const h = frame.offsetHeight || 1;
    const w = frame.offsetWidth || 1;
    // Fill the viewport height; on narrow screens also cover the width.
    const s = window.innerWidth < 640 ? Math.max(window.innerHeight / h, window.innerWidth / w) : window.innerHeight / h;
    return s * 1.02;
  };

  // Every tween is a fromTo with explicit start values: nothing is read from the DOM, so a
  // value left over from the CSS intro can never be captured as a starting point.
  const buildDolly = () => {
    const chrome = $('[data-hero-chrome]', stage);
    const fades = $$('[data-hero-fade]', stage);
    const front = $$('[data-hero-front]', stage);
    const back = [...rowsA, ...rowsB].filter((row) => !front.includes(row));
    const radius = parseFloat(getComputedStyle(frame).borderRadius) || 0;

    const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });

    // 0–15%: role, tagline and cue clear the shot.
    tl.fromTo(fades, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -40, duration: 0.15 }, 0);

    // 0–80%: the frame grows to full bleed while the name breaks up around it.
    tl.fromTo(frame, { scale: 1, borderRadius: radius }, { scale: fillScale, borderRadius: 0, duration: 0.8 }, 0);
    tl.fromTo(rowsA, { xPercent: 0 }, { xPercent: -40 * dir, duration: 0.8, ease: 'power2.in' }, 0);
    tl.fromTo(rowsB, { xPercent: 0 }, { xPercent: 40 * dir, duration: 0.8, ease: 'power2.in' }, 0);
    [...rowsA, ...rowsB].forEach((row) => {
      const letters = $$('[data-hero-ch]', row);
      const mid = (letters.length - 1) / 2;
      tl.fromTo(
        letters,
        { x: 0 },
        { x: (i: number) => (i - mid) * 0.05 * window.innerWidth * dir, duration: 0.8, ease: 'power2.in' },
        0,
      );
    });
    // The outline in front of the lens leaves first, the solid type behind it follows.
    tl.fromTo(front, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.3 }, 0.08);
    tl.fromTo(back, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.35 }, 0.4);
    if (chrome) tl.fromTo(chrome, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2 }, 0.45);

    // 80–100%: letterbox to 2.39:1, dim the reel, subtitle it with the statement's first line.
    tl.fromTo($$('[data-hero-lb]', stage), { scaleY: 0 }, { scaleY: 1, duration: 0.2, ease: 'power2.inOut' }, CUT);
    tl.fromTo($$('[data-hero-dim]', stage), { opacity: 0 }, { opacity: 0.7, duration: 0.2 }, CUT);
    tl.fromTo(
      $$('[data-hero-sub]', stage),
      { autoAlpha: 0, y: 28 },
      { autoAlpha: 1, y: 0, duration: 0.13, ease: 'power2.out' },
      CUT + 0.06,
    );

    dolly = tl;
    drive(pin.progress, true);

    // Hand-off: once the pin releases, the subtitle fades as the real statement (which opens
    // with the same line) scrolls in, so the line is never on screen twice at full strength.
    gsap.fromTo(
      $('[data-hero-sub-text]', stage),
      { opacity: 1 },
      {
        opacity: 0,
        ease: 'none',
        immediateRender: false,
        scrollTrigger: {
          start: () => pin.end,
          end: () => pin.end + window.innerHeight * 0.35,
          scrub: true,
          invalidateOnRefresh: true,
        },
      },
    );
  };

  introSettled(stage).then(buildDolly);
}
