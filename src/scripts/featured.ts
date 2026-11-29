import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { dir, env, $, $$ } from './env';
import { pausePreview, playPreview } from './videos';
import { loadPoster } from './lazy';
import { scrollToTarget } from './main';

type Info = { id: string; title: string; client: string; accent: string; tags: string[]; duration: string };

/**
 * Shot 03 — Tracking shot.
 * The selected films hang in depth along a Z axis. Scrolling dollies the camera forward:
 * each frame rises out of the dark (dimmed, defocused), racks into focus at the focal plane
 * (and plays), then slides past the lens. A giant outlined numeral hangs behind each frame
 * and drifts at half its speed.
 */
export function initFeatured() {
  const section = $('#work');
  const stage = $('[data-z-stage]');
  const items = $$('[data-z-item]');
  const infoEl = $('[data-z-info]');
  const dataEl = $('[data-z-data]');
  if (!section || !stage || !items.length || !infoEl || !dataEl) return;

  const info: Info[] = JSON.parse(dataEl.textContent || '[]');
  const noEl = $('[data-z-no]', infoEl)!;
  const durEl = $('[data-z-dur]', infoEl)!;
  const titleEl = $('[data-z-title]', infoEl)!;
  const clientEl = $('[data-z-client]', infoEl)!;
  const tagsEl = $('[data-z-tags]', infoEl)!;
  const watch = $<HTMLButtonElement>('[data-z-watch]', infoEl)!;
  const progressEl = $('[data-z-progress]');
  const depthEl = $('[data-z-depth]', stage);
  const ticks = $$('[data-z-tick]', stage);
  const readouts = $$('[data-z-readout]', stage);
  const nums = $$('[data-z-num]', stage);
  const videos = items.map((it) => it.querySelector<HTMLVideoElement>('video[data-preview]'));
  const scrubBars = items.map((it) => it.querySelector<HTMLElement>('[data-z-scrub]'));

  // Posters attach one screen before the section arrives (IO is unreliable on 3D-transformed items).
  const loadAll = () => items.forEach((it) => it.querySelectorAll<HTMLImageElement>('img[data-src]').forEach(loadPoster));
  ScrollTrigger.create({ trigger: section, start: 'top bottom+=100%', once: true, onEnter: loadAll });

  // Reduced motion: keep the static grid; previews stay as posters.
  if (env.reduced) return;

  section.classList.add('is-3d');

  const GAP = 1500; // distance between frames along Z (px)
  const PASS = 320; // how far past the lens a frame travels before it's gone (desktop)
  const PASS_NARROW = 200; // <900px: gone sooner, so a passing frame never covers the next one
  const FAR = GAP * 2.1; // beyond this a frame is invisible: at most two far frames ever show
  const FAR_START = 150; // behind this a frame counts as "far" (dimmed + defocused)
  const FOCUS_BAND = 80; // |z| under this = on the focal plane
  const NUM_BACK = 350; // numerals hang this far behind their frame at focus
  const n = items.length;
  const total = String(n).padStart(2, '0');
  const camStart = -GAP * 0.35;
  const camEnd = (n - 1) * GAP + GAP * 0.12;

  /** Camera dwell: eases the dolly so it lingers on each frame and moves faster between them. */
  const dwell = (cam: number) => {
    const u = cam / GAP;
    const i = Math.round(u);
    const f = u - i;
    return (i + Math.sign(f) * 0.5 * Math.pow(Math.abs(f) * 2, 1.5)) * GAP;
  };

  // Layout metrics: measured on refresh only, never inside the render loop.
  let narrow = false;
  let passLen = PASS;
  let lat = 0; // lateral drift per px of depth: far frames queue up toward the inline-start side
  let xs: number[] = [];
  let nx: number[] = [];
  let ny = 0;
  const measure = () => {
    const w = window.innerWidth;
    narrow = w < 900;
    passLen = narrow ? PASS_NARROW : PASS;
    lat = narrow ? 0.1 : 0.5;
    // Frames stay on the inline-end half (the info cell owns the inline-start side) and sway between two lanes.
    const a = narrow ? -w * 0.05 : Math.min(w * 0.1, 190);
    const b = narrow ? w * 0.05 : Math.min(w * 0.22, 420);
    xs = items.map((_, i) => (i % 2 === 0 ? a : b) * dir);
    const fw = items[0].offsetWidth;
    const fh = items[0].offsetHeight;
    // Desktop: the numeral peeks out on the inline-start side of its frame. Narrow: it straddles the frame.
    nx = xs.map((x) => (narrow ? 0 : x - dir * fw * 0.78));
    ny = -fh * (narrow ? 0.06 : 0.2);
  };
  measure();

  // Ruler ticks sit where each film reaches the focal plane.
  ticks.forEach((tick, i) => {
    tick.style.top = `${(((i * GAP - camStart) / (camEnd - camStart)) * 100).toFixed(2)}%`;
  });

  let active = -1;
  let focus = -1;
  let split: SplitText | null = null;
  let scrubbing = -1;

  const setInfo = (i: number) => {
    const d = info[i];
    if (!d) return;
    noEl.textContent = String(i + 1).padStart(2, '0');
    durEl.textContent = d.duration;
    clientEl.textContent = d.client;
    tagsEl.innerHTML = '';
    d.tags.forEach((tag) => {
      const li = document.createElement('li');
      li.textContent = tag;
      tagsEl.append(li);
    });
    watch.dataset.film = d.id;
    split?.revert();
    titleEl.textContent = d.title;
    // Arabic letters must stay joined: split by words in RTL, by characters otherwise.
    split = SplitText.create(titleEl, { type: env.rtl ? 'words,lines' : 'chars,lines', mask: 'lines', aria: 'none' });
    gsap.from(env.rtl ? split.words : split.chars, { yPercent: 110, duration: 0.7, ease: 'expo.out', stagger: env.rtl ? 0.06 : 0.018 });
    gsap.fromTo([clientEl, tagsEl, watch], { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.6, stagger: 0.06, ease: 'power3.out' });
  };

  const stopScrub = (resume: boolean) => {
    if (scrubbing < 0) return;
    const i = scrubbing;
    scrubbing = -1;
    items[i].classList.remove('is-scrub');
    if (resume && i === active && live) playPreview(videos[i]);
  };

  const setActive = (i: number) => {
    if (i === active) return;
    stopScrub(false);
    if (active >= 0) pausePreview(videos[active]);
    active = i;
    if (i >= 0) {
      setInfo(i);
      playPreview(videos[i]);
    }
    ticks.forEach((tick, k) => tick.classList.toggle('is-on', k === i));
    gsap.to(infoEl, { autoAlpha: i >= 0 ? 1 : 0, duration: 0.3 });
  };

  // Focus peaking: corners flash red for 120ms and the lens readout ticks in.
  let peakTimer = 0;
  const setFocus = (i: number) => {
    if (i === focus) return;
    focus = i;
    depthEl?.classList.toggle('is-focus', i >= 0);
    infoEl.classList.toggle('is-focus', i >= 0);
    if (i < 0) return;
    const item = items[i];
    item.classList.add('is-peak');
    window.clearTimeout(peakTimer);
    peakTimer = window.setTimeout(() => items.forEach((it) => it.classList.remove('is-peak')), 120);
    const label = `FOCUS · f/1.8 · ${String(i + 1).padStart(2, '0')}/${total}`;
    readouts.forEach((r) => {
      r.textContent = label;
      r.classList.remove('is-tick');
      void r.offsetWidth; // restart the tick-in (runs once per focus change, not per frame)
      r.classList.add('is-tick');
    });
  };

  let live = false;
  const shown: boolean[] = items.map(() => true);
  const numShown: boolean[] = nums.map(() => true);
  const render = (progress: number) => {
    const cam = dwell(camStart + (camEnd - camStart) * progress);
    let best = -1;
    let bestDist = Infinity;
    let inFocus = -1;
    let farRank = 0;
    for (let i = 0; i < n; i++) {
      const item = items[i];
      const z = -i * GAP + cam;

      let opacity = 1;
      if (z <= -FAR) opacity = 0;
      else if (z < -GAP) opacity = gsap.utils.mapRange(-FAR, -GAP, 0, 0.6, z);
      else if (z < 0) opacity = gsap.utils.mapRange(-GAP, 0, 0.6, 1, z);
      else opacity = gsap.utils.clamp(0, 1, 1 - z / passLen);

      // Depth of field: only the two nearest far frames are ever shown; anything deeper is hidden.
      const far = z < -FAR_START ? gsap.utils.clamp(0, 1, (-z - FAR_START) / (GAP * 0.8)) : 0;
      if (far > 0 && ++farRank > 2) opacity = 0;

      const visible = opacity > 0.01;
      if (visible || shown[i]) {
        shown[i] = visible;
        const s = item.style;
        s.visibility = visible ? 'visible' : 'hidden';
        if (visible) {
          // Lateral drift grows with depth squared: the far queue hangs aside, the approach runs down the lane.
          const x = z < 0 ? xs[i] + dir * lat * z * Math.min(1, -z / GAP) : xs[i];
          s.transform = `translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px)`;
          s.opacity = opacity.toFixed(3);
          s.setProperty('--dim', (z < 0 ? gsap.utils.clamp(0, 0.85, -z / (GAP * 1.5)) : 0).toFixed(3));
          s.zIndex = String(1000 + Math.round(z));
          s.pointerEvents = z > -GAP * 0.6 && z < passLen * 0.45 ? 'auto' : 'none';
          const blur = !narrow && far > 0;
          item.classList.toggle('is-far', blur);
          if (blur) s.setProperty('--far', (Math.round(far * 20) / 20).toFixed(2));
        } else {
          s.pointerEvents = 'none';
          item.classList.remove('is-far');
        }
      }

      // Numeral: half the frame's travel, so it drifts against it.
      const num = nums[i];
      if (num) {
        const no = z < 0 ? gsap.utils.clamp(0, 1, (z + GAP * 0.9) / (GAP * 0.6)) : gsap.utils.clamp(0, 1, 1 - z / passLen);
        const nv = no > 0.01;
        if (nv || numShown[i]) {
          numShown[i] = nv;
          num.style.visibility = nv ? 'visible' : 'hidden';
          if (nv) {
            const zn = z * 0.5 - NUM_BACK;
            const xn = nx[i] + dir * lat * zn;
            num.style.transform = `translate3d(${xn.toFixed(1)}px, ${ny.toFixed(1)}px, ${zn.toFixed(1)}px) translate(-50%, -50%)`;
            num.style.opacity = no.toFixed(3);
          }
        }
      }

      if (Math.abs(z) < FOCUS_BAND) inFocus = i;
      const dist = Math.abs(z + GAP * 0.05);
      if (z > -GAP * 0.6 && z < passLen * 0.55 && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    }
    if (progressEl) progressEl.style.transform = `scaleY(${progress.toFixed(4)})`;
    if (live) {
      setActive(best);
      setFocus(inFocus);
    }
  };

  const st = ScrollTrigger.create({
    trigger: stage,
    start: 'top top',
    end: () => `+=${window.innerHeight * (n * 0.9)}`,
    pin: true,
    scrub: true,
    invalidateOnRefresh: true,
    onUpdate: (self) => render(self.progress),
    onRefresh: (self) => {
      measure();
      render(self.progress);
    },
    onToggle: (self) => {
      live = self.isActive;
      if (live) render(self.progress);
      else {
        setActive(-1);
        setFocus(-1);
      }
    },
  });

  render(0);
  setActive(-1);
  gsap.set(infoEl, { autoAlpha: 0 });

  // Keyboard: focusing a frame scrolls the camera to it.
  items.forEach((item, i) => {
    item.querySelector('button')?.addEventListener('focus', () => {
      const p = (i * GAP - camStart) / (camEnd - camStart);
      const y = st.start + (st.end - st.start) * gsap.utils.clamp(0, 1, p);
      if (Math.abs(window.scrollY - y) > 4) scrollToTarget(y, true);
    });
  });

  // Hover-scrub (fine pointers): pointer x across the focused frame scrubs its preview.
  if (env.finePointer) {
    let raf = 0;
    let px = 0;
    let target = 0;
    items.forEach((item, i) => {
      const btn = item.querySelector<HTMLElement>('button');
      const v = videos[i];
      const bar = scrubBars[i];
      if (!btn || !v) return;
      const seek = () => {
        if (!v.seeking && Math.abs(v.currentTime - target) > 0.03) v.currentTime = target;
      };
      v.addEventListener('seeked', () => {
        if (scrubbing === i) seek();
      });
      const apply = () => {
        raf = 0;
        if (i !== active || !live || !Number.isFinite(v.duration) || v.duration <= 0) return;
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0) return;
        const p = gsap.utils.clamp(0, 1, (px - rect.left) / rect.width);
        if (scrubbing !== i) {
          stopScrub(false);
          scrubbing = i;
          pausePreview(v);
          item.classList.add('is-scrub');
        }
        if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
        target = p * v.duration;
        seek();
      };
      btn.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || i !== active) return;
        px = e.clientX;
        if (!raf) raf = requestAnimationFrame(apply);
      });
      btn.addEventListener('pointerleave', () => {
        if (scrubbing === i) stopScrub(true);
      });
    });
  }
}
