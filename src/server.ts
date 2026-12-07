import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { Request, Response } from 'express';
import { PORT, SITE_NAME, SITE_URL } from './config.js';
import { tstreamEmbedUrl } from './lib/streamEmbed.js';
import {
  TmdbEpisode,
  TmdbListResponse,
  TmdbMovieItem,
  TmdbSeasonResponse,
  TmdbTvItem,
  buildMovieKeywords,
  buildTvKeywords,
  formatMoney,
  formatRuntime,
  jsonLd,
  ratingTwo,
  siteUrl,
  slugged,
  slugify,
  tmdbImage,
  tmdbRequest,
  xmlEscape,
} from './lib/tmdb.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

interface PublicFirebaseConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  measurementId?: string;
}

function loadFirebaseWebConfig(): PublicFirebaseConfig | null {
  try {
    const configPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<PublicFirebaseConfig>;
    if (!raw?.projectId || !raw?.apiKey || !raw?.appId || !raw?.firestoreDatabaseId) return null;
    return {
      projectId: String(raw.projectId),
      appId: String(raw.appId),
      apiKey: String(raw.apiKey),
      authDomain: String(raw.authDomain || `${raw.projectId}.firebaseapp.com`),
      firestoreDatabaseId: String(raw.firestoreDatabaseId),
      storageBucket: raw.storageBucket ? String(raw.storageBucket) : '',
      messagingSenderId: raw.messagingSenderId ? String(raw.messagingSenderId) : '',
      measurementId: raw.measurementId ? String(raw.measurementId) : '',
    };
  } catch {
    return null;
  }
}

const FIREBASE_WEB_CONFIG = loadFirebaseWebConfig();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.set('view engine', 'ejs');
app.set('views', path.join(ROOT_DIR, 'views'));

// Security headers matching .htaccess
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Static asset directories only (never expose source, templates, or config files)
app.use('/CSS', express.static(path.join(ROOT_DIR, 'CSS'), { index: false }));
app.use('/JS', express.static(path.join(ROOT_DIR, 'JS')));
app.use('/img', express.static(path.join(ROOT_DIR, 'img')));
app.use('/favicon', express.static(path.join(ROOT_DIR, 'favicon')));
app.get('/favicon.ico', (_req, res) => {
  res.sendFile(path.join(ROOT_DIR, 'favicon.ico'));
});
app.get('/robots.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /ajax-search.php',
      'Disallow: /ajax-search',
      'Disallow: /api/',
      `Sitemap: ${siteUrl('sitemap_index.xml')}`,
      `Sitemap: ${siteUrl('sitemap.xml')}`,
      '',
    ].join('\n')
  );
});

const MOVIE_GENRES = [
  { id: 28, name: 'Action', icon: 'flame' },
  { id: 878, name: 'Sci-Fi', icon: 'rocket' },
  { id: 53, name: 'Thriller', icon: 'zap' },
  { id: 18, name: 'Drama', icon: 'drama' },
  { id: 35, name: 'Comedy', icon: 'laugh' },
  { id: 27, name: 'Horror', icon: 'skull' },
  { id: 16, name: 'Animation', icon: 'clapperboard' },
  { id: 99, name: 'Documentary', icon: 'film' },
];

const ALL_MOVIE_GENRES = [
  ...MOVIE_GENRES,
  { id: 12, name: 'Adventure', icon: 'globe' },
  { id: 80, name: 'Crime', icon: 'zap' },
  { id: 10751, name: 'Family', icon: 'home' },
  { id: 14, name: 'Fantasy', icon: 'star' },
  { id: 36, name: 'History', icon: 'clapperboard' },
  { id: 9648, name: 'Mystery', icon: 'search' },
  { id: 10749, name: 'Romance', icon: 'drama' },
  { id: 10752, name: 'War', icon: 'flame' },
];

const TV_GENRES = [
  { id: 10759, name: 'Action & Adventure', icon: 'flame' },
  { id: 10765, name: 'Sci-Fi & Fantasy', icon: 'rocket' },
  { id: 80, name: 'Crime', icon: 'zap' },
  { id: 18, name: 'Drama', icon: 'drama' },
  { id: 35, name: 'Comedy', icon: 'laugh' },
  { id: 9648, name: 'Mystery', icon: 'skull' },
  { id: 16, name: 'Animation', icon: 'clapperboard' },
  { id: 99, name: 'Documentary', icon: 'film' },
];

const ALL_TV_GENRES = [
  ...TV_GENRES,
  { id: 10751, name: 'Family', icon: 'home' },
  { id: 10762, name: 'Kids', icon: 'star' },
  { id: 10764, name: 'Reality', icon: 'tv' },
  { id: 10768, name: 'War & Politics', icon: 'globe' },
];

// Shared template locals
app.use((req, res, next) => {
  res.locals.SITE_NAME = SITE_NAME;
  res.locals.SITE_URL = SITE_URL;
  res.locals.yearNow = new Date().getFullYear();
  res.locals.domainName = req.hostname || new URL(SITE_URL).hostname;
  res.locals.currentPath = req.path;
  res.locals.slugify = slugify;
  res.locals.ratingTwo = ratingTwo;
  res.locals.formatRuntime = formatRuntime;
  res.locals.formatMoney = formatMoney;
  res.locals.tmdbImage = tmdbImage;
  res.locals.siteUrl = siteUrl;
  res.locals.isHomePage = false;
  res.locals.robots = 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1';
  res.locals.ogtype = 'website';
  res.locals.metaschema = '';
  res.locals.metakeywords = `watch movies online free, stream tv shows free, hd movies, tv series, ${SITE_NAME}`;
  res.locals.canonicalUrl = siteUrl(req.path.replace(/^\/+/, ''));
  res.locals.MOVIE_GENRES = MOVIE_GENRES;
  res.locals.TV_GENRES = TV_GENRES;
  res.locals.ALL_MOVIE_GENRES = ALL_MOVIE_GENRES;
  res.locals.ALL_TV_GENRES = ALL_TV_GENRES;
  res.locals.firebaseConfig = FIREBASE_WEB_CONFIG;
  next();
});

function parsePositivePage(raw: unknown): number {
  const num = Number.parseInt(String(raw ?? '1'), 10);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(500, num));
}

