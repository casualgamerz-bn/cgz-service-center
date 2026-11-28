/**
 * CGZ Gallery Loader — v1
 * Auto-loads images from GitHub repo folders via GitHub Contents API.
 * Caches results in localStorage (10 min TTL) to avoid rate limits.
 * Uses IntersectionObserver so galleries load only when scrolled into view.
 *
 * Usage in HTML:
 *   <div class="auto-gallery" data-folder="images/workshop" data-type="repair"></div>
 *
 * data-type options: "repair" | "game" | "console" | "logo" | "app" | "grid"
 */

(function () {
  var OWNER  = 'casualgamerz-bn';
  var REPO   = 'cgz-service-center';
  var BRANCH = 'main';
  var CACHE_TTL = 10 * 60 * 1000; // 10 minutes
  var IMG_RE = /\.(jpg|jpeg|png|gif|webp|avif|svg)$/i;

  /* ── helpers ──────────────────────────────────────────── */

  function cacheKey(folder) { return 'cgz_gallery_' + folder.replace(/\//g, '_'); }

  function readCache(folder) {
    try {
      var raw = localStorage.getItem(cacheKey(folder));
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (Date.now() - obj.ts > CACHE_TTL) return null;
      return obj.files;
    } catch (e) { return null; }
  }

  function writeCache(folder, files) {
    try { localStorage.setItem(cacheKey(folder), JSON.stringify({ ts: Date.now(), files: files })); } catch (e) {}
  }

  function rawUrl(file) {
    return 'https://raw.githubusercontent.com/' + OWNER + '/' + REPO + '/' + BRANCH + '/' + file.path;
  }

  function niceName(filename) {
    return filename
      .replace(/^\d+[-_]/, '')          // strip leading sort number like "01-"
      .replace(/\.[^.]+$/, '')          // strip extension
      .replace(/[-_]/g, ' ')            // dashes → spaces
      .replace(/\b\w/g, function (c) { return c.toUpperCase(); }); // Title Case
  }

  /* ── lightbox ────────────────────────────────────────── */

  var lightbox = null;

  function initLightbox() {
    if (lightbox) return;
    lightbox = document.createElement('div');
    lightbox.id = 'cgz-lightbox';
    lightbox.style.cssText = [
      'display:none;position:fixed;inset:0;z-index:9999',
      'background:rgba(0,0,0,0.92)',
      'align-items:center;justify-content:center',
      'cursor:zoom-out;padding:1rem'
    ].join(';');

    var img = document.createElement('img');
    img.style.cssText = 'max-width:92vw;max-height:92vh;border-radius:12px;object-fit:contain;box-shadow:0 8px 48px rgba(0,0,0,0.6);pointer-events:none';

    var close = document.createElement('button');
    close.innerHTML = '✕';
    close.style.cssText = [
      'position:absolute;top:1rem;right:1.25rem',
      'background:rgba(255,255,255,0.12);border:none;color:#fff',
      'font-size:1.4rem;width:2.4rem;height:2.4rem;border-radius:50%',
      'cursor:pointer;line-height:1;display:flex;align-items:center;justify-content:center'
    ].join(';');

    lightbox.appendChild(img);
    lightbox.appendChild(close);
    document.body.appendChild(lightbox);

    function closeLightbox() {
      lightbox.style.display = 'none';
      img.src = '';
    }
    lightbox.addEventListener('click', closeLightbox);
    close.addEventListener('click', function (e) { e.stopPropagation(); closeLightbox(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeLightbox();
    });
  }

  function openLightbox(url, alt) {
    initLightbox();
    var img = lightbox.querySelector('img');
    img.src = url;
    img.alt = alt || '';
    lightbox.style.display = 'flex';
  }

  /* ── card builders ────────────────────────────────────── */

  function buildRepairCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="gallery-card" data-lightbox="' + url + '" data-label="' + label + '" style="cursor:zoom-in">' +
      '<img src="' + url + '" alt="' + label + '" loading="lazy" onerror="this.style.display=\'none\'">' +
      '</div>';
  }

  function buildGameCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="game-card" data-lightbox="' + url + '" data-label="' + label + '" style="cursor:zoom-in">' +
      '<div class="game-card-cover" style="padding:0;overflow:hidden;">' +
        '<img src="' + url + '" alt="' + label + '" loading="lazy" ' +
             'style="width:100%;height:100%;object-fit:cover;" ' +
             'onerror="this.parentElement.innerHTML=\'🎮\'">' +
      '</div>' +
      '</div>';
  }

  function buildConsoleCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="console-gallery-card">' +
      '<img src="' + url + '" alt="' + label + '" loading="lazy" onerror="this.style.display=\'none\'">' +
      '<div class="console-gallery-label">' + label + '</div>' +
      '</div>';
  }

  function buildLogoCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="logo-gallery-card">' +
      '<img src="' + url + '" alt="' + label + '" loading="lazy" onerror="this.style.display=\'none\'">' +
      '</div>';
  }

  function buildAppCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="app-gallery-card">' +
      '<div class="app-gallery-cover">' +
        '<img src="' + url + '" alt="' + label + '" loading="lazy" onerror="this.style.display=\'none\'">' +
      '</div>' +
      '<div class="app-gallery-label">' + label + '</div>' +
      '</div>';
  }

  function buildGridCard(file) {
    var url   = rawUrl(file);
    var label = niceName(file.name);
    return '<div class="grid-gallery-card">' +
      '<img src="' + url + '" alt="' + label + '" loading="lazy" onerror="this.style.display=\'none\'">' +
      '<div class="grid-gallery-label">' + label + '</div>' +
      '</div>';
  }

  var BUILDERS = {
    repair:  buildRepairCard,
    game:    buildGameCard,
    console: buildConsoleCard,
    logo:    buildLogoCard,
    app:     buildAppCard,
    grid:    buildGridCard
  };

  /* ── skeleton / empty states ──────────────────────────── */

  function skeleton(type) {
    var cls = type === 'game'    ? 'games-scroll' :
              type === 'logo'    ? 'logo-gallery-grid' :
              type === 'app'     ? 'app-gallery-grid' :
              type === 'youtube' ? 'yt-highlights-grid' :
              'repair-gallery-grid';
    return '<div class="' + cls + ' gallery-loading">' +
      [1,2,3,4].map(function () {
        return '<div class="gallery-skeleton" style="aspect-ratio:16/9;min-height:140px;"></div>';
      }).join('') +
      '</div>';
  }

  function emptyState() {
    return '<div class="gallery-empty">' +
      '<div style="font-size:2.5rem;margin-bottom:0.75rem;">📸</div>' +
      '<p>Photos coming soon — check back later!</p>' +
      '</div>';
  }

  /* ── order persistence ────────────────────────────────── */

  function orderKey(folder) { return 'cgz_order_' + folder.replace(/\//g, '_'); }

  function readOrder(folder) {
    try { return JSON.parse(localStorage.getItem(orderKey(folder))) || null; } catch (e) { return null; }
  }

  function writeOrder(folder, names) {
    try { localStorage.setItem(orderKey(folder), JSON.stringify(names)); } catch (e) {}
  }

  function applyOrder(images, folder) {
    var order = readOrder(folder);
    if (!order || !order.length) return images;
    var map = {};
    images.forEach(function (f) { map[f.name] = f; });
    var sorted = order.filter(function (n) { return map[n]; }).map(function (n) { return map[n]; });
    var seen = {};
    order.forEach(function (n) { seen[n] = true; });
    // new images go to the TOP
    var newImages = images.filter(function (f) { return !seen[f.name]; });
    return newImages.concat(sorted);
  }

  /* ── drag-to-reorder ──────────────────────────────────── */

  var dragHappened = false;

  function saveCurrentOrder(container, folder) {
    var names = [];
    container.querySelectorAll('[data-lightbox]').forEach(function (card) {
      var url = card.getAttribute('data-lightbox');
      names.push(decodeURIComponent(url.split('/').pop()));
    });
    writeOrder(folder, names);
  }

  function isTouchDevice() {
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  }

  function makeSortable(container, folder) {
    // drag-to-reorder is desktop-only; on touch devices click/tap opens lightbox directly
    if (isTouchDevice()) return;

    var dragged = null;

    container.querySelectorAll('[data-lightbox]').forEach(function (card) {
      card.setAttribute('draggable', 'true');
      card.style.cursor = 'grab';

      card.addEventListener('dragstart', function (e) {
        dragged = card;
        dragHappened = false;
        setTimeout(function () { if (dragged) dragged.style.opacity = '0.35'; }, 0);
        e.dataTransfer.effectAllowed = 'move';
      });

      card.addEventListener('dragend', function () {
        card.style.opacity = '';
        dragged = null;
        saveCurrentOrder(container, folder);
      });

      card.addEventListener('dragover', function (e) {
        e.preventDefault();
        dragHappened = true;
        if (!dragged || dragged === card) return;
        var rect = card.getBoundingClientRect();
        if (e.clientX < rect.left + rect.width / 2) {
          container.insertBefore(dragged, card);
        } else {
          container.insertBefore(dragged, card.nextSibling);
        }
      });
    });

    container.addEventListener('dragover', function (e) { e.preventDefault(); });
  }

  /* ── render ───────────────────────────────────────────── */

  function render(el, files, type, folder) {
    var builder = BUILDERS[type] || buildGridCard;
    var images  = files.filter(function (f) { return IMG_RE.test(f.name); });

    if (images.length === 0) {
      el.innerHTML = emptyState();
      return;
    }

    // Default: sort descending by filename so newest upload (highest number) shows first.
    // A saved drag order overrides this for repair/game galleries.
    images = images.slice().sort(function (a, b) {
      return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
    });

    // apply saved drag order for sortable types (overrides default sort)
    if (type === 'repair' || type === 'game') {
      images = applyOrder(images, folder);
    }

    var wrapClass = type === 'game'    ? 'games-scroll' :
                    type === 'logo'    ? 'logo-gallery-grid' :
                    type === 'app'     ? 'app-gallery-grid' :
                    type === 'console' ? 'console-gallery-grid' :
                    'repair-gallery-grid';

    var html = '<div class="' + wrapClass + '">' +
      images.map(builder).join('') +
      '</div>';

    // scrollable wrapper for game-type
    if (type === 'game') {
      html = '<div class="games-scroll-wrap">' + html + '</div>';
    }

    el.innerHTML = html;
    el.classList.add('loaded');

    // lightbox + drag-to-reorder for repair and game
    if (type === 'repair' || type === 'game') {
      initLightbox();
      var container = el.querySelector('.' + wrapClass);

      el.querySelectorAll('[data-lightbox]').forEach(function (card) {
        card.addEventListener('click', function () {
          if (dragHappened) { dragHappened = false; return; }
          openLightbox(card.getAttribute('data-lightbox'), card.getAttribute('data-label'));
        });
      });

      makeSortable(container, folder);
    }
  }

  /* ── youtube live feed ───────────────────────────────── */

  function loadYouTube(el) {
    var channelId = el.getAttribute('data-channel') || 'UC-2Y8dQb0S6DtpxNgAKoJKA';
    var maxVids   = parseInt(el.getAttribute('data-max') || '8', 10);

    el.innerHTML = skeleton('youtube');

    var rssUrl = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channelId;
    var apiUrl = 'https://api.rss2json.com/v1/api.json?rss_url=' + encodeURIComponent(rssUrl);

    fetch(apiUrl)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (!data.items || !data.items.length) throw new Error('empty');
        var videos = data.items.slice(0, maxVids);
        var html = '<div class="yt-highlights-grid">';
        videos.forEach(function (v) {
          var vidId = (v.link.match(/[?&]v=([^&]+)/) || ['', ''])[1];
          if (!vidId) { vidId = v.guid.split('v=')[1] || ''; }
          var thumb = vidId
            ? 'https://img.youtube.com/vi/' + vidId + '/mqdefault.jpg'
            : (v.thumbnail || '');
          var title = v.title || '';
          html += '<a class="yt-card" href="' + v.link + '" target="_blank" rel="noopener noreferrer">' +
            '<div class="yt-thumb-wrap">' +
              '<img src="' + thumb + '" alt="' + title.replace(/"/g, '&quot;') + '" loading="lazy">' +
              '<div class="yt-play-btn">▶</div>' +
            '</div>' +
            '<div class="yt-card-title">' + title + '</div>' +
          '</a>';
        });
        html += '</div>';
        el.innerHTML = html;
        el.classList.add('loaded');
      })
      .catch(function () { el.innerHTML = emptyState(); });
  }

  /* ── fetch ────────────────────────────────────────────── */

  function loadFolder(el) {
    var folder = el.getAttribute('data-folder');
    var type   = el.getAttribute('data-type') || 'grid';

    // YouTube live feed — different path, no GitHub API
    if (type === 'youtube') { loadYouTube(el); return; }

    if (!folder) return;

    // show skeleton
    el.innerHTML = skeleton(type);

    // check cache
    var cached = readCache(folder);
    if (cached) {
      render(el, cached, type, folder);
      return;
    }

    var apiUrl = 'https://api.github.com/repos/' + OWNER + '/' + REPO +
                 '/contents/' + folder + '?ref=' + BRANCH;

    fetch(apiUrl, { headers: { 'Accept': 'application/vnd.github.v3+json' } })
      .then(function (res) {
        if (res.status === 403) throw new Error('rate_limit');
        if (!res.ok) throw new Error('api_error');
        return res.json();
      })
      .then(function (data) {
        if (!Array.isArray(data)) throw new Error('bad_response');
        var files = data.filter(function (f) { return f.type === 'file'; });
        writeCache(folder, files);
        render(el, files, type, folder);
      })
      .catch(function (err) {
        // graceful fallback: hide if no images, show empty state
        el.innerHTML = emptyState();
      });
  }

  /* ── intersection observer (lazy load) ───────────────── */

  function init() {
    var els = document.querySelectorAll('.auto-gallery');
    if (!els.length) return;

    if ('IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            loadFolder(entry.target);
            obs.unobserve(entry.target);
          }
        });
      }, { rootMargin: '200px' });

      els.forEach(function (el) { obs.observe(el); });
    } else {
      // fallback: load all immediately
      els.forEach(loadFolder);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
