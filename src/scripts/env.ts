type NetInfo = { saveData?: boolean; effectiveType?: string };

const mq = (q: string) => window.matchMedia(q).matches;
const conn = (navigator as Navigator & { connection?: NetInfo }).connection;

export const env = {
  reduced: mq('(prefers-reduced-motion: reduce)'),
  finePointer: mq('(hover: hover) and (pointer: fine)'),
  saveData: Boolean(conn?.saveData) || /(^|-)2g$/.test(conn?.effectiveType ?? ''),
  rtl: document.documentElement.dir === 'rtl',
};

/** Muted motion previews only play when the visitor hasn't asked for less motion or less data. */
export const autoplayAllowed = !env.reduced && !env.saveData;

/** +1 in LTR, -1 in RTL: multiply horizontal travel by this. */
export const dir = env.rtl ? -1 : 1;

export const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  root.querySelector<T>(sel);
export const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<T>(sel));

export function timecode(seconds: number, fps = 24): string {
  const s = Math.max(0, seconds || 0);
  const f = Math.floor((s % 1) * fps);
  const t = Math.floor(s);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}:${p(f)}`;
}

export function clock(seconds: number): string {
  const t = Math.max(0, Math.floor(seconds || 0));
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}
