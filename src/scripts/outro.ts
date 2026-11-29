import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { env, $ } from './env';

/** Shot 06 — Crane: the portrait rises past the text while the camera lifts. */
export function initAbout() {
  const photo = $('[data-crane-photo]');
  const text = $('[data-crane-text]');
  if (!photo || !text || env.reduced) return;

  gsap.fromTo(
    photo,
    { yPercent: 12, scale: 1.06 },
    { yPercent: -8, scale: 1, ease: 'none', scrollTrigger: { trigger: photo, start: 'top bottom', end: 'bottom top', scrub: true } },
  );

  const lead = text.querySelector('.about__lead');
  if (lead) {
    const split = SplitText.create(lead, { type: 'lines', mask: 'lines', aria: 'none' });
    gsap.from(split.lines, {
      yPercent: 105,
      duration: 1.1,
      ease: 'expo.out',
      stagger: 0.08,
      scrollTrigger: { trigger: lead, start: 'top 85%', once: true },
    });
  }

  gsap.from(text.querySelectorAll('.about__body, .about__facts > div'), {
    opacity: 0,
    y: 24,
    duration: 0.9,
    stagger: 0.08,
    ease: 'power3.out',
    scrollTrigger: { trigger: text, start: 'top 70%', once: true },
  });
}

/** Shot 07 — Pull out: the title shrinks back into frame as the frame opens to the edges. */
export function initContact() {
  const stage = $('[data-pull]');
  const title = $('[data-pull-title]');
  const frame = $('[data-pull-frame]');
  if (!stage || !title || !frame || env.reduced) return;

  gsap
    .timeline({
      scrollTrigger: { trigger: stage, start: 'top bottom', end: 'top top', scrub: 0.6 },
      defaults: { ease: 'none' },
    })
    .fromTo(title, { scale: 1.7, yPercent: 20 }, { scale: 1, yPercent: 0 }, 0)
    .fromTo(frame, { scale: 0.55, opacity: 0 }, { scale: 1, opacity: 1 }, 0);
}