function renderNotFound(res: Response) {
  return res.status(404).render('404', {
    metatitle: `404 - Page not found | ${SITE_NAME}`,
    metadesc: `The page you requested could not be found on ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
    robots: 'noindex,follow',
  });
}

// Homepage (and /index.html alias)
app.get(['/', '/index.html'], async (_req: Request, res: Response) => {
  const [
    trendingAllRes,
    nowPlayingRes,
    popularMoviesRes,
    popularTvRes,
    airingTodayRes,
    topRatedMoviesRes,
    topRatedTvRes,
    upcomingRes,
  ] = await Promise.all([
    tmdbRequest<TmdbListResponse<TmdbMovieItem & TmdbTvItem>>('/trending/all/week', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/now_playing', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/popular', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/popular', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/airing_today', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/top_rated', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/top_rated', { language: 'en-US' }, 1800),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/upcoming', { language: 'en-US' }, 1800),
  ]);

  const trendingAll = (Array.isArray(trendingAllRes?.results) ? trendingAllRes.results : []).filter(
    (item) => item && item.id && (item.media_type === 'movie' || item.media_type === 'tv' || item.title || item.name)
  );
  const nowPlaying = Array.isArray(nowPlayingRes?.results) ? nowPlayingRes.results : [];
  const popularMovies = Array.isArray(popularMoviesRes?.results) ? popularMoviesRes.results : [];
  const popularTv = Array.isArray(popularTvRes?.results) ? popularTvRes.results : [];
  const airingToday = Array.isArray(airingTodayRes?.results) ? airingTodayRes.results : [];
  const topRatedMovies = Array.isArray(topRatedMoviesRes?.results) ? topRatedMoviesRes.results : [];
  const topRatedTv = Array.isArray(topRatedTvRes?.results) ? topRatedTvRes.results : [];
  const upcomingMovies = Array.isArray(upcomingRes?.results) ? upcomingRes.results : [];

  const spotlightCandidates = (trendingAll.length > 0 ? trendingAll : popularMovies)
    .filter((item) => Boolean(item?.backdrop_path || item?.poster_path))
    .slice(0, 5)
    .map((item) => {
      const isTv = item.media_type === 'tv' || (!item.title && Boolean(item.name));
      const title = String(item.title || item.name || 'Featured Title');
      const slug = slugify(title);
      const dateStr = String(item.release_date || item.first_air_date || '');
      const year = dateStr ? dateStr.slice(0, 4) : '';
      return {
        id: Number(item.id),
        mediaType: isTv ? 'tv' : 'movie',
        title,
        year,
        rating: ratingTwo(item.vote_average ?? 0),
        overview: String(item.overview || '').trim() || 'Discover trending cinema and television curated fresh every week.',
        backdrop: tmdbImage(item.backdrop_path || item.poster_path || '', 'w1280'),
        watchHref: isTv ? `/watch/tv/${Number(item.id)}/1/1.html` : `/watch/movie/${Number(item.id)}/${slug}.html`,
        infoHref: isTv ? `/tv/${Number(item.id)}/${slug}.html` : `/movies/${Number(item.id)}/${slug}.html`,
      };
    });

  const primarySpot = spotlightCandidates[0] ?? {
    id: 0,
    mediaType: 'movie',
    title: 'Cinema & Series, Reimagined',
    year: String(new Date().getFullYear()),
    rating: 'N/A',
    overview: 'Browse trending films, top-rated series, trailers, and instant streaming options powered by TMDB.',
    backdrop: '/img/home.jpg',
    watchHref: '/movies.html',
    infoHref: '/trending-movies.html',
  };

  const trendingBento = trendingAll.slice(0, 7).map((item, idx) => {
    const isTv = item.media_type === 'tv' || (!item.title && Boolean(item.name));
    const title = String(item.title || item.name || 'Title');
    const slug = slugify(title);
    const dateStr = String(item.release_date || item.first_air_date || '');
    return {
      rank: idx + 1,
      id: Number(item.id),
      mediaType: isTv ? 'tv' : 'movie',
      label: isTv ? 'Series' : 'Movie',
      title,
      year: dateStr ? dateStr.slice(0, 4) : '',
      rating: ratingTwo(item.vote_average ?? 0),
      overview: String(item.overview || '').trim(),
      backdrop: tmdbImage(item.backdrop_path || item.poster_path || '', idx === 0 ? 'w1280' : 'w780'),
      watchHref: isTv ? `/watch/tv/${Number(item.id)}/1/1.html` : `/watch/movie/${Number(item.id)}/${slug}.html`,
      infoHref: isTv ? `/tv/${Number(item.id)}/${slug}.html` : `/movies/${Number(item.id)}/${slug}.html`,
    };
  });

  const homeSchema =
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      '@id': `${siteUrl()}#website`,
      url: siteUrl(),
      name: SITE_NAME,
      description: `Watch movies and TV shows online free in HD on ${SITE_NAME}. Browse trending films, top-rated series, trailers, and episode guides.`,
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${siteUrl('search.html')}?keyword={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    }) +
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      '@id': `${siteUrl()}#organization`,
      name: SITE_NAME,
      url: siteUrl(),
      logo: siteUrl('img/icon.svg'),
    });

  res.render('index', {
    isHomePage: true,
    canonicalUrl: siteUrl(''),
    metatitle:
      primarySpot.id > 0
        ? `${SITE_NAME} — Watch ${primarySpot.title} & Free Movies Online`
        : `${SITE_NAME} — Watch Movies & TV Shows Online Free`,
    metadesc:
      primarySpot.id > 0
        ? `Watch ${primarySpot.title} and stream trending movies and TV shows online free in HD on ${SITE_NAME}.`
        : `Stream trending movies, top-rated films and TV series online free in HD on ${SITE_NAME}.`,
    metakeywords: [
      `watch movies online free`,
      `watch tv series online free`,
      primarySpot.id > 0 ? `watch ${primarySpot.title} online free` : '',
      `stream hd movies free`,
      `free movie streaming`,
      SITE_NAME,
    ]
      .filter(Boolean)
      .join(', '),
    metaimg: primarySpot.backdrop,
    metaschema: homeSchema,
    spotlightCandidates,
    primarySpot,
    trendingBento,
    rails: [
      { id: 'now-playing', title: 'Now Playing in Theaters', type: 'movie', viewAll: '/movies.html', items: nowPlaying.slice(0, 16) },
      { id: 'popular-movies', title: 'Popular Movies', type: 'movie', viewAll: '/movies.html', items: popularMovies.slice(0, 16) },
      { id: 'popular-tv', title: 'Popular TV Series', type: 'tv', viewAll: '/tv.html', items: popularTv.slice(0, 16) },
      { id: 'airing-today', title: 'Airing Today on TV', type: 'tv', viewAll: '/trending-tv.html', items: airingToday.slice(0, 16) },
      { id: 'top-movies', title: 'Top Rated Movies', type: 'movie', viewAll: '/top-rated-movies.html', items: topRatedMovies.slice(0, 16) },
      { id: 'top-tv', title: 'Top Rated TV Series', type: 'tv', viewAll: '/top-rated-tv.html', items: topRatedTv.slice(0, 16) },
      { id: 'upcoming', title: 'Upcoming Releases', type: 'movie', viewAll: '/movies.html', items: upcomingMovies.slice(0, 16) },
    ],
  });
});

