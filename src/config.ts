import 'dotenv/config';

const rawSiteUrl = (process.env.APP_URL || process.env.SITE_URL || 'https://tstream.watch').trim().replace(/\/+$/, '');
let validatedSiteUrl = 'https://tstream.watch';
try {
  const parsed = new URL(rawSiteUrl);
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    validatedSiteUrl = rawSiteUrl;
  }
} catch {
  validatedSiteUrl = 'https://tstream.watch';
}

export const SITE_URL = validatedSiteUrl;
export const SITE_NAME = (process.env.SITE_NAME || 'TStream WATCH').trim() || 'TStream WATCH';
export const TMDB_API_KEY = (process.env.TMDB_API_KEY || '').trim();
export const PORT = Number(process.env.PORT) || 3000;
