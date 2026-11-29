import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { autoplayAllowed, dir, env, $, $$ } from './env';
import { pausePreview, playPreview } from './videos';

/**
 * Shot 05 — Pan. On desktop the disciplines slide past like a camera panning across a set;
 * each panel's sample plays while it sits in the centre of frame.
 */
export function initCraft() {
  const section = $('#craft');
  const viewport = $('[data-pan]');
  const track = $('[data-pan-track]');
  const panels = $$('[data-pan-panel]');
  if (!section || !viewport || !track || !panels.length) return;

  const videoOf = (p: HTMLElement) => p.querySelector<HTMLVideoElement>('video[data-preview]');
  const mm = gsap.matchMedia();

  mm.add('(min-width: 1024px) and (hover: hover) and (prefers-reduced-motion: no-preference)', () => {
    section.classList.add('is-pan');
    const distance = () => Math.max(0, track.scrollWidth - window.innerWidth);

    const pan = gsap.to(track, {
      x: () => -distance() * dir,
      ease: 'none',
      scrollTrigger: {
        trigger: viewport,
        start: 'top top',
        end: () => `+=${distance()}`,
        pin: true,
        scrub: 0.7,
        invalidateOnRefresh: true,
      },
    });

    panels.forEach((panel) => {
      const name = panel.querySelector('[data-pan-name]');
      const frame = panel.querySelector('[data-pan-frame]');
      // Parallax inside the pan: type drifts slower than the set, the frame faster.
      gsap.fromTo(name, { xPercent: 14 * dir }, {
        xPercent: -14 * dir,
        ease: 'none',
        scrollTrigger: { trigger: panel, containerAnimation: pan, start: 'left right', end: 'right left', scrub: true },
      });
      gsap.fromTo(frame, { x: 90 * dir, rotation: 4 * dir }, {
        x: -90 * dir,
        rotation: -4 * dir,
        ease: 'none',
        scrollTrigger: { trigger: panel, containerAnimation: pan, start: 'left right', end: 'right left', scrub: true },
      });
      ScrollTrigger.create({
        trigger: panel,
        containerAnimation: pan,
        start: 'left 70%',
        end: 'right 30%',
        onToggle: (self) => (self.isActive ? playPreview(videoOf(panel)) : pausePreview(videoOf(panel))),
      });
    });

    return () => {
      section.classList.remove('is-pan');
      panels.forEach((p) => pausePreview(videoOf(p)));
    };
  });

  mm.add('(max-width: 1023px), (hover: none), (prefers-reduced-motion: reduce)', () => {
    const triggers = panels.map((panel) =>
      ScrollTrigger.create({
        trigger: panel,
        start: 'top 75%',
        end: 'bottom 25%',
        onToggle: (self) => (self.isActive && autoplayAllowed ? playPreview(videoOf(panel)) : pausePreview(videoOf(panel))),
      }),
    );
    if (!env.reduced) {
      panels.forEach((panel) => {
        gsap.from(panel.querySelector('[data-pan-name]'), {
          yPercent: 30,
          opacity: 0,
          duration: 1,
          ease: 'expo.out',
          scrollTrigger: { trigger: panel, start: 'top 85%', once: true },
        });
      });
    }
    return () => triggers.forEach((t) => t.kill());
  });
}