// Catalogue routes
interface CatalogConfig {
  endpoint: string;
  discoverEndpoint?: string;
  type: 'movie' | 'tv';
  heading: string;
  eyebrow: string;
  breadcrumbLabel: string;
  canonicalPath: string;
  metatitle: string;
  metadesc: string;
}

const CATALOG_ROUTES: Record<string, CatalogConfig> = {
  '/movies.html': {
    endpoint: '/movie/popular',
    discoverEndpoint: '/discover/movie',
    type: 'movie',
    eyebrow: 'Movie Catalogue',
    heading: 'Popular Movies',
    breadcrumbLabel: 'Movies',
    canonicalPath: 'movies.html',
    metatitle: `Popular Movies to Watch Online | ${SITE_NAME}`,
    metadesc: `Browse popular movies by genre, release date and audience rating on ${SITE_NAME}.`,
  },
  '/tv.html': {
    endpoint: '/tv/popular',
    discoverEndpoint: '/discover/tv',
    type: 'tv',
    eyebrow: 'Series Catalogue',
    heading: 'Popular TV Shows',
    breadcrumbLabel: 'TV Shows',
    canonicalPath: 'tv.html',
    metatitle: `Popular TV Shows and Series | ${SITE_NAME}`,
    metadesc: `Explore popular TV shows and series, seasons and episode guides on ${SITE_NAME}.`,
  },
  '/trending-movies.html': {
    endpoint: '/trending/movie/week',
    type: 'movie',
    eyebrow: 'Weekly Charts',
    heading: 'Trending Movies',
    breadcrumbLabel: 'Trending Movies',
    canonicalPath: 'trending-movies.html',
    metatitle: `Trending Movies This Week | ${SITE_NAME}`,
    metadesc: `Explore movies trending this week and browse film details on ${SITE_NAME}.`,
  },
  '/trending-tv.html': {
    endpoint: '/trending/tv/week',
    type: 'tv',
    eyebrow: 'Weekly Charts',
    heading: 'Trending TV Shows',
    breadcrumbLabel: 'Trending TV Shows',
    canonicalPath: 'trending-tv.html',
    metatitle: `Trending TV Shows This Week | ${SITE_NAME}`,
    metadesc: `Discover TV series trending this week and explore episode guides on ${SITE_NAME}.`,
  },
  '/top-rated-movies.html': {
    endpoint: '/movie/top_rated',
    type: 'movie',
    eyebrow: 'Critically Acclaimed',
    heading: 'Top Rated Movies',
    breadcrumbLabel: 'Top Rated Movies',
    canonicalPath: 'top-rated-movies.html',
    metatitle: `Top Rated Movies | ${SITE_NAME}`,
    metadesc: `Browse highest rated movies of all time on ${SITE_NAME}.`,
  },
  '/top-rated-tv.html': {
    endpoint: '/tv/top_rated',
    type: 'tv',
    eyebrow: 'Critically Acclaimed',
    heading: 'Top Rated TV Shows',
    breadcrumbLabel: 'Top Rated TV Shows',
    canonicalPath: 'top-rated-tv.html',
    metatitle: `Top Rated TV Shows | ${SITE_NAME}`,
    metadesc: `Browse highest rated TV series, seasons and episodes on ${SITE_NAME}.`,
  },
};

for (const [routePath, config] of Object.entries(CATALOG_ROUTES)) {
  const legacyPath = routePath.replace(/\.html$/, '');
  app.get(legacyPath, (req: Request, res: Response) => {
    const queryIdx = req.originalUrl.indexOf('?');
    const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    return res.redirect(301, `${routePath}${query}`);
  });

  app.get(routePath, async (req: Request, res: Response) => {
    const currentPage = parsePositivePage(req.query.page);
    const genreParam = Number.parseInt(String(req.query.genre ?? ''), 10);
    const hasGenre = Number.isInteger(genreParam) && genreParam > 0;
    const activeGenres = config.type === 'movie' ? ALL_MOVIE_GENRES : ALL_TV_GENRES;
    const selectedGenre = hasGenre ? activeGenres.find((g) => g.id === genreParam) : undefined;

    const endpoint = hasGenre && config.discoverEndpoint ? config.discoverEndpoint : config.endpoint;
    const params: Record<string, string | number> = { language: 'en-US', page: currentPage };
    if (hasGenre && config.discoverEndpoint) {
      params.with_genres = genreParam;
      params.sort_by = 'popularity.desc';
    }

    const data = await tmdbRequest<TmdbListResponse<TmdbMovieItem & TmdbTvItem>>(endpoint, params, 1800);
    const results = Array.isArray(data?.results) ? data.results : [];
    const queryParts: string[] = [];
    if (selectedGenre) queryParts.push(`genre=${selectedGenre.id}`);
    if (currentPage > 1) queryParts.push(`page=${currentPage}`);
    const canonicalPath = queryParts.length > 0 ? `${config.canonicalPath}?${queryParts.join('&')}` : config.canonicalPath;
    const fullUrl = siteUrl(canonicalPath);
    const pageHeading = selectedGenre
      ? `${selectedGenre.name} ${config.type === 'movie' ? 'Movies' : 'TV Shows'}`
      : config.heading;

    const catalogSchema =
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: pageHeading,
        url: fullUrl,
        description: selectedGenre
          ? `Watch ${selectedGenre.name.toLowerCase()} ${config.type === 'movie' ? 'movies' : 'TV shows'} online free on ${SITE_NAME}.`
          : config.metadesc,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: results.slice(0, 12).map((item, idx) => {
            const itemTitle = config.type === 'movie' ? String(item.title || 'Movie') : String(item.name || 'TV Series');
            const itemPath = `${config.type === 'movie' ? 'movies' : 'tv'}/${Number(item.id)}/${slugify(itemTitle)}.html`;
            return {
              '@type': 'ListItem',
              position: idx + 1,
              name: itemTitle,
              url: siteUrl(itemPath),
            };
          }),
        },
      }) +
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl() },
          { '@type': 'ListItem', position: 2, name: pageHeading, item: fullUrl },
        ],
      });

    res.render('catalog', {
      ...config,
      heading: pageHeading,
      metatitle: selectedGenre
        ? `Watch ${selectedGenre.name} ${config.type === 'movie' ? 'Movies' : 'TV Shows'} Online Free | ${SITE_NAME}`
        : config.metatitle,
      metadesc: selectedGenre
        ? `Browse and watch top ${selectedGenre.name.toLowerCase()} ${config.type === 'movie' ? 'movies' : 'TV series'} online free in HD on ${SITE_NAME}.`
        : config.metadesc,
      metakeywords: selectedGenre
        ? `watch ${selectedGenre.name.toLowerCase()} ${config.type === 'movie' ? 'movies' : 'tv shows'} online free, ${selectedGenre.name.toLowerCase()} streaming, ${SITE_NAME}`
        : `${config.heading.toLowerCase()} online free, watch ${config.type === 'movie' ? 'movies' : 'tv shows'} free, ${SITE_NAME}`,
      metaschema: catalogSchema,
      results,
      currentPage,
      activeGenreId: hasGenre ? genreParam : 0,
      genres: config.discoverEndpoint ? activeGenres : [],
      baseRoute: routePath,
      canonicalUrl: fullUrl,
      metaimg: siteUrl('img/home.jpg'),
    });
  });
}

