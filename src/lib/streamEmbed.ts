export type EmbedProvider = 'movietv' | 'fmov';
export type EmbedMediaType = 'movie' | 'tv' | 'series';

export function tstreamEmbedUrl(
  provider: EmbedProvider,
  type: EmbedMediaType,
  id: string | number,
  season = 1,
  episode = 1,
  subtitle = ''
): string {
  const mediaId = String(id).trim();
  if (!/^(?:[0-9]{1,12}|tt[0-9]{5,12})$/i.test(mediaId)) {
    throw new Error('Invalid media identifier.');
  }

  const isMovie = type === 'movie';
  // TMDB season 0 is Specials; preserve season 0 instead of converting to season 1.
  const safeSeason = Math.max(0, Math.min(999, Math.trunc(season)));
  const safeEpisode = Math.max(1, Math.min(9999, Math.trunc(episode)));

  if (provider === 'fmov') {
    const basePath = isMovie
      ? `https://fmov.my/embed/movie/${encodeURIComponent(mediaId)}`
      : `https://fmov.my/embed/series/${encodeURIComponent(mediaId)}/${safeSeason}/${safeEpisode}`;
    const query = new URLSearchParams({
      autoplay: '0',
      title: '1',
      color: 'eab308',
    });
    return `${basePath}?${query.toString()}`;
  }

  const basePath = isMovie
    ? `https://movietvapi.stream/embed/${encodeURIComponent(mediaId)}`
    : `https://movietvapi.stream/embed/tv/${encodeURIComponent(mediaId)}/${safeSeason}/${safeEpisode}`;

  const query = new URLSearchParams({
    autoplay: '0',
    title: '1',
    backdrop: '1',
    theme: 'EAB308',
  });
  if (!isMovie) {
    query.set('autoNext', '1');
    query.set('episodeList', '1');
    if (subtitle !== '' && subtitle !== 'none') {
      query.set('subtitles', subtitle);
    }
  }
  return `${basePath}?${query.toString()}`;
}
