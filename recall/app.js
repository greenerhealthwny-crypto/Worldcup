/* Recall Radar: shared code for the Recalls, Crop News and In Season tabs. No build step. */
(function () {
  'use strict';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var $ = function (s, el) { return (el || document).querySelector(s); };

  /* ---------- visit counter (GoatCounter: free, no cookies, no personal data)
     Set this to your GoatCounter code (the "recall-radar" part of recall-radar.goatcounter.com).
     Left empty, nothing is loaded or counted. Page views are counted automatically; clicks on
     anything with a data-track="name" attribute are counted as events. GoatCounter ignores
     visits from localhost, so testing on your own computer doesn't add to the numbers. */
  var GOATCOUNTER_CODE = '';
  function track(name, title) {
    // Counting is best-effort: a failure here must never affect the page.
    try {
      if (window.goatcounter && typeof window.goatcounter.count === 'function') {
        window.goatcounter.count({ path: name, title: title || name, event: true });
      }
    } catch (e) { /* ignore */ }
  }
  if (/^[a-z0-9-]{2,50}$/.test(GOATCOUNTER_CODE)) {
    var gc = document.createElement('script');
    gc.async = true;
    gc.src = 'https://gc.zgo.at/count.js';
    gc.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count');
    // Ad blockers often block GoatCounter; if the script can't load, just skip counting.
    gc.onerror = function () { if (gc.parentNode) gc.parentNode.removeChild(gc); };
    try { document.head.appendChild(gc); } catch (e) { /* counting is optional */ }
    // One listener for the whole page, so cards drawn after load are counted too.
    document.addEventListener('click', function (e) {
      var el = e.target.closest && e.target.closest('[data-track]');
      if (el) track(el.getAttribute('data-track'), (el.textContent || '').trim().slice(0, 100));
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : '#'; }
  function store(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
    return null;
  }
  function getJSON(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
      return r.json();
    });
  }
  function fmtDate(iso) {
    if (!iso) return 'date unknown';
    var p = iso.split('-');
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }
  function ago(iso) {
    if (!iso) return 'never';
    var h = Math.round((Date.now() - Date.parse(iso)) / 36e5);
    if (h < 1) return 'less than an hour ago';
    if (h < 48) return h + ' hour' + (h === 1 ? '' : 's') + ' ago';
    return Math.round(h / 24) + ' days ago';
  }
  function sourceStatus(sources, updated) {
    var bits = (sources || []).map(function (s) {
      return s.ok ? '<b class="ok">✓</b> ' + esc(s.name) + ' (' + s.count + ')'
                  : '<b class="bad">✗</b> ' + esc(s.name) + ' <span title="' + esc(s.error || '') + '">(not reachable on the last run, older items kept)</span>';
    });
    return 'Updated ' + esc(ago(updated)) + '. ' + bits.join(' · ');
  }

  /* ---------- classification, shared with tools/fetch_feeds.py through data/knowledge.json */
  function Classifier(k) {
    this.k = k;
    this.hz = k.hazards.map(function (h) { return [h.key, new RegExp(h.match, 'i')]; });
    this.fd = k.foods.map(function (f) { return [f.key, new RegExp(f.match, 'i')]; });
    this.hazardByKey = {}; k.hazards.forEach(function (h) { this.hazardByKey[h.key] = h; }, this);
    this.foodByKey = {}; k.foods.forEach(function (f) { this.foodByKey[f.key] = f; }, this);
  }
  Classifier.prototype.tag = function (r) {
    var reason = r.reason || '';
    var keys = this.hz.filter(function (x) { return x[0] !== 'other' && x[1].test(reason); }).map(function (x) { return x[0]; });
    r.hazards = keys.length ? keys : ['other'];
    r.hazard = r.hazards[0];
    var text = (r.product || '') + ' ' + (r.title || '');
    var f = this.fd.filter(function (x) { return x[1].test(text); })[0];
    r.food = f ? f[0] : null;
    return r;
  };

  /* ---------- seasons */
  function stem(w) { return w.toLowerCase().replace(/[^a-z]/g, '').replace(/(es|s)$/, ''); }
  function words(s) { return s.split(/\s+/).map(stem).filter(Boolean); }
  function seasonIndex(seasons) {
    // Each crop name splits into parts ("Collards and kale" -> collards | kale); a part matches when all its words appear.
    return seasons.crops.map(function (c) {
      return { crop: c, parts: c.crop.split(/\s+and\s+/i).map(words) };
    });
  }
  function cropMonths(c, state, region) {
    if (c.only && c.only.indexOf(state) < 0) return [];
    return c.months[region] || [];
  }
  function inSeason(idx, text, state, region, month) {
    // Seeds, butters, oils and dried forms are shelf products, not this month's harvest.
    if (/seed|butter|oil|dried|flake|powder|milk|tofu|tempeh|note on/i.test(text)) return false;
    var ws = words(text);
    return idx.some(function (e) {
      return cropMonths(e.crop, state, region).indexOf(month) >= 0 &&
        e.parts.some(function (p) { return p.every(function (w) { return ws.indexOf(w) >= 0; }); });
    });
  }
  function stateSelect(el, seasons, current) {
    el.innerHTML = seasons.states.map(function (s) {
      return '<option value="' + s.code + '"' + (s.code === current ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
  }
  function regionOf(seasons, code) {
    var s = seasons.states.filter(function (x) { return x.code === code; })[0];
    return s ? s.region : null;
  }

  /* ================================================================ Recalls tab */
  function recallsPage() {
    var out = $('#list'), statusEl = $('#status'), obEl = $('#outbreaks');
    var state = store('fw-state') || 'NY', month = new Date().getMonth() + 1;
    var filters = { q: '', source: 'all', group: 'all', mine: store('fw-mine') === '1' };
    var shown = 25, clf, seasons, sidx, data;

    var GROUPS = {
      all: { label: 'All', keys: null },
      germs: { label: 'Germs and viruses', keys: ['listeria', 'salmonella', 'ecoli', 'botulism', 'cronobacter', 'hepatitis_a', 'norovirus', 'cyclospora', 'vibrio', 'staph', 'bacillus', 'campylobacter', 'insanitary'] },
      allergens: { label: 'Allergens', keys: ['allergen', 'color_additive'] },
      chemical: { label: 'Chemicals and metals', keys: ['heavy_metal', 'mycotoxin', 'unapproved'] },
      physical: { label: 'Foreign objects', keys: ['foreign_material'] },
      label: { label: 'Labels and other', keys: ['labeling', 'other'] }
    };

    Promise.all([getJSON('data/knowledge.json'), getJSON('data/seasons.json'), getJSON('data/recalls.json')])
      .then(function (r) {
        clf = new Classifier(r[0]); seasons = r[1]; sidx = seasonIndex(seasons); data = r[2];
        data.recalls.forEach(function (x) { if (!x.hazard) clf.tag(x); });
        stateSelect($('#state'), seasons, state);
        $('#mine').checked = filters.mine;
        $('#groups').innerHTML = Object.keys(GROUPS).map(function (k) {
          return '<button data-g="' + k + '"' + (k === 'all' ? ' class="on"' : '') + '>' + esc(GROUPS[k].label) + '</button>';
        }).join('');
        bind(); renderOutbreaks(); render();
        // The data refreshes every 12 hours. If it's older than 14, say so and ask FDA directly.
        var age = (Date.now() - Date.parse(data.updated)) / 36e5;
        if (!(age < 14)) {
          var st = $('#stale'); st.hidden = false;
          st.textContent = 'The saved recall list was last refreshed ' + ago(data.updated) + ', which is later than the usual 12-hour schedule. Checking FDA directly for newer recalls now.';
          liveCheck.call($('#live'));
        }
      })
      .catch(function (e) { out.innerHTML = '<div class="card err">Could not load recall data: ' + esc(e.message) + '</div>'; });

    function bind() {
      $('#q').oninput = function () { filters.q = this.value.trim().toLowerCase(); shown = 25; render(); };
      $('#source').onchange = function () { filters.source = this.value; shown = 25; render(); };
      $('#state').onchange = function () { state = this.value; store('fw-state', state); render(); };
      $('#mine').onchange = function () { filters.mine = this.checked; store('fw-mine', this.checked ? '1' : '0'); shown = 25; render(); };
      $('#groups').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        filters.group = b.dataset.g;
        this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); });
        shown = 25; render();
      };
      $('#live').onclick = liveCheck;
      out.onclick = function (e) { if (e.target.id === 'more') { shown += 25; render(); } };
    }

    function matches(r) {
      if (filters.source !== 'all' && r.source !== filters.source) return false;
      var g = GROUPS[filters.group].keys;
      if (g && g.indexOf(r.hazard) < 0) return false;
      if (filters.mine && !(r.states || []).some(function (s) { return s === 'ALL' || s === state; })) return false;
      if (filters.q) {
        var hay = (r.title + ' ' + r.product + ' ' + r.reason + ' ' + (r.firm || '')).toLowerCase();
        if (hay.indexOf(filters.q) < 0) return false;
      }
      return true;
    }

    function render() {
      statusEl.innerHTML = sourceStatus(data.sources, data.updated);
      renderStats();
      var list = data.recalls.filter(matches);
      var region = regionOf(seasons, state);
      var html = '<p class="mute">' + list.length + ' recall' + (list.length === 1 ? '' : 's') + ' published in the last 120 days' +
        (filters.mine ? ' that list ' + esc($('#state').selectedOptions[0].text) + ' or nationwide distribution' : '') + '.</p>';
      html += list.slice(0, shown).map(function (r) { return card(r, region); }).join('');
      if (list.length > shown) html += '<div class="row"><button class="btn ghost" id="more">Show 25 more</button></div>';
      if (!list.length) html += '<div class="card mute">No recalls match these filters.</div>';
      out.innerHTML = html;
    }

    function card(r, region) {
      var h = clf.hazardByKey[r.hazard] || clf.hazardByKey.other;
      var f = r.food ? clf.foodByKey[r.food] : null;
      var also = r.hazards.slice(1).filter(function (k) { return k !== 'other' && k !== 'labeling'; }).map(function (k) { return clf.hazardByKey[k].name; });
      var s = '<article class="card recall">' +
        '<div class="meta"><span class="tag ' + esc(h.severity) + '">' + esc(h.name) + '</span>' +
        '<span>' + esc(r.source) + (r.classification ? ' · ' + esc(r.classification) : '') + '</span>' +
        '<span>' + (r.reported ? 'Published ' + esc(fmtDate(r.reported)) : esc(fmtDate(r.date))) + '</span>' + (r.live ? '<span class="tag">live</span>' : '') + '</div>' +
        '<h2>' + esc(r.title || r.product) + '</h2>' +
        (r.firm ? '<div class="mute">' + esc(r.firm) + '</div>' : '') +
        '<p class="reason"><strong>Why:</strong> ' + esc(r.reason.length > 260 ? r.reason.slice(0, 260) + '…' : r.reason) + '</p>' +
        (r.distribution ? '<div class="mute">Where: ' + esc(r.distribution) + '</div>' : '');
      s += '<details><summary data-track="open-biology">What it does to the body</summary><dl>' +
        '<dt>' + esc(h.type) + '</dt><dd>' + esc(h.biology) + '</dd>' +
        '<dt>Symptoms</dt><dd>' + esc(h.symptoms) + '</dd>' +
        '<dt>When symptoms start</dt><dd>' + esc(h.onset) + '</dd>' +
        '<dt>Most at risk</dt><dd>' + esc(h.at_risk) + '</dd>' +
        '<dt>What to do</dt><dd>' + esc(h.action) + '</dd>' +
        (also.length ? '<dt>Also named in this notice</dt><dd>' + esc(also.join(', ')) + '</dd>' : '') +
        '</dl></details>';
      if (f) {
        s += '<details><summary data-track="open-swaps">Swap it for: crops with the same nutrients</summary>' +
          '<p class="mute" style="margin:.5rem 0 0">' + esc(f.label) + ' supply ' + esc(f.nutrients.join(', ')) +
          '. Pick a different brand or lot of anything on the recall, and wash, peel or cook produce as usual.</p><ul class="subs">' +
          f.substitutes.map(function (x) {
            var now = region && inSeason(sidx, x.crop, state, region, month);
            return '<li><strong>' + esc(x.crop) + '</strong>' + (now ? '<span class="now">● in season in your state now</span>' : '') +
              '<br><span class="mute">' + esc(x.why) + '</span></li>';
          }).join('') + '</ul></details>';
      }
      s += '<div class="row"><a class="btn ghost" data-track="official-notice-' + esc(r.source.toLowerCase()) + '" href="' + esc(safeUrl(r.url)) + '" target="_blank" rel="noopener">Official notice</a></div></article>';
      return s;
    }

    // Recall stats for the last 7 and 30 days, recalculated whenever data or the state changes.
    function renderStats() {
      var day = 864e5, now = Date.now();
      var within = function (r, d) { var w = r.reported || r.date; return w && now - Date.parse(w) <= d * day; };
      var all = data.recalls, d30 = all.filter(function (r) { return within(r, 30); });
      var mine = d30.filter(function (r) { return (r.states || []).some(function (s) { return s === 'ALL' || s === state; }); });
      var class1 = d30.filter(function (r) { return r.classification === 'Class I'; });
      var counts = {};
      d30.forEach(function (r) { counts[r.hazard] = (counts[r.hazard] || 0) + 1; });
      var top = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 5);
      var max = top.length ? counts[top[0]] : 1;
      var stName = $('#state').selectedOptions[0] ? $('#state').selectedOptions[0].text : state;
      var tile = function (n, label) { return '<div class="stat"><b>' + n + '</b><span>' + esc(label) + '</span></div>'; };
      $('#stats').innerHTML = '<div class="stats">' +
        tile(all.filter(function (r) { return within(r, 7); }).length, 'recalls, last 7 days') +
        tile(d30.length, 'recalls, last 30 days') +
        tile(class1.length, 'Class I (most serious), 30 days') +
        tile(mine.length, 'sold in ' + stName + ' or nationwide, 30 days') +
        '</div><h3 class="sec">Top reasons, last 30 days</h3>' +
        (top.length ? top.map(function (k) {
          return '<div class="hbar"><span>' + esc(clf.hazardByKey[k].name) + '</span><i style="width:' + Math.max(4, Math.round(counts[k] / max * 100)) + '%"></i><em>' + counts[k] + '</em></div>';
        }).join('') : '<p class="mute">No recalls in the last 30 days.</p>');
    }

    function renderOutbreaks() {
      var ob = data.outbreaks || [];
      if (!ob.length) { obEl.hidden = true; return; }
      obEl.innerHTML = '<h3>Active CDC outbreak investigations</h3>' + ob.map(function (o) {
        return '<a data-track="cdc-outbreak" href="' + esc(safeUrl(o.url)) + '" target="_blank" rel="noopener">' + esc(o.title) + '</a>';
      }).join('');
    }

    function liveCheck() {
      var btn = this; btn.disabled = true; btn.textContent = 'Checking FDA…';
      var d = new Date(Date.now() - 30 * 864e5), ymd = function (x) { return x.toISOString().slice(0, 10).replace(/-/g, ''); };
      var url = 'https://api.fda.gov/food/enforcement.json?search=report_date:[' + ymd(d) + '+TO+' + ymd(new Date()) + ']&sort=report_date:desc&limit=100';
      fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function (j) {
          var have = {}; data.recalls.forEach(function (x) { have[x.id] = 1; });
          var added = 0;
          (j.results || []).forEach(function (x) {
            var id = 'fda-' + (x.recall_number || x.event_id);
            if (have[id]) return;
            var p = (x.product_description || '').replace(/\s+/g, ' ').trim();
            var d8 = x.recall_initiation_date || x.report_date || '';
            data.recalls.unshift(clf.tag({
              id: id, source: 'FDA', live: true, title: p.split(/[.;]/)[0].slice(0, 110), product: p,
              reason: x.reason_for_recall || '', firm: x.recalling_firm, classification: x.classification, status: x.status,
              distribution: (x.distribution_pattern || '').slice(0, 300), states: liveStates(x.distribution_pattern || ''),
              date: d8 ? d8.slice(0, 4) + '-' + d8.slice(4, 6) + '-' + d8.slice(6, 8) : null,
              reported: x.report_date ? x.report_date.slice(0, 4) + '-' + x.report_date.slice(4, 6) + '-' + x.report_date.slice(6, 8) : null,
              url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts'
            }));
            added++;
          });
          data.recalls.sort(function (a, b) { return (b.reported || b.date || '').localeCompare(a.reported || a.date || ''); });
          btn.textContent = added ? added + ' new from FDA' : 'Up to date with FDA';
          render();
        })
        .catch(function (e) { btn.textContent = 'FDA check failed (' + e.message + ')'; btn.disabled = false; });
    }
    function liveStates(t) {
      if (/nationwide|nation-wide|all states|throughout the (u\.?s|united states)/i.test(t)) return ['ALL'];
      return seasons.states.filter(function (s) { return new RegExp('\\b(' + s.name + '|' + s.code + ')\\b').test(t); }).map(function (s) { return s.code; });
    }
  }

  /* ================================================================ Crop News tab */
  function newsPage() {
    var out = $('#list'), topic = 'all', data;
    var LABEL = { food_safety: 'Food safety', shortage: 'Shortage', crop_issue: 'Crop production' };
    getJSON('data/news.json').then(function (d) {
      data = d; $('#status').innerHTML = sourceStatus(d.sources, d.updated); render();
      $('#topics').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        topic = b.dataset.t; this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); render();
      };
    }).catch(function (e) { out.innerHTML = '<div class="card err">Could not load news: ' + esc(e.message) + '</div>'; });
    function render() {
      var list = data.articles.filter(function (a) { return topic === 'all' || a.topics.indexOf(topic) >= 0; });
      out.innerHTML = (list.length ? '' : '<div class="card mute">No articles on this topic right now.</div>') + list.map(function (a) {
        return '<article class="card article"><div class="meta">' + a.topics.map(function (t) { return '<span class="tag">' + esc(LABEL[t] || t) + '</span>'; }).join('') +
          '<span>' + esc(fmtDate(a.date)) + '</span><span>FreshPlaza</span></div>' +
          '<h2><a data-track="freshplaza-article" href="' + esc(safeUrl(a.link)) + '" target="_blank" rel="noopener">' + esc(a.title) + '</a></h2>' +
          '<p class="mute">' + esc(a.summary) + '</p></article>';
      }).join('');
    }
  }

  /* ================================================================ In Season tab */
  function seasonPage() {
    var state = store('fw-state') || 'NY', month = new Date().getMonth() + 1, type = 'all', seasons;
    getJSON('data/seasons.json').then(function (s) {
      seasons = s;
      stateSelect($('#state'), s, state);
      $('#month').innerHTML = MONTHS_LONG.map(function (m, i) { return '<option value="' + (i + 1) + '"' + (i + 1 === month ? ' selected' : '') + '>' + m + '</option>'; }).join('');
      $('#state').onchange = function () { state = this.value; store('fw-state', state); render(); };
      $('#month').onchange = function () { month = +this.value; render(); };
      $('#types').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        type = b.dataset.t; this.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); render();
      };
      render();
    }).catch(function (e) { $('#list').innerHTML = '<div class="card err">Could not load season data: ' + esc(e.message) + '</div>'; });

    function render() {
      var region = regionOf(seasons, state), st = seasons.states.filter(function (x) { return x.code === state; })[0];
      var next = month % 12 + 1, prev = (month + 10) % 12 + 1;
      var crops = seasons.crops.filter(function (c) { return type === 'all' || c.type === type; });
      var now = [], soon = [], ending = [];
      crops.forEach(function (c) {
        var m = cropMonths(c, state, region);
        if (m.indexOf(month) >= 0) { now.push(c); if (m.indexOf(next) < 0) ending.push(c); }
        else if (m.indexOf(next) >= 0) soon.push(c);
      });
      function tile(c, note) {
        var m = cropMonths(c, state, region);
        var bar = MONTHS.map(function (x, i) { return '<i class="' + (m.indexOf(i + 1) >= 0 ? 'on' : '') + (i + 1 === month ? ' cur' : '') + '" title="' + x + '"></i>'; }).join('');
        return '<div class="crop"><b>' + esc(c.crop) + '</b><span class="mute">Rich in ' + esc(c.rich_in) + '</span>' +
          (note ? '<div class="mute"><em>' + esc(note) + '</em></div>' : '') + '<div class="bar" aria-label="Harvest months">' + bar + '</div></div>';
      }
      var h = '<div class="card"><h2 style="margin:0">' + esc(st.name) + ' in ' + MONTHS_LONG[month - 1] + '</h2>' +
        '<p class="mute">' + esc(seasons.regions[region]) + '. ' + now.length + ' crop' + (now.length === 1 ? '' : 's') + ' being harvested.</p>';
      h += '<h3 class="sec">Harvesting now</h3>' + (now.length ? '<div class="grid">' + now.map(function (c) {
        return tile(c, ending.indexOf(c) >= 0 ? 'Last month of the season' : '');
      }).join('') + '</div>' : '<p class="mute">Little is harvested in the field this month. Look for storage crops (apples, potatoes, onions, squash), greenhouse greens and maple products at winter markets.</p>');
      if (soon.length) h += '<h3 class="sec">Starting in ' + MONTHS_LONG[next - 1] + '</h3><div class="grid">' + soon.map(function (c) { return tile(c); }).join('') + '</div>';
      h += '<p class="legend">Bars show Jan to Dec; green is harvest time and the outlined box is the month you picked. Windows are typical for the region and shift with weather, variety and greenhouses. Last month: ' + MONTHS_LONG[prev - 1] + '.</p>';
      h += '<div class="row"><a class="btn ghost" data-track="state-guide-' + esc(state.toLowerCase()) + '" href="' + esc(safeUrl(st.guide)) + '" target="_blank" rel="noopener">' + esc(st.name) + ' farm and agriculture guide</a></div></div>';
      $('#list').innerHTML = h;
    }
  }

  var page = document.body.dataset.page;
  if (page === 'recalls') recallsPage();
  else if (page === 'news') newsPage();
  else if (page === 'season') seasonPage();
})();