// Movie DETAILS page (.html canonical)
app.get(['/movies/:id/:slug', '/movies/:id', '/movie/:id'], async (req: Request, res: Response) => {
  const id = slugged(req.params.id);
  if (id === '0') return renderNotFound(res);

  const currentMovie = await tmdbRequest<TmdbMovieItem>(
    `/movie/${id}`,
    { append_to_response: 'videos,credits,recommendations,reviews,external_ids,keywords' },
    21600
  );

  if (!currentMovie || !currentMovie.id) return renderNotFound(res);

  const title = currentMovie.title || 'Movie';
  const year = currentMovie.release_date ? currentMovie.release_date.slice(0, 4) : '';
  const slug = slugify(title);
  const canonicalPath = `/movies/${id}/${slug}.html`;
  const requestedSlug = String(req.params.slug ?? '');

  if (requestedSlug !== `${slug}.html`) {
    return res.redirect(301, canonicalPath);
  }

  const overview = (currentMovie.overview || '').trim();
  let trailerKey = '';
  for (const video of currentMovie.videos?.results ?? []) {
    if (video?.site === 'YouTube' && (video?.type === 'Trailer' || video?.type === 'Teaser') && video?.key) {
      trailerKey = video.key;
      if (video.type === 'Trailer') break;
    }
  }

  const directors = (currentMovie.credits?.crew ?? [])
    .filter((c) => c.job === 'Director' && c.name)
    .map((c) => c.name as string)
    .slice(0, 2);
  const writers = (currentMovie.credits?.crew ?? [])
    .filter((c) => (c.job === 'Writer' || c.job === 'Screenplay') && c.name)
    .map((c) => c.name as string)
    .slice(0, 2);

  const fullUrl = siteUrl(canonicalPath);
  const autoKeywords = buildMovieKeywords(title, year, currentMovie.genres ?? []);
  const tmdbKeywords = (currentMovie.keywords?.keywords ?? []).slice(0, 8);
  const allMetaKeywords = Array.from(
    new Set([...autoKeywords, ...tmdbKeywords.map((k) => k?.name || '').filter(Boolean)])
  ).join(', ');
  const imdbId = currentMovie.external_ids?.imdb_id || currentMovie.imdb_id || '';
  const castList = (currentMovie.credits?.cast ?? []).slice(0, 16);

  const movieSchemaObj: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    '@id': `${fullUrl}#movie`,
    url: fullUrl,
    name: title,
    description: overview || `Watch ${title} online free on ${SITE_NAME}.`,
    image: tmdbImage(currentMovie.poster_path || '', 'w780'),
    datePublished: currentMovie.release_date ?? undefined,
    genre: (currentMovie.genres ?? []).map((g) => g?.name).filter(Boolean),
    duration: currentMovie.runtime ? `PT${Math.trunc(currentMovie.runtime)}M` : undefined,
    keywords: allMetaKeywords,
    inLanguage: 'en',
  };
  if (directors.length > 0) {
    movieSchemaObj.director = directors.map((name) => ({ '@type': 'Person', name }));
  }
  if (castList.length > 0) {
    movieSchemaObj.actor = castList.slice(0, 6).map((c) => ({ '@type': 'Person', name: c.name }));
  }
  if (Number(currentMovie.vote_average ?? 0) > 0 && Number(currentMovie.vote_count ?? 0) > 0) {
    movieSchemaObj.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(currentMovie.vote_average).toFixed(1),
      bestRating: '10',
      ratingCount: Number(currentMovie.vote_count),
    };
  }
  if (imdbId) {
    movieSchemaObj.sameAs = `https://www.imdb.com/title/${imdbId}`;
  }

  const metaschema =
    jsonLd(movieSchemaObj) +
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl() },
        { '@type': 'ListItem', position: 2, name: 'Movies', item: siteUrl('movies.html') },
        { '@type': 'ListItem', position: 3, name: title, item: fullUrl },
      ],
    });

  res.render('movie-details', {
    id,
    slug,
    title,
    year,
    overview,
    currentMovie,
    trailerKey,
    directors,
    writers,
    castList,
    recommendations: (currentMovie.recommendations?.results ?? []).slice(0, 14),
    reviews: (currentMovie.reviews?.results ?? []).slice(0, 3),
    keywords: tmdbKeywords,
    autoKeywords,
    imdbId,
    watchPath: `/watch/movie/${id}/${slug}.html`,
    canonicalUrl: fullUrl,
    ogtype: 'video.movie',
    metatitle: `Watch ${title}${year ? ` (${year})` : ''} Online Free | ${SITE_NAME}`,
    metadesc:
      overview !== ''
        ? `Watch ${title}${year ? ` (${year})` : ''} online free — ${overview}`
        : `Watch ${title} online free in HD. Explore cast, trailers and streaming options on ${SITE_NAME}.`,
    metakeywords: allMetaKeywords,
    metaimg: tmdbImage(currentMovie.backdrop_path || currentMovie.poster_path || '', 'w1280'),
    metaschema,
  });
});

