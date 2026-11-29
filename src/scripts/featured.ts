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
 * each frame rises out of the dark, holds focus (and plays) at the focal plane, then
 * slides past the lens.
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
  const videos = items.map((it) => it.querySelector<HTMLVideoElement>('video[data-preview]'));

  // Posters attach one screen before the section arrives (IO is unreliable on 3D-transformed items).
  const loadAll = () => items.forEach((it) => it.querySelectorAll<HTMLImageElement>('img[data-src]').forEach(loadPoster));
  ScrollTrigger.create({ trigger: section, start: 'top bottom+=100%', once: true, onEnter: loadAll });

  // Reduced motion: keep the static grid; previews stay as posters.
  if (env.reduced) return;

  section.classList.add('is-3d');

  const GAP = 1500; // distance between frames along Z (px)
  const PASS = 620; // how far past the lens a frame travels before it's gone
  const FAR = GAP * 3.1;
  const n = items.length;
  const camStart = -GAP * 0.35;
  const camEnd = (n - 1) * GAP + GAP * 0.25;

  const offsets = () => {
    const narrow = window.innerWidth < 900;
    const x = narrow ? window.innerWidth * 0.15 : Math.min(window.innerWidth * 0.2, 380);
    return items.map((_, i) => (i % 2 === 0 ? -x : x) * dir);
  };
  let xs = offsets();

  let active = -1;
  let split: SplitText | null = null;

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
    // Info sits on the side opposite the frame.
    const left = xs[i] > 0;
    infoEl.classList.toggle('on-left', left);
    infoEl.classList.toggle('on-right', !left);
  };

  const setActive = (i: number) => {
    if (i === active) return;
    if (active >= 0) pausePreview(videos[active]);
    active = i;
    if (i >= 0) {
      setInfo(i);
      playPreview(videos[i]);
    }
    gsap.to(infoEl, { autoAlpha: i >= 0 ? 1 : 0, duration: 0.3 });
  };

  let live = false;
  const render = (progress: number) => {
    const cam = camStart + (camEnd - camStart) * progress;
    let best = -1;
    let bestDist = Infinity;
    items.forEach((item, i) => {
      const z = -i * GAP + cam;
      let opacity = 1;
      if (z < -FAR) opacity = 0;
      else if (z < -GAP * 1.6) opacity = gsap.utils.mapRange(-FAR, -GAP * 1.6, 0, 0.75, z);
      else if (z < 0) opacity = gsap.utils.mapRange(-GAP * 1.6, 0, 0.75, 1, z);
      else opacity = gsap.utils.clamp(0, 1, 1 - z / PASS);
      const dim = z < 0 ? gsap.utils.clamp(0, 0.75, -z / (GAP * 2.2)) : 0;
      item.style.transform = `translate3d(${xs[i]}px, 0, ${z}px)`;
      item.style.opacity = opacity.toFixed(3);
      item.style.visibility = opacity > 0.01 ? 'visible' : 'hidden';
      item.style.setProperty('--dim', dim.toFixed(3));
      item.style.zIndex = String(1000 + Math.round(z));
      item.style.pointerEvents = z > -GAP * 0.6 && z < PASS * 0.45 ? 'auto' : 'none';
      const dist = Math.abs(z + GAP * 0.05);
      if (z > -GAP * 0.6 && z < PASS * 0.55 && dist < bestDist) {
        best = i;
        bestDist = dist;
      }
    });
    if (progressEl) progressEl.style.transform = `scaleY(${progress})`;
    if (live) setActive(best);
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
      xs = offsets();
      render(self.progress);
    },
    onToggle: (self) => {
      live = self.isActive;
      if (live) render(self.progress);
      else setActive(-1);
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
}
