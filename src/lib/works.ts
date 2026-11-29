import data from '../data/works.json';
import media from '../data/media.json';
import reel from '../data/showreel.json';
import { ui } from '../i18n/ui';

export type Lang = 'en' | 'ar';
export type Localized = Record<Lang, string>;
export type Discipline = 'ai' | 'motion' | 'edit' | 'presenter';

export interface Video {
  id: string;
  title: Localized;
  campaignId: string;
  client: Localized;
  accent: string;
  disciplines: Discipline[];
  duration: number;
  color: string;
}

export interface Campaign {
  id: string;
  client: Localized;
  sector: Localized;
  summary: Localized;
  disciplines: Discipline[];
  accent: string;
  videos: Video[];
  duration: number;
}

type MediaEntry = { duration: number; color: string };
const mediaMap = media as Record<string, MediaEntry>;

export const campaigns: Campaign[] = data.campaigns.map((c) => {
  const videos: Video[] = c.videos.map((v) => {
    const m = mediaMap[v.id];
    if (!m) throw new Error(`media.json has no entry for "${v.id}". Run \`npm run media\`.`);
    return {
      id: v.id,
      title: v.title,
      campaignId: c.id,
      client: c.client,
      accent: c.accent,
      disciplines: c.disciplines as Discipline[],
      duration: m.duration,
      color: m.color,
    };
  });
  return {
    id: c.id,
    client: c.client,
    sector: c.sector,
    summary: c.summary,
    disciplines: c.disciplines as Discipline[],
    accent: c.accent,
    videos,
    duration: videos.reduce((s, v) => s + v.duration, 0),
  };
});

export const allVideos: Video[] = campaigns.flatMap((c) => c.videos);

export const featured: Video[] = data.featured.map((id) => {
  const v = allVideos.find((x) => x.id === id);
  if (!v) throw new Error(`Featured id "${id}" not found in works.json`);
  return v;
});

export const totalRuntime = allVideos.reduce((s, v) => s + v.duration, 0);

const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
export const url = (path: string) => `${base}${path.replace(/^\//, '')}`;
export const mediaUrl = (id: string, file: string) => url(`media/${id}/${file}`);

/** HH:MM:SS:FF at 24 fps — the site's shared timecode language. */
export function timecode(seconds: number, fps = 24): string {
  const s = Math.max(0, seconds);
  const f = Math.floor((s % 1) * fps);
  const t = Math.floor(s);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}:${p(f)}`;
}

export function clock(seconds: number): string {
  const t = Math.round(seconds);
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** The showreel director's cut rides in the viewer as its own one-film campaign. */
export const SHOWREEL_ID = 'showreel';

/** Client-side payload for the viewer: everything it needs, nothing it doesn't. */
export function viewerPayload(lang: Lang) {
  const t = ui[lang].hero;
  const showreel = {
    id: SHOWREEL_ID,
    client: ui[lang].name,
    sector: t.reelSector,
    summary: t.reelSummary,
    accent: '#ff3d2e',
    disciplines: ['ai', 'motion', 'edit', 'presenter'] as Discipline[],
    videos: [{ id: SHOWREEL_ID, title: t.reelTitle, duration: reel.duration, color: reel.color }],
  };
  return [showreel, ...campaigns.map((c) => ({
    id: c.id,
    client: c.client[lang],
    sector: c.sector[lang],
    summary: c.summary[lang],
    accent: c.accent,
    disciplines: c.disciplines,
    videos: c.videos.map((v) => ({
      id: v.id,
      title: v.title[lang],
      duration: v.duration,
      color: v.color,
    })),
  }))];
}