// Movie WATCH page (.html canonical)
app.get(['/watch/movie/:id/:slug', '/watch/movie/:id'], async (req: Request, res: Response) => {
  const id = slugged(req.params.id);
  if (id === '0') return renderNotFound(res);

  const [currentMovie, latestMovies] = await Promise.all([
    tmdbRequest<TmdbMovieItem>(`/movie/${id}`, { append_to_response: 'recommendations,videos,keywords' }, 21600),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/trending/movie/day', {}, 1800),
  ]);

  if (!currentMovie || !currentMovie.id) return renderNotFound(res);

  const title = currentMovie.title || 'Movie';
  const year = currentMovie.release_date ? currentMovie.release_date.slice(0, 4) : '';
  const slug = slugify(title);
  const canonicalPath = `/watch/movie/${id}/${slug}.html`;
  const requestedSlug = String(req.params.slug ?? '');

  if (requestedSlug !== `${slug}.html`) {
    return res.redirect(301, canonicalPath);
  }

  const overview = (currentMovie.overview || '').trim();
  const primaryEmbed = tstreamEmbedUrl('movietv', 'movie', id);
  const alternateEmbed = tstreamEmbedUrl('fmov', 'movie', id);
  const fullUrl = siteUrl(canonicalPath);
  const detailsUrl = siteUrl(`movies/${id}/${slug}.html`);
  const autoKeywords = buildMovieKeywords(title, year, currentMovie.genres ?? []);
  const tmdbKwNames = (currentMovie.keywords?.keywords ?? []).slice(0, 6).map((k) => k?.name || '').filter(Boolean);
  const allMetaKeywords = Array.from(new Set([...autoKeywords, ...tmdbKwNames])).join(', ');
  const thumbImg = tmdbImage(currentMovie.backdrop_path || currentMovie.poster_path || '', 'w1280');

  const recs = (currentMovie.recommendations?.results ?? []).length > 0
    ? (currentMovie.recommendations?.results ?? []).slice(0, 12)
    : (latestMovies?.results ?? []).slice(0, 12);

  const watchSchema =
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'VideoObject',
      name: `Watch ${title}${year ? ` (${year})` : ''} Online Free`,
      description: overview || `Watch ${title} full movie online free in HD on ${SITE_NAME}.`,
      thumbnailUrl: thumbImg,
      uploadDate: currentMovie.release_date || `${new Date().getFullYear()}-01-01`,
      embedUrl: primaryEmbed,
      url: fullUrl,
      potentialAction: {
        '@type': 'WatchAction',
        target: fullUrl,
      },
    }) +
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl() },
        { '@type': 'ListItem', position: 2, name: 'Movies', item: siteUrl('movies.html') },
        { '@type': 'ListItem', position: 3, name: title, item: detailsUrl },
        { '@type': 'ListItem', position: 4, name: `Watch ${title}`, item: fullUrl },
      ],
    });

  res.render('watchmovie', {
    id,
    slug,
    title,
    year,
    overview,
    currentMovie,
    recommendations: recs,
    autoKeywords,
    primaryEmbed,
    alternateEmbed,
    detailsPath: `/movies/${id}/${slug}.html`,
    canonicalUrl: fullUrl,
    ogtype: 'video.movie',
    metatitle: `Watch ${title}${year ? ` (${year})` : ''} Movie Online Free | ${SITE_NAME}`,
    metadesc: `Watch ${title}${year ? ` (${year})` : ''} movie online free in HD on ${SITE_NAME}. ${overview}`,
    metakeywords: allMetaKeywords,
    metaimg: thumbImg,
    metaschema: watchSchema,
  });
});

// TV show DETAILS page (.html canonical)
app.get(['/tv/:id/:slug', '/tv/:id'], async (req: Request, res: Response) => {
  const id = slugged(req.params.id);
  if (id === '0') return renderNotFound(res);

  const show = await tmdbRequest<TmdbTvItem>(
    `/tv/${id}`,
    { append_to_response: 'videos,credits,recommendations,reviews,external_ids,keywords' },
    21600
  );
  if (!show || !show.id) return renderNotFound(res);

  const title = show.name || 'TV Series';
  const slug = slugify(title);
  const canonicalPath = `/tv/${id}/${slug}.html`;
  const requestedSlug = String(req.params.slug ?? '');

  if (requestedSlug !== `${slug}.html`) {
    const queryIdx = req.originalUrl.indexOf('?');
    const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
    return res.redirect(301, `${canonicalPath}${query}`);
  }

  const seasons = (show.seasons ?? []).filter((s) => Number(s.episode_count ?? 0) > 0);
  const requestedSeason = Number.parseInt(String(req.query.season ?? ''), 10);
  const defaultSeason =
    seasons.find((s) => Number(s.season_number ?? 0) >= 1)?.season_number ??
    seasons[0]?.season_number ??
    1;
  const activeSeason =
    Number.isInteger(requestedSeason) && seasons.some((s) => Number(s.season_number) === requestedSeason)
      ? requestedSeason
      : Number(defaultSeason);

  const seasonData = await tmdbRequest<TmdbSeasonResponse>(`/tv/${id}/season/${activeSeason}`, {}, 21600);
  const episodes = Array.isArray(seasonData?.episodes) ? seasonData.episodes : [];

  let trailerKey = '';
  for (const video of show.videos?.results ?? []) {
    if (video?.site === 'YouTube' && (video?.type === 'Trailer' || video?.type === 'Teaser') && video?.key) {
      trailerKey = video.key;
      if (video.type === 'Trailer') break;
    }
  }

  const creators = (show.credits?.crew ?? [])
    .filter((c) => (c.job === 'Creator' || c.job === 'Executive Producer') && c.name)
    .map((c) => c.name as string)
    .slice(0, 2);

  const overview = (show.overview || '').trim();
  const firstYear = show.first_air_date ? String(show.first_air_date).slice(0, 4) : '';
  const fullUrl = siteUrl(canonicalPath);
  const autoKeywords = buildTvKeywords(title, firstYear, undefined, undefined, show.genres ?? []);
  const tmdbKeywords = (show.keywords?.results ?? show.keywords?.keywords ?? []).slice(0, 8);
  const allMetaKeywords = Array.from(
    new Set([...autoKeywords, ...tmdbKeywords.map((k) => k?.name || '').filter(Boolean)])
  ).join(', ');
  const imdbId = show.external_ids?.imdb_id || '';
  const castList = (show.credits?.cast ?? []).slice(0, 16);

  const seriesSchemaObj: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    '@id': `${fullUrl}#series`,
    url: fullUrl,
    name: title,
    description: overview || `Watch ${title} online free on ${SITE_NAME}.`,
    image: tmdbImage(show.poster_path || '', 'w780'),
    datePublished: show.first_air_date ?? undefined,
    genre: (show.genres ?? []).map((g) => g?.name).filter(Boolean),
    keywords: allMetaKeywords,
    numberOfSeasons: seasons.length,
    numberOfEpisodes: show.number_of_episodes ?? undefined,
  };
  if (castList.length > 0) {
    seriesSchemaObj.actor = castList.slice(0, 6).map((c) => ({ '@type': 'Person', name: c.name }));
  }
  if (Number(show.vote_average ?? 0) > 0 && Number(show.vote_count ?? 0) > 0) {
    seriesSchemaObj.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(show.vote_average).toFixed(1),
      bestRating: '10',
      ratingCount: Number(show.vote_count),
    };
  }
  if (imdbId) {
    seriesSchemaObj.sameAs = `https://www.imdb.com/title/${imdbId}`;
  }

  const metaschema =
    jsonLd(seriesSchemaObj) +
    jsonLd({
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl() },
        { '@type': 'ListItem', position: 2, name: 'TV Shows', item: siteUrl('tv.html') },
        { '@type': 'ListItem', position: 3, name: title, item: fullUrl },
      ],
    });

  const firstEpNum = Number(episodes[0]?.episode_number ?? 1);

  res.render('seasons', {
    id,
    slug,
    title,
    overview,
    show,
    seasons,
    activeSeason,
    episodes,
    trailerKey,
    creators,
    castList,
    recommendations: (show.recommendations?.results ?? []).slice(0, 14),
    reviews: (show.reviews?.results ?? []).slice(0, 3),
    keywords: tmdbKeywords,
    autoKeywords,
    imdbId,
    firstWatchPath: `/episodes/${id}-${activeSeason}-${firstEpNum}/${slug}-season-${activeSeason}-episode-${firstEpNum}.html`,
    canonicalUrl: fullUrl,
    metatitle: `Watch ${title} Online Free — Seasons & Episodes | ${SITE_NAME}`,
    metadesc:
      overview !== ''
        ? `Watch ${title} online free. Browse all seasons and episodes. ${overview}`
        : `Watch ${title} online free and explore all seasons and episodes on ${SITE_NAME}.`,
    metakeywords: allMetaKeywords,
    metaimg: tmdbImage(show.backdrop_path || show.poster_path || '', 'w1280'),
    metaschema,
  });
});

