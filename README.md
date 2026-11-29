# Baraa Sharkatly — Portfolio

Portfolio of **Baraa Sharkatly** (براء شرقطلي), motion designer & AI video creator.
Live: https://mahmoudalbndkji.github.io/baraa-sharkatly/ · Arabic: `/ar/`

## Concept — "Vertical Cinema"

All of the work is 9:16, so the vertical frame is the site's main element. The page reads
like a shot list, and every section is a camera move:

| Shot | Section | Camera move |
|---|---|---|
| 01 | Showreel hero | Dolly in: the camera pushes into the reel, the name flies past the lens |
| 02 | Statement | Rack focus: words pull from soft to sharp |
| 03 | Selected films | Tracking shot: frames hang along a Z axis, scrolling moves the camera through them |
| 04 | Edit suite | Locked off: program monitor + multi-track timeline of every film |
| 05 | Craft | Pan: disciplines slide past horizontally |
| 06 | About | Crane |
| 07 | Contact | Pull out |

## Stack

- [Astro](https://astro.build): static output, components, zero JS by default
- [GSAP](https://gsap.com) (ScrollTrigger, SplitText) for scroll-driven motion
- [Lenis](https://lenis.darkroom.engineering) smooth scroll (desktop only; off for touch and reduced motion)
- Self-hosted variable fonts: Archivo (width axis), Alexandria (Arabic), JetBrains Mono

## Content

- `src/data/works.json`: campaigns, films, titles (EN/AR), featured order
- `src/i18n/ui.ts`: all interface copy in English and Arabic
- `src/data/media.json`: generated (durations, dominant colours, sizes)

## Media pipeline

Raw 1080×1920 masters go in `_source/` (git-ignored). Then run:

```bash
npm run media   # full.mp4 (720p H.264), preview.mp4 (6s muted), AVIF/WebP posters, showreel, og.jpg
```

## Develop

```bash
npm install
npm run dev
npm run check && npm run build
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
