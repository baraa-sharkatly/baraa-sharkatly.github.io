import { autoplayAllowed } from './env';

/**
 * Muted preview loops. Sources are attached lazily, only one "owner" plays at a time per
 * caller, and everything pauses while the tab is hidden or the viewer is open.
 */
const registered = new WeakSet<HTMLVideoElement>();
const wanted = new Set<HTMLVideoElement>();
let suspended = false;

function register(v: HTMLVideoElement) {
  if (registered.has(v)) return;
  registered.add(v);
  v.addEventListener('playing', () => v.classList.add('is-playing'));
  v.addEventListener('error', () => v.classList.remove('is-playing'));
}

export function ensureSrc(v: HTMLVideoElement) {
  if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.src;
}

export function playPreview(v: HTMLVideoElement | null | undefined) {
  if (!v || !autoplayAllowed) return;
  register(v);
  wanted.add(v);
  if (suspended || document.hidden) return;
  ensureSrc(v);
  v.muted = true;
  v.play().catch(() => v.classList.remove('is-playing'));
}

export function pausePreview(v: HTMLVideoElement | null | undefined) {
  if (!v) return;
  wanted.delete(v);
  v.pause();
}

export function suspendPreviews(on: boolean) {
  suspended = on;
  wanted.forEach((v) => (on ? v.pause() : v.play().catch(() => {})));
}

document.addEventListener('visibilitychange', () => {
  wanted.forEach((v) => (document.hidden || suspended ? v.pause() : v.play().catch(() => {})));
});