// Client-side Season Episodes JSON API
app.get('/api/tv/:id/season/:season', async (req: Request, res: Response) => {
  const id = slugged(req.params.id);
  const season = Number.parseInt(String(req.params.season ?? ''), 10);
  if (id === '0' || !Number.isInteger(season) || season < 0 || season > 999) {
    return res.status(400).json({ episodes: [] });
  }
  const seasonData = await tmdbRequest<TmdbSeasonResponse>(`/tv/${id}/season/${season}`, {}, 21600);
  return res.json({ episodes: seasonData?.episodes ?? [] });
});

// TV episode WATCH page (.html canonical; supports both /episodes/...html and /watch/tv/...html)
app.get(
  [
    /^\/episodes\/([0-9]+)-([0-9]+)-([0-9]+)\/([^/]+)\/?$/,
    /^\/watch\/tv\/([0-9]+)\/([0-9]+)\/([0-9]+)(?:\.html)?\/?$/,
  ],
  async (req: Request, res: Response) => {
    const epMatch = req.path.match(/^\/episodes\/([0-9]+)-([0-9]+)-([0-9]+)\/([^/]+)\/?$/);
    const watchMatch = req.path.match(/^\/watch\/tv\/([0-9]+)\/([0-9]+)\/([0-9]+)(?:\.html)?\/?$/);
    const match = epMatch || watchMatch;

    const id = slugged(match?.[1] ?? '');
    const seasonNumber = Number.parseInt(match?.[2] ?? '', 10);
    const episodeNumber = Number.parseInt(match?.[3] ?? '', 10);
    const requestedSlug = epMatch ? decodeURIComponent(epMatch[4] ?? '') : '';

    if (
      id === '0' ||
      !Number.isInteger(seasonNumber) ||
      seasonNumber < 0 ||
      seasonNumber > 999 ||
      !Number.isInteger(episodeNumber) ||
      episodeNumber < 1 ||
      episodeNumber > 9999
    ) {
      return renderNotFound(res);
    }

    if (watchMatch && !req.path.endsWith('.html')) {
      return res.redirect(301, `/watch/tv/${id}/${seasonNumber}/${episodeNumber}.html`);
    }

    const [currentTv, seasonData] = await Promise.all([
      tmdbRequest<TmdbTvItem>(`/tv/${id}`, { append_to_response: 'external_ids,credits,recommendations' }, 21600),
      tmdbRequest<TmdbSeasonResponse>(`/tv/${id}/season/${seasonNumber}`, {}, 21600),
    ]);

    if (!currentTv || !seasonData || !currentTv.id) return renderNotFound(res);

    const episodes = Array.isArray(seasonData.episodes) ? seasonData.episodes : [];
    const currentEpisode = episodes.find((ep) => Number(ep?.episode_number ?? 0) === episodeNumber);
    if (!currentEpisode) return renderNotFound(res);

    const showName = currentTv.name || 'TV Series';
    const episodeName = currentEpisode.name || `Episode ${episodeNumber}`;
    const slug = slugify(showName);
    const expectedEpisodeSlug = `${slug}-season-${seasonNumber}-episode-${episodeNumber}.html`;
    const canonicalPath = `/episodes/${id}-${seasonNumber}-${episodeNumber}/${expectedEpisodeSlug}`;

    if (epMatch && requestedSlug !== expectedEpisodeSlug) {
      return res.redirect(301, canonicalPath);
    }

    const overview = (currentEpisode.overview || currentTv.overview || '').trim();
    const primaryEmbed = tstreamEmbedUrl('movietv', 'tv', id, seasonNumber, episodeNumber, 'english');
    const alternateEmbed = tstreamEmbedUrl('fmov', 'tv', id, seasonNumber, episodeNumber);

    const currentIndex = episodes.findIndex((ep) => Number(ep?.episode_number ?? 0) === episodeNumber);
    const previousEpisode = currentIndex > 0 ? episodes[currentIndex - 1] : null;
    const nextEpisode = currentIndex >= 0 && currentIndex + 1 < episodes.length ? episodes[currentIndex + 1] : null;

    const episodeUrl = (ep: TmdbEpisode | null): string => {
      if (!ep) return '';
      const num = Number(ep.episode_number ?? 0);
      return `/episodes/${id}-${seasonNumber}-${num}/${slug}-season-${seasonNumber}-episode-${num}.html`;
    };

    const seasons = (currentTv.seasons ?? []).filter((s) => Number(s.episode_count ?? 0) > 0);
    const fullUrl = siteUrl(canonicalPath);
    const firstYear = currentTv.first_air_date ? String(currentTv.first_air_date).slice(0, 4) : '';
    const autoKeywords = buildTvKeywords(showName, firstYear, seasonNumber, episodeNumber, currentTv.genres ?? []);
    const epThumb = tmdbImage(currentEpisode.still_path || currentTv.backdrop_path || currentTv.poster_path || '', 'w1280');

    const metaschema =
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: `Watch ${showName} S${String(seasonNumber).padStart(2, '0')}E${String(episodeNumber).padStart(2, '0')} Online Free`,
        description: overview || `Watch ${showName} season ${seasonNumber} episode ${episodeNumber} online free on ${SITE_NAME}.`,
        thumbnailUrl: epThumb,
        uploadDate: currentEpisode.air_date || `${new Date().getFullYear()}-01-01`,
        embedUrl: primaryEmbed,
        url: fullUrl,
        potentialAction: { '@type': 'WatchAction', target: fullUrl },
      }) +
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'TVEpisode',
        '@id': `${fullUrl}#episode`,
        url: fullUrl,
        name: episodeName,
        description: overview,
        episodeNumber,
        datePublished: currentEpisode.air_date ?? undefined,
        image: epThumb,
        partOfSeason: { '@type': 'TVSeason', seasonNumber },
        partOfSeries: { '@type': 'TVSeries', name: showName, url: siteUrl(`tv/${id}/${slug}.html`) },
      }) +
      jsonLd({
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: siteUrl() },
          { '@type': 'ListItem', position: 2, name: 'TV Shows', item: siteUrl('tv.html') },
          { '@type': 'ListItem', position: 3, name: showName, item: siteUrl(`tv/${id}/${slug}.html`) },
          { '@type': 'ListItem', position: 4, name: `Season ${seasonNumber} Episode ${episodeNumber}`, item: fullUrl },
        ],
      });

    res.render('watchep', {
      id,
      slug,
      seasonNumber,
      episodeNumber,
      showName,
      episodeName,
      overview,
      currentTv,
      currentEpisode,
      seasons,
      seasonEpisodes: episodes,
      autoKeywords,
      previousUrl: episodeUrl(previousEpisode),
      nextUrl: episodeUrl(nextEpisode),
      episodeUrl,
      primaryEmbed,
      alternateEmbed,
      canonicalUrl: fullUrl,
      ogtype: 'video.episode',
      metatitle: `Watch ${showName} S${String(seasonNumber).padStart(2, '0')}E${String(episodeNumber).padStart(2, '0')}: ${episodeName} Online Free | ${SITE_NAME}`,
      metadesc:
        overview !== ''
          ? `Watch ${showName} season ${seasonNumber} episode ${episodeNumber} online free. ${overview}`
          : `Watch ${episodeName}, season ${seasonNumber} episode ${episodeNumber} of ${showName} online free on ${SITE_NAME}.`,
      metakeywords: autoKeywords.join(', '),
      metaimg: epThumb,
      metaschema,
    });
  }
);

