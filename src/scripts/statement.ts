import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { env, $, $$ } from './env';

/** Shot 02 — Rack focus: words pull from soft to sharp as the statement enters the focal plane. */
export function initStatement() {
  const text = $('[data-rack]');
  const slates = $$('[data-slate]');
  if (!text) return;

  if (!env.reduced) {
    const split = SplitText.create(text.querySelectorAll('.statement__line'), { type: 'words', aria: 'none' });
    const blur = env.finePointer && window.innerWidth > 900;
    // autoAlpha, not opacity: words that haven't reached the focal plane are visibility:hidden,
    // so they sit at a true zero (and out of contrast audits) instead of a faint in-between.
    gsap.set(split.words, { autoAlpha: 0 });
    gsap.fromTo(
      split.words,
      { autoAlpha: 0, filter: blur ? 'blur(10px)' : 'none', yPercent: 12 },
      {
        immediateRender: true,
        autoAlpha: 1,
        filter: 'blur(0px)',
        yPercent: 0,
        ease: 'none',
        stagger: 0.08,
        scrollTrigger: { trigger: text, start: 'top 82%', end: 'bottom 52%', scrub: 0.8 },
        onComplete: () => gsap.set(split.words, { clearProps: 'filter' }),
      },
    );
  }

  // Slate digits: each reel rolls from 0 to its figure, clapper-style, once on enter.
  // Reduced motion keeps the CSS resting state, which already shows the final number.
  if (env.reduced) return;
  slates.forEach((el) => {
    const reels = $$('.odo__reel', el);
    if (!reels.length) return;
    gsap.fromTo(
      reels,
      // y: 0 on both ends — GSAP reads the CSS resting transform back as pixels, and that
      // offset must not be added on top of yPercent.
      { yPercent: 0, y: 0 },
      {
        y: 0,
        yPercent: (_i: number, reel: HTMLElement) => Number(reel.dataset.digit || 0) * -10,
        duration: 0.6,
        ease: 'expo.out',
        stagger: 0.06,
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      },
    );
  });
}
