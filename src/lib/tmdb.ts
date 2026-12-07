import { SITE_URL, TMDB_API_KEY } from '../config.js';

export interface TmdbMovieItem {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  title?: string;
  original_title?: string;
  name?: string;
  tagline?: string;
  status?: string;
  budget?: number;
  revenue?: number;
  original_language?: string;
  spoken_languages?: Array<{ english_name?: string; name?: string }>;
  production_countries?: Array<{ name?: string; iso_3166_1?: string }>;
  production_companies?: Array<{ name?: string; logo_path?: string | null }>;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  overview?: string;
  runtime?: number;
  imdb_id?: string | null;
  external_ids?: { imdb_id?: string | null };
  genres?: Array<{ id?: number; name?: string }>;
  keywords?: {
    keywords?: Array<{ id?: number; name?: string }>;
    results?: Array<{ id?: number; name?: string }>;
  };
  credits?: {
    cast?: Array<{ id?: number; name?: string; character?: string; profile_path?: string | null }>;
    crew?: Array<{ id?: number; name?: string; job?: string; department?: string }>;
  };
  videos?: {
    results?: Array<{ site?: string; type?: string; key?: string; name?: string }>;
  };
  recommendations?: {
    results?: Array<TmdbMovieItem & TmdbTvItem>;
  };
  reviews?: {
    results?: Array<{
      id?: string;
      author?: string;
      content?: string;
      author_details?: { rating?: number | null };
    }>;
  };
}

export interface TmdbTvItem {
  id: number;
  media_type?: 'movie' | 'tv' | 'person';
  name?: string;
  title?: string;
  tagline?: string;
  status?: string;
  original_language?: string;
  spoken_languages?: Array<{ english_name?: string; name?: string }>;
  origin_country?: string[];
  production_countries?: Array<{ name?: string }>;
  networks?: Array<{ name?: string; logo_path?: string | null }>;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  vote_average?: number;
  vote_count?: number;
  overview?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  episode_run_time?: number[];
  external_ids?: { imdb_id?: string | null };
  genres?: Array<{ id?: number; name?: string }>;
  keywords?: {
    results?: Array<{ id?: number; name?: string }>;
    keywords?: Array<{ id?: number; name?: string }>;
  };
  credits?: {
    cast?: Array<{ id?: number; name?: string; character?: string; profile_path?: string | null }>;
    crew?: Array<{ id?: number; name?: string; job?: string; department?: string }>;
  };
  videos?: {
    results?: Array<{ site?: string; type?: string; key?: string; name?: string }>;
  };
  recommendations?: {
    results?: Array<TmdbMovieItem & TmdbTvItem>;
  };
  reviews?: {
    results?: Array<{
      id?: string;
      author?: string;
      content?: string;
      author_details?: { rating?: number | null };
    }>;
  };
  seasons?: Array<{
    season_number?: number;
    name?: string;
    episode_count?: number;
    poster_path?: string | null;
    air_date?: string | null;
  }>;
}

export interface TmdbEpisode {
  episode_number?: number;
  name?: string;
  overview?: string;
  air_date?: string;
  still_path?: string | null;
  vote_average?: number;
  runtime?: number;
}

export interface TmdbSeasonResponse {
  season_number?: number;
  name?: string;
  episodes?: TmdbEpisode[];
}

export interface TmdbListResponse<T> {
  page?: number;
  total_pages?: number;
  results?: T[];
}

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const tmdbCache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 600;

export function slugify(text: unknown): string {
  const trimmed = String(text ?? '').trim();
  const ascii = trimmed.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const slug = ascii
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug !== '' ? slug : 'title';
}

export function slugged(value: unknown): string {
  const id = String(value ?? '').replace(/[^0-9]/g, '');
  return id !== '' ? id : '0';
}

export function ratingTwo(value: unknown): string {
  const num = Number(value ?? 0);
  return Number.isFinite(num) && num > 0 ? num.toFixed(1) : 'N/A';
}

export function formatRuntime(minutes: unknown): string {
  const num = Math.trunc(Number(minutes ?? 0));
  if (!Number.isFinite(num) || num <= 0) return '';
  const h = Math.floor(num / 60);
  const m = num % 60;
  return h > 0 ? `${h}h${m > 0 ? ` ${m}m` : ''}` : `${m}m`;
}

export function formatMoney(amount: unknown): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num) || num <= 0) return 'N/A';
  if (num >= 1_000_000_000) return `$${(num / 1_000_000_000).toFixed(2)}B`;
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  return `$${num.toLocaleString('en-US')}`;
}

