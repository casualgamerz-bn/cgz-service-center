/**
 * CGZ Top 5 Games — real-time via RAWG API
 * Docs: https://rawg.io/apidocs  (free key — 20,000 req/month)
 * Falls back to curated static list when no API key is configured.
 */
(function () {
  var CACHE_KEY  = 'cgz_top_games_v6'; // bumped — added year badge with colour coding
  var CACHE_TTL  = 60 * 60 * 1000; // 1 hour
  var SECTION    = document.getElementById('top-games-section');
  var GRID       = document.getElementById('top-games-grid');
  var TABS_EL    = document.getElementById('top-games-tabs');

  if (!SECTION || !GRID) return;

  /* ── RAWG platform IDs ── */
  var PLATFORMS = {
    pc:      '4',                   // PC (Windows)
    console: '187,186,18,1,7,8'     // PS5, Xbox Series, PS4, Xbox One, Switch, PS3
  };

  /* ── Curated fallback data (shown when no API key is set) ── */
  var STEAM = 'https://cdn.akamai.steamstatic.com/steam/apps/';
  // Static fallback — shown when no RAWG API key is set.
  // Add your RAWG key to content.json → home.rawg_api_key to get live 2025/2026 data.
  var STATIC = {
    pc: [
      { name: 'Split Fiction',          score: 93, genre: 'Co-op',      year: 2025, img: STEAM + '2001120/header.jpg' },
      { name: 'Monster Hunter Wilds',   score: 90, genre: 'Action RPG', year: 2025, img: STEAM + '2246340/header.jpg' },
      { name: 'Metaphor: ReFantazio',   score: 94, genre: 'RPG',        year: 2024, img: STEAM + '2683460/header.jpg' },
      { name: 'Baldur\'s Gate 3',       score: 96, genre: 'RPG',        year: 2023, img: STEAM + '1086940/header.jpg' },
      { name: 'Black Myth: Wukong',     score: 82, genre: 'Action RPG', year: 2024, img: STEAM + '2358720/header.jpg' }
    ],
    console: [
      { name: 'Death Stranding 2',      score: 87, genre: 'Action',     year: 2025, img: STEAM + '2369850/header.jpg' },
      { name: 'Astro Bot',              score: 94, genre: 'Platformer', year: 2024, img: STEAM + '2906270/header.jpg' },
      { name: 'Metaphor: ReFantazio',   score: 94, genre: 'RPG',        year: 2024, img: STEAM + '2683460/header.jpg' },
      { name: 'God of War Ragnarök',    score: 94, genre: 'Action',     year: 2022, img: STEAM + '2322010/header.jpg' },
      { name: 'Ghost of Tsushima',      score: 91, genre: 'Action',     year: 2024, img: STEAM + '2215430/header.jpg' }
    ]
  };

  /* ── State ── */
  var currentTab = 'all';
  var liveData   = null; // { pc: [], console: [], fetchedAt: timestamp }

  /* ── Score colour ── */
  function scoreColor(s) {
    if (s >= 90) return '#00f5ff';
    if (s >= 75) return '#a8ff78';
    return '#ffb347';
  }

  /* ── Year badge colour (matches new-games.js) ── */
  function yearColor(y) {
    var n = parseInt(y, 10);
    if (n >= 2026) return '#ffcc00'; // gold  — 2026
    if (n >= 2025) return '#ff0080'; // pink  — 2025
    if (n >= 2024) return '#00f5ff'; // cyan  — 2024
    return '#a8ff78';                // green — older
  }

  /* ── Shared lightbox (works on all devices incl. touch) ── */
  if (!window._cgzLightbox) {
    window._cgzLightbox = function openLightbox(src, title) {
      var existing = document.getElementById('cgz-lb');
      if (existing) existing.remove();

      // lock body scroll
      document.body.style.overflow = 'hidden';

      // inject keyframe + base styles once
      if (!document.getElementById('cgz-lb-style')) {
        var s = document.createElement('style');
        s.id = 'cgz-lb-style';
        s.textContent =
          '@keyframes cgzFadeIn{from{opacity:0;transform:scale(0.96)}to{opacity:1;transform:scale(1)}}' +
          '#cgz-lb{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;' +
          'background:rgba(0,0,0,0.88);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);' +
          'cursor:zoom-out;animation:cgzFadeIn 0.2s ease;padding:1rem;box-sizing:border-box;' +
          'touch-action:manipulation;-webkit-tap-highlight-color:transparent;}' +
          '#cgz-lb .cgz-lb-inner{position:relative;max-width:min(94vw,900px);width:100%;' +
          'animation:cgzFadeIn 0.22s ease;}' +
          '#cgz-lb img{width:100%;max-height:82vh;object-fit:contain;border-radius:14px;' +
          'box-shadow:0 12px 70px rgba(0,0,0,0.75);display:block;}' +
          '#cgz-lb .cgz-lb-title{text-align:center;margin-top:0.7rem;font-size:0.9rem;' +
          'color:rgba(255,255,255,0.8);font-weight:600;}' +
          '#cgz-lb .cgz-lb-close{position:absolute;top:-16px;right:-16px;width:36px;height:36px;' +
          'border-radius:50%;border:2px solid rgba(255,255,255,0.3);background:rgba(0,0,0,0.5);' +
          'color:#fff;font-size:1rem;cursor:pointer;display:flex;align-items:center;justify-content:center;' +
          'touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background 0.2s;}' +
          '#cgz-lb .cgz-lb-close:hover,#cgz-lb .cgz-lb-close:active{background:rgba(255,0,80,0.6);}';
        document.head.appendChild(s);
      }

      var lb = document.createElement('div');
      lb.id = 'cgz-lb';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('tabindex', '-1');
      lb.innerHTML =
        '<div class="cgz-lb-inner" onclick="event.stopPropagation()">' +
          '<img src="' + src + '" alt="' + title + '" />' +
          '<div class="cgz-lb-title">' + title + '</div>' +
          '<button class="cgz-lb-close" aria-label="Close">✕</button>' +
        '</div>';

      function close() {
        lb.remove();
        document.body.style.overflow = '';
      }
      lb.addEventListener('click', close);
      lb.querySelector('.cgz-lb-close').addEventListener('click', function(e) { e.stopPropagation(); close(); });
      lb.addEventListener('keydown', function(e) { if (e.key === 'Escape') close(); });
      // swipe down to close on touch
      var touchY = 0;
      lb.addEventListener('touchstart', function(e) { touchY = e.touches[0].clientY; }, { passive: true });
      lb.addEventListener('touchend', function(e) {
        if (e.changedTouches[0].clientY - touchY > 60) close();
      }, { passive: true });

      document.body.appendChild(lb);
      lb.focus();
    };
  }

  /* ── Render one game card ── */
  function gameCard(game, rank) {
    var score = game.metacritic || game.score || '—';
    var color = typeof score === 'number' ? scoreColor(score) : '#888';
    var img   = game.background_image || game.img || '';
    var name  = game.name || '';
    var genre = game.genre || (game.genres && game.genres[0] && game.genres[0].name) || '';
    var year  = game.released ? game.released.slice(0, 4) : (game.year || '');
    var ycol  = yearColor(year);
    var safeImg  = img.replace(/'/g, "\\'");
    var safeName = name.replace(/'/g, "\\'");

    return '<div style="display:flex;align-items:center;gap:1rem;padding:0.85rem 1rem;' +
           'background:var(--gradient-card);border:var(--border-glow);border-radius:14px;' +
           'margin-bottom:0.65rem;transition:transform 0.2s;" ' +
           'onmouseover="this.style.transform=\'translateX(4px)\'" ' +
           'onmouseout="this.style.transform=\'\'">' +
             '<div style="font-family:var(--font-display);font-size:1.3rem;font-weight:900;' +
             'color:var(--neon-cyan);min-width:28px;text-align:center;opacity:0.6;">' + rank + '</div>' +
             (img
               ? '<img src="' + img + '" alt="' + name + '" loading="lazy" title="Tap to enlarge" ' +
                 'onclick="window._cgzLightbox(\'' + safeImg + '\',\'' + safeName + '\')" ' +
                 'ontouchend="event.preventDefault();window._cgzLightbox(\'' + safeImg + '\',\'' + safeName + '\')" ' +
                 'style="width:110px;height:73px;object-fit:cover;border-radius:10px;flex-shrink:0;' +
                 'cursor:zoom-in;touch-action:manipulation;-webkit-tap-highlight-color:transparent;' +
                 'transition:transform 0.2s,box-shadow 0.2s;" ' +
                 'onmouseover="this.style.transform=\'scale(1.08)\';this.style.boxShadow=\'0 4px 20px rgba(0,245,255,0.35)\'" ' +
                 'onmouseout="this.style.transform=\'\';this.style.boxShadow=\'\'" />'
               : '<div style="width:110px;height:73px;border-radius:10px;flex-shrink:0;' +
                 'background:linear-gradient(135deg,rgba(0,245,255,0.15),rgba(255,0,128,0.15));' +
                 'display:flex;align-items:center;justify-content:center;font-size:1.5rem;">🎮</div>') +
             '<div style="flex:1;min-width:0;">' +
               '<div style="font-weight:700;font-size:0.88rem;white-space:nowrap;overflow:hidden;' +
               'text-overflow:ellipsis;color:var(--text-primary);">' + name + '</div>' +
               '<div style="font-size:0.72rem;color:var(--text-secondary);">' +
               (genre || '') + '</div>' +
             '</div>' +
             '<div style="display:flex;flex-direction:column;align-items:center;gap:0.3rem;flex-shrink:0;">' +
               '<div style="font-family:var(--font-display);font-size:1rem;font-weight:900;' +
               'color:' + color + ';text-align:center;">' +
                 score + '<div style="font-size:0.55rem;font-weight:400;color:var(--text-secondary);' +
                 'letter-spacing:0.05em;">SCORE</div>' +
               '</div>' +
               (year
                 ? '<div style="font-family:var(--font-display);font-size:0.78rem;font-weight:700;' +
                   'color:' + ycol + ';text-align:center;">' +
                     year + '<div style="font-size:0.5rem;font-weight:400;color:var(--text-secondary);' +
                     'letter-spacing:0.05em;">YEAR</div>' +
                   '</div>'
                 : '') +
             '</div>' +
           '</div>';
  }

  /* ── Render two-column layout ── */
  function renderGrid(data) {
    var pc      = (data && data.pc)      || [];
    var console_ = (data && data.console) || [];
    var showPc  = currentTab === 'all' || currentTab === 'pc';
    var showCon = currentTab === 'all' || currentTab === 'console';

    var pcHtml  = '';
    var conHtml = '';

    if (showPc && pc.length) {
      pcHtml = '<div style="flex:1;min-width:280px;">' +
               '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:1rem;">' +
               '<span style="font-size:1.1rem;">🖥️</span>' +
               '<span style="font-family:var(--font-display);font-weight:700;color:var(--neon-cyan);' +
               'letter-spacing:0.05em;font-size:0.85rem;">PC</span></div>';
      pc.forEach(function(g, i) { pcHtml += gameCard(g, i + 1); });
      pcHtml += '</div>';
    }

    if (showCon && console_.length) {
      conHtml = '<div style="flex:1;min-width:280px;">' +
                '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:1rem;">' +
                '<span style="font-size:1.1rem;">🕹️</span>' +
                '<span style="font-family:var(--font-display);font-weight:700;color:var(--neon-pink);' +
                'letter-spacing:0.05em;font-size:0.85rem;">CONSOLE</span></div>';
      console_.forEach(function(g, i) { conHtml += gameCard(g, i + 1); });
      conHtml += '</div>';
    }

    GRID.innerHTML = '<div style="display:flex;gap:2rem;flex-wrap:wrap;align-items:flex-start;">' +
                     pcHtml + conHtml + '</div>';
  }

  /* ── Tab buttons ── */
  function renderTabs(isLive) {
    var tabs = [
      { id: 'all',     label: '🎯 All' },
      { id: 'pc',      label: '🖥️ PC' },
      { id: 'console', label: '🕹️ Console' }
    ];
    var html = '';
    tabs.forEach(function(t) {
      var active = t.id === currentTab;
      html += '<button onclick="window._cgzGameTab(\'' + t.id + '\')" style="' +
              'padding:0.45rem 1rem;border-radius:50px;border:1px solid ' +
              (active ? 'var(--neon-cyan)' : 'rgba(0,245,255,0.2)') + ';' +
              'background:' + (active ? 'rgba(0,245,255,0.12)' : 'transparent') + ';' +
              'color:' + (active ? 'var(--neon-cyan)' : 'var(--text-secondary)') + ';' +
              'cursor:pointer;font-size:0.82rem;font-family:inherit;transition:all 0.2s;">' +
              t.label + '</button>';
    });
    if (isLive) {
      var d = new Date();
      html += '<span style="font-size:0.72rem;color:var(--text-secondary);align-self:center;' +
              'margin-left:0.5rem;">🔴 Live · ' + d.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) + '</span>';
    } else {
      html += '<span style="font-size:0.72rem;color:var(--text-secondary);align-self:center;' +
              'margin-left:0.5rem;">📋 Curated picks</span>';
    }
    TABS_EL.innerHTML = html;
  }

  /* ── Tab switch handler ── */
  window._cgzGameTab = function(tab) {
    currentTab = tab;
    renderTabs(!!liveData);
    renderGrid(liveData || STATIC);
  };

  /* ── Fetch from RAWG ── */
  function fetchRAWG(apiKey) {
    // Check sessionStorage cache first
    try {
      var cached = sessionStorage.getItem(CACHE_KEY);
      if (cached) {
        var obj = JSON.parse(cached);
        if (Date.now() - obj.fetchedAt < CACHE_TTL) {
          liveData = obj;
          renderTabs(true);
          renderGrid(liveData);
          return;
        }
      }
    } catch (e) {}

    // Restrict to 2023-01-01 through today so we only show recent top games
    var todayStr = new Date().toISOString().slice(0, 10);
    var base = 'https://api.rawg.io/api/games?key=' + apiKey +
               '&ordering=-metacritic&page_size=5&metacritic=70,100&dates=2023-01-01,' + todayStr;

    Promise.all([
      fetch(base + '&platforms=' + PLATFORMS.pc).then(function(r) { return r.json(); }),
      fetch(base + '&platforms=' + PLATFORMS.console).then(function(r) { return r.json(); })
    ]).then(function(results) {
      liveData = {
        pc:        results[0].results || [],
        console:   results[1].results || [],
        fetchedAt: Date.now()
      };
      try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(liveData)); } catch (e) {}
      renderTabs(true);
      renderGrid(liveData);
    }).catch(function() {
      // API failed — fall back to static
      renderTabs(false);
      renderGrid(STATIC);
    });
  }

  /* ── Init: wait for content.json to load ── */
  function init() {
    // Try to read the API key from window.cgzContent (set by content-loader.js)
    // content-loader.js fires a custom event when done
    function tryStart() {
      var key = window.cgzContent && window.cgzContent.home &&
                window.cgzContent.home.rawg_api_key;
      if (key && key.trim()) {
        fetchRAWG(key.trim());
      } else {
        renderTabs(false);
        renderGrid(STATIC);
      }
    }

    if (window.cgzContent) {
      tryStart();
    } else {
      // content-loader.js may not have stored to window yet — poll briefly
      var attempts = 0;
      var timer = setInterval(function() {
        attempts++;
        if (window.cgzContent) { clearInterval(timer); tryStart(); return; }
        if (attempts >= 10) {
          clearInterval(timer);
          renderTabs(false);
          renderGrid(STATIC);
        }
      }, 300);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