// Watchlist (My List)
app.get('/watchlist', (_req, res) => res.redirect(301, '/watchlist.html'));
app.get('/watchlist.html', (_req, res) => {
  res.render('watchlist', {
    canonicalUrl: siteUrl('watchlist.html'),
    metatitle: `My Watchlist | ${SITE_NAME}`,
    metadesc: `Your saved movies and TV shows on ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
    robots: 'noindex,follow',
  });
});

// Search page (.html canonical)
app.get('/search', (req: Request, res: Response) => {
  const queryIdx = req.originalUrl.indexOf('?');
  const query = queryIdx >= 0 ? req.originalUrl.slice(queryIdx) : '';
  return res.redirect(301, `/search.html${query}`);
});

app.get(['/search.html', '/search/:keyword'], async (req: Request, res: Response) => {
  const rawParam = String(req.params.keyword ?? '').replace(/\.html$/i, '');
  if (req.params.keyword && !String(req.params.keyword).endsWith('.html')) {
    return res.redirect(301, `/search/${encodeURIComponent(rawParam)}.html`);
  }
  const rawKeyword = String(req.query.keyword ?? rawParam ?? '').trim();
  const keyword = rawKeyword.slice(0, 100);
  const page = parsePositivePage(req.query.page);

  let movies: TmdbMovieItem[] = [];
  let shows: TmdbTvItem[] = [];

  if (keyword !== '') {
    const [movieRes, tvRes] = await Promise.all([
      tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/search/movie', { query: keyword, page, include_adult: 'false' }, 180),
      tmdbRequest<TmdbListResponse<TmdbTvItem>>('/search/tv', { query: keyword, page }, 180),
    ]);
    movies = Array.isArray(movieRes?.results) ? movieRes.results : [];
    shows = Array.isArray(tvRes?.results) ? tvRes.results : [];
  }

  res.render('search', {
    keyword,
    movies,
    shows,
    canonicalUrl: siteUrl('search.html'),
    robots: 'noindex,follow',
    metatitle: keyword ? `Search: ${keyword} — ${SITE_NAME}` : `Search — ${SITE_NAME}`,
    metadesc: `Search movies and TV shows on ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
  });
});

// Live search autocomplete JSON endpoint
app.get(['/ajax-search.php', '/ajax-search'], async (req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'private, max-age=60');
  const keyword = String(req.query.keyword ?? '').trim().slice(0, 80);

  if (keyword.length < 2) {
    return res.json({ results: [] });
  }

  const [moviesRes, showsRes] = await Promise.all([
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/search/movie', { query: keyword, page: 1, include_adult: 'false' }, 120),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/search/tv', { query: keyword, page: 1 }, 120),
  ]);

  const results: Array<{ type: 'movie' | 'tv'; id: number; title: string; slug: string; year: string; poster: string }> = [];

  for (const item of (moviesRes?.results ?? []).slice(0, 5)) {
    if (!item?.id || !item?.title) continue;
    results.push({
      type: 'movie',
      id: Number(item.id),
      title: String(item.title),
      slug: slugify(item.title),
      year: item.release_date ? String(item.release_date).slice(0, 4) : '',
      poster: tmdbImage(item.poster_path || '', 'w92'),
    });
  }
  for (const item of (showsRes?.results ?? []).slice(0, 5)) {
    if (!item?.id || !item?.name) continue;
    results.push({
      type: 'tv',
      id: Number(item.id),
      title: String(item.name),
      slug: slugify(item.name),
      year: item.first_air_date ? String(item.first_air_date).slice(0, 4) : '',
      poster: tmdbImage(item.poster_path || '', 'w92'),
    });
  }

  return res.json({ results });
});

// Legal & info pages (.html canonical)
app.get('/dmca', (_req, res) => res.redirect(301, '/dmca.html'));
app.get('/dmca.html', (_req, res) => {
  res.render('dmca', {
    canonicalUrl: siteUrl('dmca.html'),
    metatitle: `DMCA Notice | ${SITE_NAME}`,
    metadesc: `DMCA copyright notice and takedown policy for ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
  });
});

app.get('/privacy', (_req, res) => res.redirect(301, '/privacy.html'));
app.get('/privacy.html', (_req, res) => {
  res.render('privacy', {
    canonicalUrl: siteUrl('privacy.html'),
    metatitle: `Privacy Policy | ${SITE_NAME}`,
    metadesc: `Privacy policy and data handling information for ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
  });
});

app.get('/terms', (_req, res) => res.redirect(301, '/terms.html'));
app.get('/terms.html', (_req, res) => {
  res.render('terms', {
    canonicalUrl: siteUrl('terms.html'),
    metatitle: `Terms & Conditions | ${SITE_NAME}`,
    metadesc: `Terms and conditions of use for ${SITE_NAME}.`,
    metaimg: siteUrl('img/home.jpg'),
  });
});

