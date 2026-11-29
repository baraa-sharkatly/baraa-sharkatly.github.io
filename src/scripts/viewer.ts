import { gsap } from 'gsap';
import { clock, env, $ } from './env';
import { suspendPreviews } from './videos';
import { lenis } from './main';

type Film = { id: string; title: string; duration: number; color: string };
type Campaign = {
  id: string;
  client: string;
  sector: string;
  summary: string;
  accent: string;
  disciplines: string[];
  videos: Film[];
};
type Payload = {
  base: string;
  disciplines: Record<string, string>;
  labels: Record<string, string>;
  campaigns: Campaign[];
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * The film viewer: a full-screen vertical feed (swipe / wheel / arrows) of one campaign.
 * Real playback with sound, custom controls, deep links (#film/<id>), and graceful
 * loading and error states.
 */
export function initViewer() {
  const dialog = $<HTMLDialogElement>('[data-viewer]');
  const dataEl = $('[data-viewer-data]');
  if (!dialog || !dataEl) return;
  const data: Payload = JSON.parse(dataEl.textContent || '{}');
  const L = data.labels;

  const feed = $('[data-viewer-feed]', dialog)!;
  const vClient = $('[data-v-client]', dialog)!;
  const vTitle = $('[data-v-title]', dialog)!;
  const vSector = $('[data-v-sector]', dialog)!;
  const vSummary = $('[data-v-summary]', dialog)!;
  const vTags = $('[data-v-tags]', dialog)!;
  const vCount = $('[data-v-count]', dialog)!;
  const vList = $('[data-v-list]', dialog)!;
  const btnPlay = $<HTMLButtonElement>('[data-v-play]', dialog)!;
  const btnMute = $<HTMLButtonElement>('[data-v-mute]', dialog)!;
  const btnPrev = $<HTMLButtonElement>('[data-v-prev]', dialog)!;
  const btnNext = $<HTMLButtonElement>('[data-v-next]', dialog)!;
  const btnClose = $<HTMLButtonElement>('[data-v-close]', dialog)!;
  const seek = $<HTMLInputElement>('[data-v-seek]', dialog)!;
  const progress = $('[data-v-progress]', dialog)!;
  const tc = $('[data-v-tc]', dialog)!;
  const hint = $<HTMLButtonElement>('[data-v-hint]', dialog)!;

  const findCampaign = (filmId: string) => data.campaigns.find((c) => c.videos.some((v) => v.id === filmId));
  const url = (id: string, file: string) => `${data.base}${id}/${file}`;

  let campaign: Campaign | null = null;
  let slides: HTMLElement[] = [];
  let index = -1;
  let muted = false;
  let raf = 0;
  let pushed = false;
  let observer: IntersectionObserver | null = null;
  let seeking = false;
  let opener: HTMLElement | null = null;

  const videoAt = (i: number) => slides[i]?.querySelector('video') ?? null;
  const activeVideo = () => videoAt(index);

  /* ── Build ── */
  const slideHTML = (f: Film, c: Campaign) => `
    <section class="vslide" data-id="${f.id}" aria-label="${esc(f.title)} — ${esc(c.client)}">
      <div class="vslide__frame" style="background:${f.color}">
        <picture>
          <source type="image/avif" srcset="${url(f.id, 'poster-720.avif')}">
          <img src="${url(f.id, 'poster-720.webp')}" width="720" height="1280" alt="" decoding="async">
        </picture>
        <video playsinline preload="none" data-src="${url(f.id, 'full.mp4')}" poster="${url(f.id, 'poster-720.webp')}"></video>
        <div class="vslide__state vslide__loading" hidden><span class="vslide__spinner"></span></div>
        <div class="vslide__state vslide__error" hidden>
          <p>${esc(L.error)}</p>
          <button type="button" class="pill" data-v-retry>${esc(L.retry)}</button>
        </div>
      </div>
    </section>`;

  const build = (c: Campaign) => {
    campaign = c;
    feed.innerHTML = c.videos.map((f) => slideHTML(f, c)).join('');
    slides = Array.from(feed.querySelectorAll<HTMLElement>('.vslide'));
    vList.innerHTML = c.videos
      .map(
        (f, i) => `<li><button type="button" data-v-goto="${i}">
          <img src="${url(f.id, 'poster-400.webp')}" alt="" width="400" height="711" loading="lazy">
          <span><span class="mono">${String(i + 1).padStart(2, '0')} · ${clock(f.duration)}</span>${esc(f.title)}</span>
        </button></li>`,
      )
      .join('');
    vClient.textContent = c.client;
    vSector.textContent = c.sector;
    vSummary.textContent = c.summary;
    vTags.innerHTML = c.disciplines.map((d) => `<li>${esc(data.disciplines[d] ?? d)}</li>`).join('');

    slides.forEach((slide, i) => {
      const v = slide.querySelector('video')!;
      const loading = slide.querySelector<HTMLElement>('.vslide__loading')!;
      const error = slide.querySelector<HTMLElement>('.vslide__error')!;
      v.addEventListener('waiting', () => (loading.hidden = false));
      v.addEventListener('playing', () => {
        loading.hidden = true;
        error.hidden = true;
        v.classList.add('is-ready');
        if (i === index) syncPlayState();
      });
      v.addEventListener('pause', () => i === index && syncPlayState());
      v.addEventListener('canplay', () => (loading.hidden = true));
      v.addEventListener('error', () => {
        loading.hidden = true;
        error.hidden = false;
      });
      v.addEventListener('click', () => togglePlay());
      error.querySelector('[data-v-retry]')?.addEventListener('click', () => {
        error.hidden = true;
        v.removeAttribute('src');
        v.load();
        load(v);
        start(i);
      });
    });

    observer?.disconnect();
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting && e.intersectionRatio > 0.6) setActive(slides.indexOf(e.target as HTMLElement));
        });
      },
      { root: feed, threshold: [0.6] },
    );
    slides.forEach((s) => observer!.observe(s));
  };

  const load = (v: HTMLVideoElement | null, preload: 'auto' | 'metadata' = 'auto') => {
    if (!v) return;
    v.preload = preload;
    if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
  };

  /* ── Playback ── */
  const syncPlayState = () => {
    const v = activeVideo();
    const paused = !v || v.paused;
    btnPlay.classList.toggle('is-paused', paused);
    btnPlay.setAttribute('aria-label', paused ? L.play : L.pause);
    btnMute.setAttribute('aria-pressed', String(muted));
    btnMute.setAttribute('aria-label', muted ? L.unmute : L.mute);
  };

  const start = (i: number) => {
    const v = videoAt(i);
    if (!v) return;
    load(v);
    v.muted = muted;
    v.play()
      .then(() => {
        hint.hidden = !muted;
      })
      .catch(() => {
        // Browser refused audible autoplay: fall back to muted and offer sound.
        if (!v.muted) {
          muted = true;
          v.muted = true;
          v.play().catch(() => syncPlayState());
          hint.hidden = false;
        }
        syncPlayState();
      });
    syncPlayState();
  };

  const togglePlay = () => {
    const v = activeVideo();
    if (!v) return;
    if (v.paused) start(index);
    else v.pause();
  };

  const setMuted = (m: boolean) => {
    muted = m;
    const v = activeVideo();
    if (v) v.muted = m;
    hint.hidden = true;
    syncPlayState();
  };

  const loop = () => {
    const v = activeVideo();
    if (v && !seeking) {
      const d = v.duration || campaign?.videos[index]?.duration || 0;
      const p = d ? v.currentTime / d : 0;
      progress.style.transform = `scaleX(${p})`;
      seek.value = String(Math.round(p * 1000));
      tc.textContent = `${clock(v.currentTime)} / ${clock(d)}`;
    }
    raf = requestAnimationFrame(loop);
  };

  const setActive = (i: number) => {
    if (i < 0 || i === index || !campaign) return;
    const prev = activeVideo();
    if (prev) prev.pause();
    index = i;
    const film = campaign.videos[i];
    vTitle.textContent = film.title;
    vCount.textContent = `${String(i + 1).padStart(2, '0')} / ${String(campaign.videos.length).padStart(2, '0')}`;
    vList.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-current', String(k === i)));
    btnPrev.disabled = i === 0;
    btnNext.disabled = i === campaign.videos.length - 1;
    history.replaceState(history.state, '', `#film/${film.id}`);
    start(i);
    load(videoAt(i + 1), 'metadata');
    gsap.fromTo(vTitle, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' });
  };

  const goTo = (i: number, instant = false) => {
    const slide = slides[i];
    if (!slide) return;
    feed.scrollTo({ top: slide.offsetTop, behavior: instant || env.reduced ? 'auto' : 'smooth' });
  };

  /* ── Open / close ── */
  const open = (filmId: string, from?: HTMLElement | null, push = true) => {
    const c = findCampaign(filmId);
    if (!c) return;
    if (!dialog.open) opener = (document.activeElement as HTMLElement) ?? null;
    if (campaign?.id !== c.id || !slides.length) build(c);
    const i = c.videos.findIndex((v) => v.id === filmId);
    suspendPreviews(true);
    lenis?.stop();
    if (!dialog.open) dialog.showModal();
    document.documentElement.classList.add('viewer-open');
    document.dispatchEvent(new CustomEvent('viewer:toggle', { detail: true }));
    // Push before setActive() so its replaceState edits the viewer's own history entry.
    if (push && !history.state?.film) {
      history.pushState({ film: filmId }, '', `#film/${filmId}`);
      pushed = true;
    }
    index = -1;
    goTo(i, true);
    setActive(i);
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);


    // FLIP: grow the frame out of the poster that was clicked.
    const frame = slides[i]?.querySelector<HTMLElement>('.vslide__frame');
    const rect = from?.getBoundingClientRect();
    if (frame && rect && rect.width > 0 && !env.reduced) {
      const fr = frame.getBoundingClientRect();
      gsap.fromTo(
        frame,
        {
          x: rect.left + rect.width / 2 - (fr.left + fr.width / 2),
          y: rect.top + rect.height / 2 - (fr.top + fr.height / 2),
          scale: rect.height / fr.height,
          borderRadius: 6,
        },
        { x: 0, y: 0, scale: 1, borderRadius: window.innerWidth > 1100 ? 10 : 0, duration: 0.75, ease: 'expo.out', clearProps: 'transform' },
      );
      gsap.fromTo(dialog, { backgroundColor: 'rgba(6,6,7,0)' }, { backgroundColor: 'rgba(6,6,7,1)', duration: 0.45, clearProps: 'backgroundColor' });
      gsap.from(dialog.querySelectorAll('.viewer__info, .viewer__list, .viewer__controls, .viewer__close'), {
        opacity: 0,
        y: 16,
        duration: 0.6,
        delay: 0.25,
        stagger: 0.05,
        ease: 'power3.out',
      });
    }
    requestAnimationFrame(() => btnPlay.focus({ preventScroll: true }));
  };

  const close = () => {
    if (!dialog.open) return;
    slides.forEach((s) => s.querySelector('video')?.pause());
    cancelAnimationFrame(raf);
    dialog.close();
    document.documentElement.classList.remove('viewer-open');
    document.dispatchEvent(new CustomEvent('viewer:toggle', { detail: false }));
    hint.hidden = true;
    lenis?.start();
    suspendPreviews(false);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  };

  const requestClose = () => {
    if (!dialog.open) return;
    if (pushed && history.state?.film) {
      history.back(); // popstate closes
    } else {
      close();
      history.replaceState(null, '', location.pathname + location.search);
    }
    pushed = false;
  };

  /* ── Wiring ── */
  document.addEventListener('click', (e) => {
    const trigger = (e.target as HTMLElement).closest<HTMLElement>('[data-film]');
    if (!trigger || dialog.contains(trigger)) return;
    e.preventDefault();
    // data-film-from lets a control (e.g. the hero's sound button) grow the viewer out of another frame.
    const fromSel = trigger.dataset.filmFrom;
    const from =
      (fromSel ? document.querySelector<HTMLElement>(fromSel) : null) ??
      trigger.querySelector<HTMLElement>('.frame') ??
      trigger.closest<HTMLElement>('.z-item')?.querySelector<HTMLElement>('.frame') ??
      trigger;
    open(trigger.dataset.film!, from);
  });

  btnClose.addEventListener('click', requestClose);
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    requestClose();
  });
  btnPlay.addEventListener('click', togglePlay);
  btnMute.addEventListener('click', () => setMuted(!muted));
  hint.addEventListener('click', () => setMuted(false));
  btnPrev.addEventListener('click', () => goTo(index - 1));
  btnNext.addEventListener('click', () => goTo(index + 1));
  vList.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-v-goto]');
    if (b) goTo(Number(b.dataset.vGoto));
  });

  seek.addEventListener('input', () => {
    const v = activeVideo();
    seeking = true;
    if (v && v.duration) {
      v.currentTime = (Number(seek.value) / 1000) * v.duration;
      progress.style.transform = `scaleX(${Number(seek.value) / 1000})`;
    }
  });
  seek.addEventListener('change', () => (seeking = false));
  seek.addEventListener('pointerup', () => (seeking = false));

  // Escape is handled at document level: focus may still sit on the opener for a frame,
  // and Chrome can skip the dialog's cancel event after a prevented one.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !dialog.open) return;
    e.preventDefault();
    requestClose();
  });

  dialog.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    if (target.matches('input')) return;
    const nextKeys = ['ArrowDown', 'PageDown', env.rtl ? 'ArrowLeft' : 'ArrowRight'];
    const prevKeys = ['ArrowUp', 'PageUp', env.rtl ? 'ArrowRight' : 'ArrowLeft'];
    if (nextKeys.includes(e.key)) {
      e.preventDefault();
      goTo(index + 1);
    } else if (prevKeys.includes(e.key)) {
      e.preventDefault();
      goTo(index - 1);
    } else if ((e.key === ' ' || e.key === 'k') && !target.matches('button')) {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'm') {
      setMuted(!muted);
    }
  });

  window.addEventListener('popstate', () => {
    const m = location.hash.match(/^#film\/([\w-]+)$/);
    if (m) open(m[1], null, false);
    else close();
  });

  // Deep link on first load.
  const m = location.hash.match(/^#film\/([\w-]+)$/);
  if (m && findCampaign(m[1])) {
    muted = true; // no user gesture yet: start muted, offer sound
    open(m[1], null, false);
    history.replaceState({ film: m[1] }, '', location.hash);
  }
}
