import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { autoplayAllowed, clock, env, $, $$ } from './env';
import { pausePreview, playPreview } from './videos';

type Clip = { id: string; title: string; client: string; sector: string; summary: string; tags: string[]; tc: string; preview: string };

/**
 * Shot 04 — Locked off. The edit suite: a program monitor over a multi-track timeline.
 * Hover or focus a clip to cue it on the monitor; filters dim tracks outside a discipline.
 */
export function initSuite() {
  const section = $('#index');
  const dataEl = $('[data-clip-data]');
  if (!section || !dataEl) return;
  const clips: Clip[] = JSON.parse(dataEl.textContent || '[]');
  const byId = new Map(clips.map((c) => [c.id, c]));

  /* ── Filters (shared by timeline + rows, also driven from the Craft section) ── */
  const buttons = $$<HTMLButtonElement>('[data-filter-btn]', section);
  const tracks = $$('[data-track]', section);
  const rows = $$('[data-row]', section);

  const applyFilter = (key: string) => {
    section.dataset.filter = key;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filterBtn === key)));
    const match = (el: HTMLElement) => key === 'all' || (el.dataset.disciplines ?? '').split(' ').includes(key);
    tracks.forEach((t) => {
      const on = match(t);
      t.querySelectorAll('.clip').forEach((c) => c.classList.toggle('is-dim', !on));
    });
    rows.forEach((r) => (r.hidden = !match(r)));
    ScrollTrigger.refresh();
  };

  buttons.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.filterBtn || 'all')));
  document.addEventListener('click', (e) => {
    const link = (e.target as HTMLElement).closest<HTMLElement>('[data-filter-link]');
    if (link) applyFilter(link.dataset.filterLink || 'all');
  });

  /* ── Program monitor (desktop) ── */
  const screen = $('[data-monitor]', section);
  const video = $<HTMLVideoElement>('[data-monitor-video]', section);
  const tc = $('[data-monitor-tc]', section);
  const meta = $('[data-monitor-meta]', section);
  const timeline = $('[data-timeline]', section);
  if (!screen || !video || !meta || !timeline) return;

  const img = screen.querySelector('img')!;
  const source = screen.querySelector('source')!;
  const mClient = $('[data-m-client]', meta)!;
  const mTitle = $('[data-m-title]', meta)!;
  const mSector = $('[data-m-sector]', meta)!;
  const mSummary = $('[data-m-summary]', meta)!;
  const mOpen = $<HTMLButtonElement>('[data-m-open]', meta)!;
  const clipEls = $$<HTMLButtonElement>('[data-clip]', section);

  let current = mOpen.dataset.film || clips[0]?.id;
  let inView = false;
  let timer = 0;

  const cue = (id: string) => {
    const c = byId.get(id);
    if (!c || id === current) return;
    current = id;
    clipEls.forEach((el) => el.classList.toggle('is-active', el.dataset.clip === id));
    const base = c.preview.replace(/preview.mp4$/, '');
    // Take over from the lazy loader so it never swaps the first poster back in.
    img.removeAttribute('data-src');
    img.removeAttribute('data-srcset');
    source.removeAttribute('data-srcset');
    source.srcset = `${base}poster-400.avif 400w, ${base}poster-720.avif 720w`;
    img.srcset = `${base}poster-400.webp 400w, ${base}poster-720.webp 720w`;
    img.src = `${base}poster-400.webp`;
    video.classList.remove('is-playing');
    video.dataset.src = c.preview;
    video.removeAttribute('src');
    if (inView && autoplayAllowed) playPreview(video);
    if (tc) tc.textContent = c.tc;
    mClient.textContent = c.client;
    mTitle.textContent = c.title;
    mSector.textContent = c.sector;
    mSummary.textContent = c.summary;
    mOpen.dataset.film = id;
  };

  const schedule = (id: string | undefined) => {
    if (!id) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => cue(id), 70);
  };

  clipEls.forEach((el) => {
    el.addEventListener('pointerenter', () => schedule(el.dataset.clip));
    el.addEventListener('focus', () => schedule(el.dataset.clip));
  });

  const firstId = current;
  if (firstId) {
    video.dataset.src = byId.get(firstId)?.preview ?? '';
    clipEls.find((el) => el.dataset.clip === firstId)?.classList.add('is-active');
  }

  ScrollTrigger.create({
    trigger: screen,
    start: 'top bottom',
    end: 'bottom top',
    onToggle: (self) => {
      inView = self.isActive && getComputedStyle(screen).display !== 'none';
      if (inView) playPreview(video);
      else pausePreview(video);
    },
  });

  /* ── Filmstrip thumbnails: attach only when the timeline is close ── */
  new IntersectionObserver(
    (entries, obs) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      clipEls.forEach((el) => el.style.setProperty('--poster', `url(${el.dataset.poster})`));
      obs.disconnect();
    },
    { rootMargin: '600px 0px' },
  ).observe(timeline);

  /* ── Playhead follows the pointer across the lanes ── */
  const playhead = $('[data-playhead]', timeline);
  const phTc = $('[data-playhead-tc]', timeline);
  const lane = timeline.querySelector<HTMLElement>('.track__lane');
  const max = Number(timeline.dataset.max || 0);
  if (playhead && lane && env.finePointer) {
    timeline.addEventListener('pointermove', (e) => {
      const tr = timeline.getBoundingClientRect();
      const lr = lane.getBoundingClientRect();
      const x = Math.min(Math.max(e.clientX, lr.left), lr.right);
      playhead.style.transform = `translateX(${x - tr.left}px)`;
      if (phTc) phTc.textContent = clock(((x - lr.left) / lr.width) * max);
    });
  }
}
