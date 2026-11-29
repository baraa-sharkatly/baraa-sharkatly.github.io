import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { env, $, $$ } from './env';

/** Shot 02 — Rack focus: words pull from soft to sharp as the statement enters the focal plane. */
export function initStatement() {
  const text = $('[data-rack]');
  const counts = $$('[data-count]');
  if (!text) return;

  if (!env.reduced) {
    const split = SplitText.create(text.querySelectorAll('.statement__line'), { type: 'words', aria: 'none' });
    const blur = env.finePointer && window.innerWidth > 900;
    gsap.fromTo(
      split.words,
      { opacity: 0, filter: blur ? 'blur(10px)' : 'none', yPercent: 12 },
      {
        opacity: 1,
        filter: 'blur(0px)',
        yPercent: 0,
        ease: 'none',
        stagger: 0.08,
        scrollTrigger: { trigger: text, start: 'top 82%', end: 'bottom 52%', scrub: 0.8 },
        onComplete: () => gsap.set(split.words, { clearProps: 'filter' }),
      },
    );
  }

  counts.forEach((el) => {
    const target = Number(el.dataset.count || 0);
    if (env.reduced) return;
    const state = { v: 0 };
    el.textContent = '0';
    gsap.to(state, {
      v: target,
      duration: 1.6,
      ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      onUpdate: () => {
        el.textContent = String(Math.round(state.v));
      },
    });
  });
}