export function tmdbImage(path: unknown, size = 'w500'): string {
  if (!path) return '/img/noposter.png';
  const cleanPath = String(path).replace(/^\/+/, '');
  if (!cleanPath) return '/img/noposter.png';
  return `https://image.tmdb.org/t/p/${encodeURIComponent(size)}/${cleanPath}`;
}

export function siteUrl(path = ''): string {
  const base = SITE_URL.replace(/\/+$/, '');
  return path === '' ? `${base}/` : `${base}/${path.replace(/^\/+/, '')}`;
}

export function jsonLd(data: unknown): string {
  const serialized = JSON.stringify(data)
    .replace(/</g, '\\u003C')
    .replace(/>/g, '\\u003E')
    .replace(/&/g, '\\u0026')
    .replace(/'/g, '\\u0027');
  return `<script type="application/ld+json">${serialized}</script>`;
}

export function xmlEscape(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildMovieKeywords(
  title: string,
  year = '',
  genres: Array<{ name?: string }> = []
): string[] {
  const cleanTitle = String(title || 'Movie').trim();
  const cleanYear = String(year || '').trim();
  const list = [
    `watch ${cleanTitle} movie online free`,
    `watch ${cleanTitle} free`,
    cleanYear ? `watch ${cleanTitle} ${cleanYear} online free` : `${cleanTitle} full movie online`,
    `${cleanTitle} full movie free`,
    `stream ${cleanTitle} online hd`,
    `${cleanTitle} movie free streaming`,
    `watch ${cleanTitle} online no sign up`,
    `${cleanTitle} trailer and cast`,
  ];
  for (const g of genres.slice(0, 3)) {
    if (g?.name) {
      list.push(`watch ${g.name.toLowerCase()} movies online free`);
    }
  }
  return Array.from(new Set(list));
}

export function buildTvKeywords(
  showName: string,
  year = '',
  seasonNumber?: number,
  episodeNumber?: number,
  genres: Array<{ name?: string }> = []
): string[] {
  const cleanName = String(showName || 'TV Series').trim();
  const cleanYear = String(year || '').trim();
  const list: string[] = [];
  if (typeof seasonNumber === 'number' && typeof episodeNumber === 'number') {
    const sPad = String(seasonNumber).padStart(2, '0');
    const ePad = String(episodeNumber).padStart(2, '0');
    list.push(
      `watch ${cleanName} season ${seasonNumber} episode ${episodeNumber} online free`,
      `watch ${cleanName} s${sPad}e${ePad} free`,
      `stream ${cleanName} season ${seasonNumber} episode ${episodeNumber} hd`
    );
  }
  list.push(
    `watch ${cleanName} online free`,
    `watch ${cleanName} free`,
    cleanYear ? `watch ${cleanName} ${cleanYear} series free` : `${cleanName} full episodes online`,
    `stream ${cleanName} all seasons free`,
    `${cleanName} tv series hd streaming`
  );
  for (const g of genres.slice(0, 3)) {
    if (g?.name) {
      list.push(`watch ${g.name.toLowerCase()} series online free`);
    }
  }
  return Array.from(new Set(list));
}

export async function tmdbRequest<T = Record<string, unknown>>(
  endpoint: string,
  params: Record<string, string | number> = {},
  ttlSeconds = 3600
): Promise<T | null> {
  if (!TMDB_API_KEY) return null;

  const cleanEndpoint = '/' + endpoint.replace(/^\/+/, '');
  if (cleanEndpoint.includes('..')) return null;

  const queryParams = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (key === 'api_key') continue;
    queryParams.set(key, String(val));
  }
  if (!queryParams.has('language')) {
    queryParams.set('language', 'en-US');
  }

  const cacheKey = `${cleanEndpoint}?${queryParams.toString()}`;
  const now = Date.now();
  const cached = tmdbCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.data as T;
  }
  if (cached) {
    tmdbCache.delete(cacheKey);
  }

  queryParams.set('api_key', TMDB_API_KEY);
  const url = `https://api.themoviedb.org/3${cleanEndpoint}?${queryParams.toString()}`;

  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'TStreamWATCH/1.0 (+https://tstream.watch)',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;

    const data = (await response.json()) as unknown;
    if (!data || typeof data !== 'object') return null;

    if (tmdbCache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = tmdbCache.keys().next().value;
      if (oldestKey !== undefined) tmdbCache.delete(oldestKey);
    }
    tmdbCache.set(cacheKey, {
      expiresAt: now + ttlSeconds * 1000,
      data,
    });
    return data as T;
  } catch {
    return null;
  }
}
