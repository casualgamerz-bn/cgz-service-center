/**
 * CGZ Top 5 Triple-A Games — curated blockbusters from major studios.
 * Uses RAWG API when a key is configured, falls back to a hand-picked list.
 */
(function () {
  var CACHE_KEY = 'cgz_aaa_games_v1';
  var CACHE_TTL = 60 * 60 * 1000; // 1 hour
  var SECTION   = document.getElementById('aaa-games-section');
  var GRID      = document.getElementById('aaa-games-grid');
  var TABS_EL   = document.getElementById('aaa-games-tabs');

  if (!SECTION || !GRID) return;

  /* ── Major AAA publisher IDs on RAWG ── */
  var AAA_PUBLISHERS = [
    '2',    // Rockstar Games
    '3',    // Sony Interactive Entertainment
    '6',    // Electronic Arts
    '7',    // Ubisoft
    '11',   // Bethesda Softworks
    '308',  // id Software
    '354',  // CD Projekt Red
    '363',  // Square Enix
    '1328', // Insomniac Games
    '3498', // Santa Monica Studio
    '902',  // Activision Blizzard
    '5679', // Remedy Entertainment
  ].join(',');

  var PLATFORMS = {
    pc:      '4',
    console: '187,186,18,1'   // PS5, Xbox Series X/S, PS4, Xbox One
  };

  /* ── Curated AAA fallback (Steam CDN images where available) ── */
  var STEAM = 'https://cdn.akamai.steamstatic.com/steam/apps/';
  var STATIC = {
    pc: [
      { name: 'Doom: The Dark Ages',          score: 88, studio: 'id Software',    year: 2025, img: STEAM + '2922130/header.jpg' },
      { name: 'Assassin\'s Creed Shadows',    score: 76, studio: 'Ubisoft',        year: 2025, img: STEAM + '3001802/header.jpg' },
      { name: 'Alan Wake 2',                  score: 83, studio: 'Remedy',         year: 2023, img: STEAM + '2050650/header.jpg' },
      { name: 'Hogwarts Legacy',              score: 84, studio: 'WB Games',       year: 2023, img: STEAM + '990080/header.jpg'  },
      { name: 'Cyberpunk 2077',               score: 88, studio: 'CD Projekt Red', year: 2020, img: STEAM + '1091500/header.jpg' }
    ],
    console: [
      { name: 'GTA VI',                       score: 97, studio: 'Rockstar Games', year: 2025, img: '' },
      { name: 'Final Fantasy VII Rebirth',    score: 92, studio: 'Square Enix',    year: 2024, img: STEAM + '2777660/header.jpg' },
      { name: 'Marvel\'s Spider-Man 2',       score: 90, studio: 'Insomniac',      year: 2023, img: STEAM + '2420510/header.jpg' },
      { name: 'God of War Ragnarök',          score: 94, studio: 'Santa Monica',   year: 2022, img: STEAM + '2322010/header.jpg' },
      { name: 'Final Fantasy XVI',            score: 87, studio: 'Square Enix',    year: 2023, img: STEAM + '2515020/header.jpg' }
    ]
  };

  /* ── State ── */
  var currentTab = 'all';
  var liveData   = null;

  /* ── Colour helpers ── */
  function scoreColor(s) {
    if (s >= 90) return '#00f5ff';
    if (s >= 80) return '#a8ff78';
    return '#ffb347';
  }
  function yearColor(y) {
    var n = parseInt(y, 10);
    if (n >= 2026) return '#ffcc00';
    if (n >= 2025) return '#ff0080';
    if (n >= 2024) return '#00f5ff';
    return '#a8ff78';
  }

  /* ── One card ── */
  function gameCard(game, rank) {
    var score  = game.metacritic || game.score || '—';
    var scol   = typeof score === 'number' ? scoreColor(score) : '#888';
    var img    = game.background_image || game.img || '';
    var name   = game.name  || '';
    var studio = game.studio || (game.developers && game.developers[0] && game.developers[0].name) || '';
    var year   = game.released ? game.released.slice(0, 4) : (game.year || '');
    var ycol   = yearColor(year);
    var safeImg  = img.replace(/'/g, "\\'");
    var safeName = name.replace(/'/g, "\\'");

    return '<div style="display:flex;align-items:center;gap:1rem;padding:0.85rem 1rem;' +
           'background:var(--gradient-card);border:1px solid rgba(255,183,0,0.18);border-radius:14px;' +
           'margin-bottom:0.65rem;transition:transform 0.2s;" ' +
           'onmouseover="this.style.transform=\'translateX(4px)\'" ' +
           'onmouseout="this.style.transform=\'\'">' +
             /* rank */
             '<div style="font-family:var(--font-display);font-size:1.3rem;font-weight:900;' +
             'color:#ffb300;min-width:28px;text-align:center;opacity:0.7;">' + rank + '</div>' +
             /* thumbnail */
             (img
               ? '<img src="' + img + '" alt="' + name + '" loading="lazy" title="Tap to enlarge" ' +
                 'onerror="this.style.display=\'none\';this.nextSibling.style.display=\'flex\'" ' +
                 'onclick="window._cgzLightbox(\'' + safeImg + '\',\'' + safeName + '\')" ' +
                 'ontouchend="event.preventDefault();window._cgzLightbox(\'' + safeImg + '\',\'' + safeName + '\')" ' +
                 'style="width:110px;height:73px;object-fit:cover;border-radius:10px;flex-shrink:0;' +
                 'cursor:zoom-in;touch-action:manipulation;-webkit-tap-highlight-color:transparent;' +
                 'transition:transform 0.2s,box-shadow 0.2s;" ' +
                 'onmouseover="this.style.transform=\'scale(1.08)\';this.style.boxShadow=\'0 4px 20px rgba(255,183,0,0.4)\'" ' +
                 'onmouseout="this.style.transform=\'\';this.style.boxShadow=\'\'" />' +
                 /* hidden fallback shown on onerror */
                 '<div style="display:none;width:110px;height:73px;border-radius:10px;flex-shrink:0;' +
                 'background:linear-gradient(135deg,rgba(255,183,0,0.15),rgba(255,0,128,0.15));' +
                 'align-items:center;justify-content:center;font-size:1.5rem;">💎</div>'
               : '<div style="width:110px;height:73px;border-radius:10px;flex-shrink:0;' +
                 'background:linear-gradient(135deg,rgba(255,183,0,0.15),rgba(255,0,128,0.15));' +
                 'display:flex;align-items:center;justify-content:center;font-size:1.5rem;">💎</div>') +
             /* title + studio */
             '<div style="flex:1;min-width:0;">' +
               '<div style="font-weight:700;font-size:0.88rem;white-space:nowrap;overflow:hidden;' +
               'text-overflow:ellipsis;color:var(--text-primary);">' + name + '</div>' +
               (studio
                 ? '<div style="display:inline-block;margin-top:0.2rem;padding:0.1rem 0.5rem;' +
                   'border-radius:50px;font-size:0.65rem;font-weight:600;letter-spacing:0.04em;' +
                   'background:rgba(255,183,0,0.12);color:#ffb300;border:1px solid rgba(255,183,0,0.3);">' +
                   studio + '</div>'
                 : '') +
             '</div>' +
             /* score + year badges */
             '<div style="display:flex;flex-direction:column;align-items:center;gap:0.3rem;flex-shrink:0;">' +
               '<div style="font-family:var(--font-display);font-size:1rem;font-weight:900;' +
               'color:' + scol + ';text-align:center;">' +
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

  /* ── Grid layout ── */
  function renderGrid(data) {
    var pc       = (data && data.pc)      || [];
    var console_ = (data && data.console) || [];
    var showPc   = currentTab === 'all' || currentTab === 'pc';
    var showCon  = currentTab === 'all' || currentTab === 'console';

    var pcHtml = '', conHtml = '';
    if (showPc && pc.length) {
      pcHtml = '<div style="flex:1;min-width:280px;">' +
               '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:1rem;">' +
               '<span style="font-size:1.1rem;">🖥️</span>' +
               '<span style="font-family:var(--font-display);font-weight:700;color:#ffb300;' +
               'letter-spacing:0.05em;font-size:0.85rem;">PC</span></div>';
      pc.forEach(function(g, i) { pcHtml += gameCard(g, i + 1); });
      pcHtml += '</div>';
    }
    if (showCon && console_.length) {
      conHtml = '<div style="flex:1;min-width:280px;">' +
                '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:1rem;">' +
                '<span style="font-size:1.1rem;">🕹️</span>' +
                '<span style="font-family:var(--font-display);font-weight:700;color:#ffb300;' +
                'letter-spacing:0.05em;font-size:0.85rem;">CONSOLE</span></div>';
      console_.forEach(function(g, i) { conHtml += gameCard(g, i + 1); });
      conHtml += '</div>';
    }
    GRID.innerHTML = '<div style="display:flex;gap:2rem;flex-wrap:wrap;align-items:flex-start;">' +
                     pcHtml + conHtml + '</div>';
  }

  /* ── Tabs ── */
  function renderTabs(isLive) {
    var tabs = [
      { id: 'all',     label: '🎯 All' },
      { id: 'pc',      label: '🖥️ PC' },
      { id: 'console', label: '🕹️ Console' }
    ];
    var html = '';
    tabs.forEach(function(t) {
      var active = t.id === currentTab;
      html += '<button onclick="window._cgzAaaTab(\'' + t.id + '\')" style="' +
              'padding:0.45rem 1rem;border-radius:50px;border:1px solid ' +
              (active ? '#ffb300' : 'rgba(255,183,0,0.2)') + ';' +
              'background:' + (active ? 'rgba(255,183,0,0.12)' : 'transparent') + ';' +
              'color:' + (active ? '#ffb300' : 'var(--text-secondary)') + ';' +
              'cursor:pointer;font-size:0.82rem;font-family:inherit;transition:all 0.2s;' +
              'touch-action:manipulation;">' + t.label + '</button>';
    });
    var indicator = isLive
      ? '<span style="font-size:0.72rem;color:var(--text-secondary);align-self:center;margin-left:0.5rem;">🔴 Live</span>'
      : '<span style="font-size:0.72rem;color:var(--text-secondary);align-self:center;margin-left:0.5rem;">💎 Curated AAA</span>';
    TABS_EL.innerHTML = html + indicator;
  }

  window._cgzAaaTab = function(tab) {
    currentTab = tab;
    renderTabs(!!liveData);
    renderGrid(liveData || STATIC);
  };

  /* ── Fetch from RAWG (filtered by major AAA publishers) ── */
  function fetchRAWG(apiKey) {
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

    var todayStr = new Date().toISOString().slice(0, 10);
    var base = 'https://api.rawg.io/api/games?key=' + apiKey +
               '&ordering=-metacritic&page_size=5&metacritic=75,100' +
               '&dates=2022-01-01,' + todayStr +
               '&publishers=' + AAA_PUBLISHERS;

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
      renderTabs(false);
      renderGrid(STATIC);
    });
  }

  /* ── Init ── */
  function init() {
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
      var attempts = 0;
      var timer = setInterval(function() {
        attempts++;
        if (window.cgzContent) { clearInterval(timer); tryStart(); return; }
        if (attempts >= 10)    { clearInterval(timer); renderTabs(false); renderGrid(STATIC); }
      }, 300);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
