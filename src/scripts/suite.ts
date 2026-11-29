import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { autoplayAllowed, clock, env, $, $$ } from './env';
import { pausePreview, playPreview } from './videos';

type Clip = {
  id: string;
  no: string;
  track: string;
  dur: number;
  len: string;
  title: string;
  client: string;
  sector: string;
  summary: string;
  tags: string[];
  tc: string;
  preview: string;
};

type Span = { l: number; r: number };
type Geo = { tl: number; l: number; r: number; clips: Map<Element, Span>; edges: Map<Element, number[]> };

const SNAP = 8;
const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/**
 * Shot 04 — Locked off. The edit suite: a program monitor over a multi-track timeline.
 * Hover or focus a clip to cue it on the monitor, drag across it to scrub; filters dim
 * tracks outside a discipline.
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

  initRowProgress(section);

  /* ── Program monitor (desktop) ── */
  const screen = $('[data-monitor]', section);
  const video = $<HTMLVideoElement>('[data-monitor-video]', section);
  const tc = $('[data-monitor-tc]', section);
  const meta = $('[data-monitor-meta]', section);
  const timeline = $('[data-timeline]', section);
  if (!screen || !video || !meta || !timeline) return;

  const desk = screen.closest<HTMLElement>('.suite__desk') ?? section;
  const img = screen.querySelector('img')!;
  const source = screen.querySelector('source')!;
  const scrubBar = $('[data-monitor-scrub]', screen);
  const mClient = $('[data-m-client]', meta)!;
  const mTitle = $('[data-m-title]', meta)!;
  const mSector = $('[data-m-sector]', meta)!;
  const mSummary = $('[data-m-summary]', meta)!;
  const mOpen = $<HTMLButtonElement>('[data-m-open]', meta)!;
  const mNo = $('[data-m-no]', meta);
  const mTrack = $('[data-m-track]', meta);
  const mDur = $('[data-m-dur]', meta);
  const mTags = $('[data-m-tags]', meta);
  const clipEls = $$<HTMLButtonElement>('[data-clip]', section);

  let current = mOpen.dataset.film || clips[0]?.id;
  let inView = false;
  let timer = 0;

  /* The audio meters run off this flag, so they only move while pictures do. */
  const rolling = (on: boolean) => desk.toggleAttribute('data-playing', on);
  video.addEventListener('playing', () => rolling(true));
  ['pause', 'waiting', 'emptied', 'error'].forEach((ev) => video.addEventListener(ev, () => rolling(false)));

  /* ── Hover-scrub: pointer x inside a clip drives the monitor's currentTime ── */
  let scrubbing = false;
  let scrubRel = 0;
  let seekDirty = false;
  let idle = 0;

  const seek = () => {
    if (video.seeking) {
      seekDirty = true;
      return;
    }
    seekDirty = false;
    const d = video.duration;
    if (Number.isFinite(d) && d > 0) video.currentTime = Math.min(scrubRel * d, d - 0.05);
  };
  video.addEventListener('seeked', () => {
    if (scrubbing && seekDirty) seek();
  });

  const endScrub = (resume = true) => {
    clearTimeout(idle);
    if (!scrubbing) return;
    scrubbing = false;
    seekDirty = false;
    screen.classList.remove('is-scrubbing');
    if (resume && inView) playPreview(video);
  };

  const scrub = (id: string, rel: number) => {
    // Nothing to scrub until this clip is the one on the monitor and its metadata is in.
    if (!autoplayAllowed || id !== current || video.readyState < 1) return;
    if (!scrubbing) {
      scrubbing = true;
      video.pause();
      screen.classList.add('is-scrubbing');
    }
    scrubRel = rel;
    if (scrubBar) scrubBar.style.transform = `scaleX(${rel.toFixed(4)})`;
    seek();
    // A resting pointer hands the monitor back to the loop.
    clearTimeout(idle);
    idle = window.setTimeout(endScrub, 900);
  };

  const cue = (id: string) => {
    const c = byId.get(id);
    if (!c || id === current) return;
    endScrub(false);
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
    if (mNo) mNo.textContent = c.no;
    if (mTrack) mTrack.textContent = c.track;
    if (mDur) mDur.textContent = clock(c.dur);
    if (mTags) mTags.textContent = c.tags.join(' · ');
    mOpen.dataset.film = id;
    screen.dataset.film = id;
    screen.dataset.cursorDuration = c.len;
  };

  const schedule = (id: string | undefined) => {
    if (!id) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => cue(id), 70);
  };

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
      else {
        endScrub(false);
        pausePreview(video);
      }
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

  /* ── Playhead: follows the pointer, snaps to cut points, flags the clip under it ── */
  const playhead = $('[data-playhead]', timeline);
  const phTitle = $('[data-playhead-title]', timeline);
  const phTc = $('[data-playhead-tc]', timeline);
  const lane = timeline.querySelector<HTMLElement>('.track__lane');
  const max = Number(timeline.dataset.max || 0);

  // Horizontal geometry is measured once per visit (and after a resize), never per move.
  let geo: Geo | null = null;
  const measure = (): Geo | null => {
    if (!lane) return null;
    const tr = timeline.getBoundingClientRect();
    const lr = lane.getBoundingClientRect();
    const spans = new Map<Element, Span>();
    const edges = new Map<Element, number[]>();
    tracks.forEach((t) => {
      const list: number[] = [];
      t.querySelectorAll('[data-clip]').forEach((c) => {
        const r = c.getBoundingClientRect();
        spans.set(c, { l: r.left, r: r.right });
        list.push(r.left, r.right);
      });
      edges.set(t, list);
    });
    geo = { tl: tr.left, l: lr.left, r: lr.right, clips: spans, edges };
    return geo;
  };
  window.addEventListener('resize', () => (geo = null), { passive: true });

  let lastTitle = '';
  let lastTc = '';
  const flag = (x: number, title: string, time: string, g: Geo) => {
    if (!playhead) return;
    playhead.style.transform = `translate3d(${(x - g.tl).toFixed(1)}px,0,0)`;
    // Past the midpoint the flag hangs to the left, so it never leaves the timeline.
    playhead.classList.toggle('is-flip', x - g.l > (g.r - g.l) / 2);
    if (phTitle && title !== lastTitle) phTitle.textContent = lastTitle = title;
    if (phTc && time !== lastTc) phTc.textContent = lastTc = time;
  };

  clipEls.forEach((el) => {
    el.addEventListener('pointerenter', () => schedule(el.dataset.clip));
    el.addEventListener('pointerleave', () => endScrub());
    el.addEventListener('focus', () => {
      schedule(el.dataset.clip);
      // Keyboard: park the playhead on the clip's in-point and flag its full title.
      const c = byId.get(el.dataset.clip || '');
      if (!c || !playhead || !el.matches(':focus-visible')) return;
      const g = measure();
      const span = g?.clips.get(el);
      if (!g || !span) return;
      playhead.classList.add('is-keyed');
      flag(span.l, c.title, clock(c.dur), g);
    });
    el.addEventListener('blur', () => playhead?.classList.remove('is-keyed'));
  });

  if (playhead && lane && env.finePointer) {
    timeline.addEventListener('pointerenter', measure);
    timeline.addEventListener('pointerleave', () => endScrub());
    timeline.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const g = geo ?? measure();
      if (!g) return;
      const target = e.target as HTMLElement;
      const clipEl = target.closest<HTMLElement>('[data-clip]');
      const trackEl = target.closest('[data-track]');
      let x = clamp(e.clientX, g.l, g.r);

      const cuts = trackEl ? g.edges.get(trackEl) : undefined;
      if (cuts) {
        let best = SNAP + 1;
        let snapped = x;
        for (const cut of cuts) {
          const d = Math.abs(cut - x);
          if (d < best) {
            best = d;
            snapped = cut;
          }
        }
        if (best <= SNAP) x = snapped;
      }

      const span = clipEl ? g.clips.get(clipEl) : undefined;
      const c = clipEl ? byId.get(clipEl.dataset.clip || '') : undefined;
      if (c && span) {
        const rel = clamp((x - span.l) / (span.r - span.l), 0, 1);
        flag(x, c.title, `${clock(rel * c.dur)} / ${clock(c.dur)}`, g);
        scrub(c.id, rel);
      } else {
        flag(x, '', clock(((x - g.l) / (g.r - g.l)) * max), g);
      }
    });
  }
}

/**
 * Reel rows: the per-row position thumb is a CSS scroll-driven animation where supported.
 * Elsewhere, mirror the scroll position into --p (one rAF-coalesced write per scroll frame;
 * the scrollable range is measured by a ResizeObserver, not in the scroll handler).
 */
function initRowProgress(section: HTMLElement) {
  if (typeof CSS !== 'undefined' && CSS.supports('animation-timeline: scroll()')) return;
  if (!('ResizeObserver' in window)) return;
  $$('[data-row]', section).forEach((row) => {
    const scroller = row.querySelector<HTMLElement>('.row__scroller');
    const thumb = row.querySelector<HTMLElement>('[data-row-thumb]');
    if (!scroller || !thumb) return;
    let range = 0;
    let queued = false;
    new ResizeObserver(() => (range = scroller.scrollWidth - scroller.clientWidth)).observe(scroller);
    scroller.addEventListener(
      'scroll',
      () => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          thumb.style.setProperty('--p', range > 0 ? clamp(Math.abs(scroller.scrollLeft) / range, 0, 1).toFixed(3) : '0');
        });
      },
      { passive: true },
    );
  });
}
