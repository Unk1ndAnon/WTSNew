(() => {
  'use strict';

  const ready = (fn) =>
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn) : fn();

  const WATCHLIST_KEY = 'tstream_watchlist_v1';

  const getWatchlist = () => {
    try {
      const raw = window.localStorage.getItem(WATCHLIST_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const saveWatchlist = (items) => {
    try {
      window.localStorage.setItem(WATCHLIST_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  };

  const showToast = (message) => {
    const toast = document.getElementById('wx-toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toast._hideTimer);
    toast._hideTimer = window.setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  };

  ready(() => {
    // 1. Live Search & '/' keyboard shortcut
    const searchInput = document.getElementById('keyword');
    const suggestionBox = document.getElementById('header_search_autocomplete');
    const searchForm = document.getElementById('form-search-resp');

    if (searchInput) {
      document.addEventListener('keydown', (event) => {
        if (
          event.key === '/' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !event.altKey &&
          !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')
        ) {
          event.preventDefault();
          searchInput.focus();
          searchInput.select();
        }
      });
    }

    if (searchForm && searchInput) {
      searchForm.addEventListener('submit', (event) => {
        const q = searchInput.value.trim();
        if (!q) {
          event.preventDefault();
          searchInput.focus();
        }
      });
    }

    if (searchInput && suggestionBox) {
      let timer = 0;
      let controller = null;

      const hide = () => {
        suggestionBox.replaceChildren();
        suggestionBox.classList.remove('is-open');
      };

      const render = (items) => {
        suggestionBox.replaceChildren();
        if (!items.length) {
          hide();
          return;
        }
        const list = document.createElement('ul');
        list.className = 'wx-live-list';
        items.forEach((item) => {
          const li = document.createElement('li');
          li.className = 'wx-live-item';
          const link = document.createElement('a');
          link.href = `/${item.type === 'tv' ? 'tv' : 'movies'}/${Number(item.id)}/${encodeURIComponent(item.slug)}.html`;

          const img = document.createElement('img');
          img.className = 'wx-live-thumb';
          img.src = item.poster || '/img/noposter.png';
          img.alt = '';
          img.referrerPolicy = 'no-referrer';

          const meta = document.createElement('span');
          meta.className = 'wx-live-meta';

          const title = document.createElement('span');
          title.className = 'wx-live-title';
          title.textContent = item.title;

          const sub = document.createElement('span');
          sub.className = 'wx-live-sub';
          sub.textContent = `${item.type === 'tv' ? 'TV Series' : 'Movie'}${item.year ? ` · ${item.year}` : ''}`;

          meta.append(title, sub);
          link.append(img, meta);
          li.append(link);
          list.append(li);
        });
        suggestionBox.append(list);
        suggestionBox.classList.add('is-open');
      };

      searchInput.addEventListener('input', () => {
        window.clearTimeout(timer);
        const query = searchInput.value.trim();
        if (query.length < 2) {
          hide();
          return;
        }
        timer = window.setTimeout(async () => {
          if (controller) controller.abort();
          controller = new AbortController();
          try {
            const response = await fetch(`/ajax-search.php?keyword=${encodeURIComponent(query)}`, {
              headers: { Accept: 'application/json' },
              signal: controller.signal,
            });
            if (!response.ok) throw new Error('Search request failed');
            const data = await response.json();
            render(Array.isArray(data.results) ? data.results : []);
          } catch (error) {
            if (error.name !== 'AbortError') hide();
          }
        }, 220);
      });

      searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') hide();
      });

      document.addEventListener('click', (event) => {
        if (!event.target.closest('.wx-search-wrap')) hide();
      });
    }

    // 2. Hero Spotlight Carousel
    const heroDataEl = document.getElementById('wx-spotlight-data');
    if (heroDataEl) {
      let slides = [];
      try {
        slides = JSON.parse(heroDataEl.textContent || '[]');
      } catch {
        slides = [];
      }

      if (slides.length > 1) {
        let index = 0;
        const imgEl = document.getElementById('wx-hero-img');
        const typeEl = document.getElementById('wx-hero-type');
        const yearEl = document.getElementById('wx-hero-year');
        const ratingEl = document.getElementById('wx-hero-rating');
        const titleEl = document.getElementById('wx-hero-title');
        const overviewEl = document.getElementById('wx-hero-overview');
        const watchBtn = document.getElementById('wx-hero-watch');
        const infoBtn = document.getElementById('wx-hero-info');
        const dots = Array.from(document.querySelectorAll('.wx-dot'));
        const prevBtn = document.getElementById('wx-hero-prev');
        const nextBtn = document.getElementById('wx-hero-next');

        const applySlide = (nextIdx) => {
          index = (nextIdx + slides.length) % slides.length;
          const slide = slides[index];
          if (!slide) return;
          if (imgEl) imgEl.src = slide.backdrop;
          if (typeEl) typeEl.textContent = slide.mediaType === 'tv' ? 'Featured Series' : 'Featured Film';
          if (yearEl) yearEl.textContent = slide.year ? `· ${slide.year}` : '';
          if (ratingEl) ratingEl.textContent = slide.rating !== 'N/A' ? slide.rating : 'NR';
          if (titleEl) titleEl.textContent = slide.title;
          if (overviewEl) overviewEl.textContent = slide.overview;
          if (watchBtn) watchBtn.href = slide.watchHref;
          if (infoBtn) infoBtn.href = slide.infoHref;
          dots.forEach((dot, i) => dot.classList.toggle('is-active', i === index));
        };

        dots.forEach((dot, i) => dot.addEventListener('click', () => applySlide(i)));
        if (prevBtn) prevBtn.addEventListener('click', () => applySlide(index - 1));
        if (nextBtn) nextBtn.addEventListener('click', () => applySlide(index + 1));

        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!prefersReduced) {
          let timer = window.setInterval(() => applySlide(index + 1), 8000);
          const heroEl = document.getElementById('wx-hero');
          if (heroEl) {
            heroEl.addEventListener('mouseenter', () => window.clearInterval(timer));
            heroEl.addEventListener('mouseleave', () => {
              window.clearInterval(timer);
              timer = window.setInterval(() => applySlide(index + 1), 8000);
            });
          }
        }
      }
    }

    // 3. Horizontal Rail Scroll Controls
    document.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-scroll-target]');
      if (!btn) return;
      const targetId = btn.getAttribute('data-scroll-target');
      const dir = Number(btn.getAttribute('data-scroll-dir') || '1');
      const track = targetId ? document.getElementById(targetId) : null;
      if (!track) return;
      const step = Math.max(280, Math.round(track.clientWidth * 0.78));
      track.scrollBy({ left: dir * step, behavior: 'smooth' });
    });

    // 4. Player Source Switcher & Fullscreen shortcut ('F')
    document.addEventListener('click', (event) => {
      const button = event.target.closest('.player-source');
      if (!button) return;
      const iframe = document.getElementById('player');
      const src = button.getAttribute('data-src');
      if (!iframe || !src || !/^https:\/\/(fmov\.my|movietvapi\.stream)\//i.test(src)) return;
      iframe.src = src;
      document.querySelectorAll('.player-source').forEach((item) => {
        const active = item === button;
        item.classList.toggle('is-active', active);
        item.setAttribute('aria-pressed', String(active));
      });
    });

    const playerShell = document.querySelector('.player-shell');
    if (playerShell) {
      document.addEventListener('keydown', (event) => {
        if (
          event.key.toLowerCase() === 'f' &&
          !event.ctrlKey &&
          !event.metaKey &&
          !/INPUT|TEXTAREA|SELECT/.test((document.activeElement && document.activeElement.tagName) || '')
        ) {
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          } else if (playerShell.requestFullscreen) {
            playerShell.requestFullscreen().catch(() => {});
          }
        }
      });
    }

    // 5. Trailer Modal
    const modal = document.getElementById('wx-trailer-modal');
    const modalFrame = document.getElementById('wx-trailer-frame');
    const modalClose = document.getElementById('wx-trailer-close');

    const closeModal = () => {
      if (!modal) return;
      modal.classList.remove('is-open');
      if (modalFrame) modalFrame.src = 'about:blank';
    };

    document.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-trailer-key]');
      if (!trigger || !modal || !modalFrame) return;
      const key = trigger.getAttribute('data-trailer-key');
      if (!key) return;
      modalFrame.src = `https://www.youtube.com/embed/${encodeURIComponent(key)}?autoplay=1&rel=0`;
      modal.classList.add('is-open');
    });

    if (modalClose) modalClose.addEventListener('click', closeModal);
    if (modal) {
      modal.addEventListener('click', (event) => {
        if (event.target === modal) closeModal();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
      });
    }

    // 6. Watchlist Toggle & Watchlist Page Renderer (Local + Firebase Cloud Sync)
    const getEffectiveWatchlist = () => {
      if (window.wxCloudWatchlist && window.wxCloudWatchlist.isSignedIn()) {
        return window.wxCloudWatchlist.getItems();
      }
      return getWatchlist();
    };

    const syncWatchlistButtons = () => {
      const list = getEffectiveWatchlist();
      document.querySelectorAll('[data-watchlist-toggle]').forEach((btn) => {
        const id = Number(btn.getAttribute('data-id'));
        const type = btn.getAttribute('data-type');
        const exists = list.some((item) => Number(item.id) === id && item.type === type);
        btn.classList.toggle('is-saved', exists);
        const label = btn.querySelector('.wx-watchlist-label');
        if (label) label.textContent = exists ? 'In My List' : 'Add to List';
      });
    };

    syncWatchlistButtons();

    document.addEventListener('click', async (event) => {
      const btn = event.target.closest('[data-watchlist-toggle]');
      if (!btn) return;
      const item = {
        id: Number(btn.getAttribute('data-id')),
        type: btn.getAttribute('data-type') || 'movie',
        title: btn.getAttribute('data-title') || 'Title',
        year: btn.getAttribute('data-year') || '',
        rating: btn.getAttribute('data-rating') || 'N/A',
        poster: btn.getAttribute('data-poster') || '/img/noposter.png',
        href: btn.getAttribute('data-href') || '/',
      };

      const cloud = window.wxCloudWatchlist;
      if (cloud && cloud.isSignedIn()) {
        const list = cloud.getItems();
        const exists = list.some((x) => Number(x.id) === item.id && x.type === item.type);
        try {
          if (exists) {
            await cloud.removeItem(item.id, item.type);
            showToast(`Removed "${item.title}" from My List`);
          } else {
            await cloud.addItem(item);
            showToast(`Saved "${item.title}" to Cloud List`);
          }
        } catch {
          showToast('Cloud sync error — please try again');
        }
        return;
      }

      const list = getWatchlist();
      const idx = list.findIndex((x) => Number(x.id) === item.id && x.type === item.type);
      if (idx >= 0) {
        list.splice(idx, 1);
        showToast(`Removed "${item.title}" from My List`);
      } else {
        list.unshift(item);
        showToast(`Added "${item.title}" to My List`);
      }
      saveWatchlist(list);
      syncWatchlistButtons();
      renderWatchlistPage();
    });

    const renderWatchlistPage = () => {
      const container = document.getElementById('wx-watchlist-grid');
      const emptyBox = document.getElementById('wx-watchlist-empty');
      if (!container || !emptyBox) return;

      const list = getEffectiveWatchlist();
      container.replaceChildren();
      if (!list.length) {
        container.style.display = 'none';
        emptyBox.style.display = 'flex';
        return;
      }

      emptyBox.style.display = 'none';
      container.style.display = 'grid';

      list.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'wx-poster-card';

        const link = document.createElement('a');
        link.href = item.href;

        const frame = document.createElement('div');
        frame.className = 'wx-poster-frame glass';

        const img = document.createElement('img');
        img.src = item.poster || '/img/noposter.png';
        img.alt = item.title;
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        frame.append(img);

        if (item.rating && item.rating !== 'N/A') {
          const badge = document.createElement('div');
          badge.className = 'wx-card-rating glass-elevated';
          badge.textContent = `★ ${item.rating}`;
          frame.append(badge);
        }

        const meta = document.createElement('div');
        meta.className = 'wx-card-meta';
        const h3 = document.createElement('h3');
        h3.className = 'wx-card-title';
        h3.textContent = item.title;
        const sub = document.createElement('div');
        sub.className = 'wx-card-sub';
        sub.textContent = `${item.year || '—'} · ${item.type === 'tv' ? 'Series' : 'Movie'}`;

        meta.append(h3, sub);
        link.append(frame, meta);
        card.append(link);
        container.append(card);
      });
    };

    renderWatchlistPage();

    window.addEventListener('wx:watchlist-changed', () => {
      syncWatchlistButtons();
      renderWatchlistPage();
    });

    // 7. Share Popup Modal
    const shareModal = document.getElementById('wx-share-modal');
    const shareClose = document.getElementById('wx-share-close');
    const shareSubtitle = document.getElementById('wx-share-subtitle');
    const shareUrlInput = document.getElementById('wx-share-url');
    const shareCopyBtn = document.getElementById('wx-share-copy');
    const shareNativeBtn = document.getElementById('wx-share-native');
    const shareFb = document.getElementById('wx-share-fb');
    const shareX = document.getElementById('wx-share-x');
    const shareWa = document.getElementById('wx-share-wa');
    const shareTg = document.getElementById('wx-share-tg');
    const shareRd = document.getElementById('wx-share-rd');
    const shareMail = document.getElementById('wx-share-mail');
    let activeShareData = { title: document.title, url: window.location.href };

    const closeShareModal = () => {
      if (shareModal) shareModal.classList.remove('is-open');
    };

    const openShareModal = (title, url) => {
      activeShareData = { title, url };
      const encUrl = encodeURIComponent(url);
      const encText = encodeURIComponent(title);
      const encWa = encodeURIComponent(`${title} — ${url}`);

      if (shareSubtitle) shareSubtitle.textContent = title;
      if (shareUrlInput) shareUrlInput.value = url;
      if (shareFb) shareFb.href = `https://www.facebook.com/sharer/sharer.php?u=${encUrl}`;
      if (shareX) shareX.href = `https://twitter.com/intent/tweet?url=${encUrl}&text=${encText}`;
      if (shareWa) shareWa.href = `https://wa.me/?text=${encWa}`;
      if (shareTg) shareTg.href = `https://t.me/share/url?url=${encUrl}&text=${encText}`;
      if (shareRd) shareRd.href = `https://www.reddit.com/submit?url=${encUrl}&title=${encText}`;
      if (shareMail) shareMail.href = `mailto:?subject=${encText}&body=${encWa}`;
      if (shareNativeBtn) shareNativeBtn.hidden = typeof navigator.share !== 'function';
      if (shareModal) shareModal.classList.add('is-open');
    };

    document.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-share-btn]');
      if (!btn) return;
      const url = window.location.href;
      const title = btn.getAttribute('data-share-title') || document.title;
      openShareModal(title, url);
    });

    if (shareClose) shareClose.addEventListener('click', closeShareModal);
    if (shareModal) {
      shareModal.addEventListener('click', (event) => {
        if (event.target === shareModal) closeShareModal();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && shareModal.classList.contains('is-open')) closeShareModal();
      });
    }

    if (shareCopyBtn && shareUrlInput) {
      shareCopyBtn.addEventListener('click', async () => {
        const text = shareUrlInput.value || window.location.href;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
          } else {
            shareUrlInput.focus();
            shareUrlInput.select();
            document.execCommand('copy');
          }
          const span = shareCopyBtn.querySelector('span');
          if (span) {
            span.textContent = 'Copied!';
            window.setTimeout(() => {
              span.textContent = 'Copy';
            }, 1800);
          }
          showToast('Link copied to clipboard');
        } catch {
          showToast('Copy failed — please copy manually');
        }
      });
    }

    if (shareNativeBtn) {
      shareNativeBtn.addEventListener('click', async () => {
        if (typeof navigator.share !== 'function') return;
        try {
          await navigator.share(activeShareData);
        } catch {
          // User cancelled native share
        }
      });
    }

    // 8. Dynamic Season Episode Switcher (TV Details & TV Watch pages)
    const seasonGrid = document.getElementById('wx-episode-grid');
    const seasonTabs = document.querySelectorAll('[data-season-btn]');
    if (seasonGrid && seasonTabs.length > 0) {
      const showId = seasonGrid.getAttribute('data-show-id');
      const showSlug = seasonGrid.getAttribute('data-show-slug');
      const activeEp = Number(seasonGrid.getAttribute('data-active-episode') || '0');
      const activeSeason = Number(seasonGrid.getAttribute('data-active-season') || '0');

      seasonTabs.forEach((tab) => {
        tab.addEventListener('click', async (event) => {
          event.preventDefault();
          const seasonNum = Number(tab.getAttribute('data-season-btn'));
          if (!showId || !Number.isFinite(seasonNum)) return;

          seasonTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
          seasonGrid.style.opacity = '0.55';

          try {
            const res = await fetch(`/api/tv/${encodeURIComponent(showId)}/season/${seasonNum}`);
            const data = await res.json();
            const eps = Array.isArray(data.episodes) ? data.episodes : [];

            seasonGrid.replaceChildren();
            if (!eps.length) {
              const empty = document.createElement('p');
              empty.className = 'wx-watch-desc';
              empty.textContent = 'No episodes available for this season yet.';
              seasonGrid.append(empty);
            } else {
              eps.forEach((ep) => {
                const epNum = Number(ep.episode_number || 0);
                const href = `/episodes/${showId}-${seasonNum}-${epNum}/${showSlug}-season-${seasonNum}-episode-${epNum}.html`;

                const a = document.createElement('a');
                a.href = href;
                a.className =
                  'wx-episode-card glass' + (seasonNum === activeSeason && epNum === activeEp ? ' is-current' : '');

                const thumb = document.createElement('div');
                thumb.className = 'wx-episode-thumb';
                const img = document.createElement('img');
                img.src = ep.still_path ? `https://image.tmdb.org/t/p/w300${ep.still_path}` : '/img/nobackdrop.png';
                img.alt = '';
                img.loading = 'lazy';
                img.referrerPolicy = 'no-referrer';
                thumb.append(img);

                const info = document.createElement('div');
                info.className = 'wx-episode-info';

                const h3 = document.createElement('h3');
                h3.className = 'wx-episode-title';
                h3.textContent = `${epNum}. ${ep.name || `Episode ${epNum}`}`;

                const meta = document.createElement('div');
                meta.className = 'wx-episode-meta';
                const parts = [];
                if (ep.air_date) parts.push(ep.air_date);
                if (ep.runtime) parts.push(`${ep.runtime} min`);
                meta.textContent = parts.join(' · ') || `Season ${seasonNum}`;

                const desc = document.createElement('p');
                desc.className = 'wx-episode-desc';
                desc.textContent = ep.overview || '';

                info.append(h3, meta);
                if (ep.overview) info.append(desc);
                a.append(thumb, info);
                seasonGrid.append(a);
              });
            }
          } catch {
            showToast('Unable to load episodes');
          } finally {
            seasonGrid.style.opacity = '1';
          }
        });
      });
    }

    // 9. Header & Mobile Genres Menu Dropdown
    const genresPanel = document.getElementById('wx-genres-panel');
    const genresToggle = document.getElementById('wx-genres-toggle');
    const mobileGenresBtn = document.getElementById('wx-mobile-genres-btn');
    const genresClose = document.getElementById('wx-genres-close');

    if (genresPanel) {
      const setGenresOpen = (open) => {
        genresPanel.hidden = !open;
        if (genresToggle) genresToggle.setAttribute('aria-expanded', String(open));
        if (mobileGenresBtn) mobileGenresBtn.setAttribute('aria-expanded', String(open));
      };

      const toggleGenres = (event) => {
        event.stopPropagation();
        setGenresOpen(genresPanel.hidden);
      };

      if (genresToggle) genresToggle.addEventListener('click', toggleGenres);
      if (mobileGenresBtn) mobileGenresBtn.addEventListener('click', toggleGenres);
      if (genresClose) genresClose.addEventListener('click', () => setGenresOpen(false));

      document.addEventListener('click', (event) => {
        if (genresPanel.hidden) return;
        const target = event.target;
        if (
          !genresPanel.contains(target) &&
          (!genresToggle || !genresToggle.contains(target)) &&
          (!mobileGenresBtn || !mobileGenresBtn.contains(target))
        ) {
          setGenresOpen(false);
        }
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !genresPanel.hidden) setGenresOpen(false);
      });
    }
  });
})();
