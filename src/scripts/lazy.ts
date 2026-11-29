import { $$ } from './env';

/** Swap a deferred poster's data-* sources in. Safe to call twice. */
export function loadPoster(img: HTMLImageElement) {
  if (!img.dataset.src) return;
  img.parentElement?.querySelectorAll<HTMLSourceElement>('source[data-srcset]').forEach((s) => {
    s.srcset = s.dataset.srcset!;
    s.removeAttribute('data-srcset');
  });
  if (img.dataset.srcset) img.srcset = img.dataset.srcset;
  img.src = img.dataset.src;
  img.removeAttribute('data-src');
  img.removeAttribute('data-srcset');
}

/**
 * Attaches poster sources shortly before they scroll (or pan) into view.
 * Generous margins on both axes so horizontally panned frames are ready in time.
 * Images inside [data-lazy-manual] are loaded by their section's own scroll logic.
 */
export function initLazy() {
  const imgs = $$<HTMLImageElement>('img[data-src]').filter((img) => !img.closest('[data-lazy-manual]'));

  if (!('IntersectionObserver' in window)) {
    imgs.forEach(loadPoster);
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        loadPoster(e.target as HTMLImageElement);
        io.unobserve(e.target);
      });
    },
    { rootMargin: '700px 60%' },
  );
  imgs.forEach((img) => io.observe(img));
}