// HTML Sitemap page (/sitemap.html)
app.get('/sitemap', (_req, res) => res.redirect(301, '/sitemap.html'));
app.get('/sitemap.html', async (_req, res) => {
  const [popMoviesRes, trendMoviesRes, popTvRes, trendTvRes] = await Promise.all([
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/popular', { page: 1 }, 1800),
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/trending/movie/week', { page: 1 }, 1800),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/popular', { page: 1 }, 1800),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/trending/tv/week', { page: 1 }, 1800),
  ]);

  const fullUrl = siteUrl('sitemap.html');
  res.render('sitemap', {
    canonicalUrl: fullUrl,
    metatitle: `HTML Sitemap — Movies, TV Shows & Genres | ${SITE_NAME}`,
    metadesc: `Complete sitemap of ${SITE_NAME} including all genres, trending movies, popular TV shows, and XML sitemaps.`,
    metakeywords: `sitemap, ${SITE_NAME} sitemap, movie genres, tv genres, xml sitemap`,
    metaimg: siteUrl('img/home.jpg'),
    metaschema: jsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: `${SITE_NAME} Sitemap`,
      url: fullUrl,
    }),
    popularMovies: (popMoviesRes?.results ?? []).slice(0, 20),
    trendingMovies: (trendMoviesRes?.results ?? []).slice(0, 20),
    popularTv: (popTvRes?.results ?? []).slice(0, 20),
    trendingTv: (trendTvRes?.results ?? []).slice(0, 20),
  });
});

// XML Sitemaps (with XSL stylesheet)
async function sendSitemapIndex(_req: Request, res: Response) {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800');

  const [movieIndex, tvIndex] = await Promise.all([
    tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/popular', { page: 1 }, 3600),
    tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/popular', { page: 1 }, 3600),
  ]);

  const moviePageCount = Math.max(1, Math.min(500, Number(movieIndex?.total_pages ?? 1)));
  const tvPageCount = Math.max(1, Math.min(500, Number(tvIndex?.total_pages ?? 1)));
  const lastmod = new Date().toISOString();

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?xml-stylesheet type="text/xsl" href="/CSS/sitemap.xsl"?>\n';
  xml += '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  xml += ` <sitemap><loc>${xmlEscape(siteUrl('page-sitemap.xml'))}</loc><lastmod>${lastmod}</lastmod></sitemap>\n`;
  xml += ` <sitemap><loc>${xmlEscape(siteUrl('genre-sitemap.xml'))}</loc><lastmod>${lastmod}</lastmod></sitemap>\n`;
  for (let page = 1; page <= moviePageCount; page++) {
    xml += ` <sitemap><loc>${xmlEscape(siteUrl(`movies-sitemap${page}.xml`))}</loc><lastmod>${lastmod}</lastmod></sitemap>\n`;
  }
  for (let page = 1; page <= tvPageCount; page++) {
    xml += ` <sitemap><loc>${xmlEscape(siteUrl(`tv-sitemap${page}.xml`))}</loc><lastmod>${lastmod}</lastmod></sitemap>\n`;
  }
  xml += '</sitemapindex>\n';
  res.send(xml);
}

app.get(['/sitemap_index.xml', '/sitemap.xml'], sendSitemapIndex);

app.get('/page-sitemap.xml', (_req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=1800');

  const pages: Array<[string, string]> = [
    ['', '1.0'],
    ['movies.html', '0.9'],
    ['trending-movies.html', '0.8'],
    ['top-rated-movies.html', '0.8'],
    ['tv.html', '0.9'],
    ['trending-tv.html', '0.8'],
    ['top-rated-tv.html', '0.8'],
    ['sitemap.html', '0.5'],
    ['privacy.html', '0.2'],
    ['terms.html', '0.2'],
    ['dmca.html', '0.2'],
  ];

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?xml-stylesheet type="text/xsl" href="/CSS/sitemap.xsl"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const [pagePath, priority] of pages) {
    const changefreq = pagePath === '' ? 'daily' : 'weekly';
    xml += ` <url><loc>${xmlEscape(siteUrl(pagePath))}</loc><changefreq>${changefreq}</changefreq><priority>${priority}</priority></url>\n`;
  }
  xml += '</urlset>\n';
  res.send(xml);
});

app.get('/genre-sitemap.xml', (_req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?xml-stylesheet type="text/xsl" href="/CSS/sitemap.xsl"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const g of ALL_MOVIE_GENRES) {
    xml += ` <url><loc>${xmlEscape(siteUrl(`movies.html?genre=${g.id}`))}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
  }
  for (const g of ALL_TV_GENRES) {
    xml += ` <url><loc>${xmlEscape(siteUrl(`tv.html?genre=${g.id}`))}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
  }
  xml += '</urlset>\n';
  res.send(xml);
});

app.get(/^\/movies-sitemap([1-9]|[1-9][0-9]|[1-4][0-9]{2}|500)\.xml$/, async (req, res) => {
  const match = req.path.match(/(\d+)\.xml$/);
  const page = parsePositivePage(match?.[1] ?? '1');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const data = await tmdbRequest<TmdbListResponse<TmdbMovieItem>>('/movie/popular', { page }, 3600);
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?xml-stylesheet type="text/xsl" href="/CSS/sitemap.xsl"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const item of data?.results ?? []) {
    if (!item?.id || !item?.title) continue;
    const url = `movies/${Number(item.id)}/${slugify(item.title)}.html`;
    xml += ` <url><loc>${xmlEscape(siteUrl(url))}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
  }
  xml += '</urlset>\n';
  res.send(xml);
});

app.get(/^\/tv-sitemap([1-9]|[1-9][0-9]|[1-4][0-9]{2}|500)\.xml$/, async (req, res) => {
  const match = req.path.match(/(\d+)\.xml$/);
  const page = parsePositivePage(match?.[1] ?? '1');
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  const data = await tmdbRequest<TmdbListResponse<TmdbTvItem>>('/tv/popular', { page }, 3600);
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<?xml-stylesheet type="text/xsl" href="/CSS/sitemap.xsl"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const item of data?.results ?? []) {
    if (!item?.id || !item?.name) continue;
    const url = `tv/${Number(item.id)}/${slugify(item.name)}.html`;
    xml += ` <url><loc>${xmlEscape(siteUrl(url))}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>\n`;
  }
  xml += '</urlset>\n';
  res.send(xml);
});

// 404 fallback
app.use((_req: Request, res: Response) => {
  renderNotFound(res);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`TStream WATCH listening on http://0.0.0.0:${PORT}`);
});
