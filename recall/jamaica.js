/* Jamaica Prices and Seller Edge tabs. Data: data/jamaica.json (built by tools/jamaica_prices.py). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var KG_PER_LB = 0.45359237;
  var DEFAULT_FX = 158.29; // J$ per US$1, open.er-api.com, 6 Dec 2026. Editable on the page.
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; }
  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function jd(n) { return n == null ? '–' : 'J$' + Math.round(n).toLocaleString('en-US'); }
  function pct(n) { return n == null ? '–' : (n > 0 ? '+' : '') + Math.round(n) + '%'; }
  function fmtWeek(iso) { var d = new Date(iso + 'T12:00:00'); return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function cropName(c) { return c.name + (c.variety === 'Local' ? '' : ' (' + c.variety.toLowerCase() + ')'); }

  /* ---------- tooltip for anything with data-tip ---------- */
  var tip = document.createElement('div'); tip.className = 'tip'; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  document.addEventListener('mousemove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.display = 'none'; return; }
    tip.textContent = t.getAttribute('data-tip'); tip.style.display = 'block';
    var x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = x + 'px'; tip.style.top = (e.clientY + 16) + 'px';
  });

  /* ---------- data model ---------- */
  function Model(d) {
    this.d = d; this.W = d.weeks.length;
    // cell[w][parish][crop] = {low, high, most, supply, grade}
    var cell = d.weeks.map(function () { return d.parishes.map(function () { return {}; }); });
    d.prices.forEach(function (p) { cell[p[0]][p[1]][p[2]] = { low: p[3], high: p[4], most: p[5], supply: p[6], grade: p[7] }; });
    this.cell = cell;
  }
  Model.prototype.at = function (w, p, c) { return (this.cell[w] && this.cell[w][p] && this.cell[w][p][c]) || null; };
  Model.prototype.national = function (w, c) {
    var xs = [], sup = [];
    for (var p = 0; p < this.d.parishes.length; p++) { var v = this.at(w, p, c); if (v) { xs.push(v.most); if (v.supply) sup.push(v.supply); } }
    return { median: median(xs), n: xs.length, supply: sup.length ? sup.reduce(function (a, b) { return a + b; }, 0) / sup.length : null };
  };
  Model.prototype.extremes = function (w, c, exclude) {
    var lo = null, hi = null;
    for (var p = 0; p < this.d.parishes.length; p++) {
      if (p === exclude) continue;
      var v = this.at(w, p, c); if (!v) continue;
      if (!lo || v.most < lo.v.most) lo = { p: p, v: v };
      if (!hi || v.most > hi.v.most) hi = { p: p, v: v };
    }
    return { lo: lo, hi: hi };
  };
  function supplyWord(d, s) { return s ? d.supply_scale[Math.round(s) - 1] : 'unknown'; }

  function load() {
    return fetch('data/jamaica.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
    }).then(function (d) { return new Model(d); });
  }
  function fail(e) { $('#app').innerHTML = '<div class="card err">Could not load the Jamaica price data: ' + esc(e.message) + '</div>'; }
  function opts(list, cur) { return list.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(cur) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join(''); }

  /* change bar: diverging around 0, blue = cheaper, orange = dearer, value always labelled */
  function changeBar(ch, scale) {
    if (ch == null) return '<span class="mute">–</span>';
    var w = Math.min(50, Math.abs(ch) / scale * 50);
    var left = ch < 0 ? 50 - w : 50;
    return '<div class="bar2 ' + (ch < 0 ? 'down' : 'up') + '" data-tip="' + esc(pct(ch) + (ch < 0 ? ' cheaper' : ch > 0 ? ' dearer' : ' no change')) + '"><span class="axis" style="left:50%"></span><i style="left:' + left + '%;width:' + Math.max(w, ch === 0 ? 0 : 1.5) + '%"></i></div>';
  }

  /* ================================================================ Jamaica Prices */
  function pricesPage(m) {
    var d = m.d, last = m.W - 1, state = { week: last, base: 0, q: '', open: null };
    var weeks = d.weeks.map(function (w, i) { return [i, fmtWeek(w)]; });
    $('#controls').innerHTML =
      '<div class="controls3"><div><label class="f" for="wk">Week</label><select id="wk">' + opts(weeks, last) + '</select></div>' +
      '<div><label class="f" for="base">Compare with</label><select id="base">' + opts(weeks, 0) + '</select></div>' +
      '<div><label class="f" for="q">Find a crop</label><input type="search" id="q" placeholder="e.g. yam, pepper"></div></div>';
    $('#wk').onchange = function () { state.week = +this.value; render(); };
    $('#base').onchange = function () { state.base = +this.value; render(); };
    $('#q').oninput = function () { state.q = this.value.trim().toLowerCase(); render(); };
    $('#app').onclick = function (e) {
      var r = e.target.closest('tr[data-c]'); if (!r) return;
      state.open = state.open === +r.dataset.c ? null : +r.dataset.c; render();
    };
    $('#app').onkeydown = function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr[data-c]')) { e.preventDefault(); e.target.click(); } };
    render();

    function render() {
      var rows = d.crops.map(function (c, i) {
        var now = m.national(state.week, i), then = m.national(state.base, i);
        var ch = now.median != null && then.median != null && state.base !== state.week ? (now.median - then.median) / then.median * 100 : null;
        return { i: i, name: cropName(c), now: now, then: then, ch: ch };
      }).filter(function (r) { return r.now.n && (!state.q || r.name.toLowerCase().indexOf(state.q) >= 0); });
      rows.sort(function (a, b) { return (a.ch == null) - (b.ch == null) || (a.ch || 0) - (b.ch || 0) || a.name.localeCompare(b.name); });
      var withCh = rows.filter(function (r) { return r.ch != null; });
      var down = withCh.filter(function (r) { return r.ch < -0.5; }).length, up = withCh.filter(function (r) { return r.ch > 0.5; }).length;
      var scale = Math.max(20, Math.max.apply(null, withCh.map(function (r) { return Math.abs(r.ch); }).concat([0])));
      var h = '<div class="card"><div class="kpis">' +
        kpi('Crops priced', rows.length, fmtWeek(d.weeks[state.week])) +
        kpi('Got cheaper', down, 'since ' + fmtWeek(d.weeks[state.base])) +
        kpi('Got dearer', up, 'since ' + fmtWeek(d.weeks[state.base])) +
        kpi('Median change', withCh.length ? pct(median(withCh.map(function (r) { return r.ch; }))) : '–', 'across crops') + '</div>' +
        '<p class="mute" style="margin:.8rem 0 0">Median "most frequent" farmgate price across the parishes that reported each crop, in Jamaican dollars per kg. Tap a crop for every parish.</p>' +
        '<div class="legend"><span class="down"><i></i>cheaper</span><span class="up"><i></i>dearer</span></div>' +
        '<div class="tablewrap"><table class="data"><thead><tr><th>Crop</th><th class="n">' + esc(fmtWeek(d.weeks[state.week])) + '</th><th class="n">' + esc(fmtWeek(d.weeks[state.base])) + '</th><th class="n">Change</th><th class="barcell"></th><th class="n">Parishes</th><th>Supply</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        h += '<tr data-c="' + r.i + '" tabindex="0" style="cursor:pointer"><td>' + esc(r.name) + '</td><td class="n"><b>' + jd(r.now.median) + '</b></td><td class="n mute">' + jd(r.then.median) + '</td><td class="n">' + pct(r.ch) + '</td><td class="barcell">' + changeBar(r.ch, scale) + '</td><td class="n">' + r.now.n + '</td><td>' + esc(supplyWord(d, r.now.supply)) + '</td></tr>';
        if (state.open === r.i) h += '<tr><td colspan="7">' + detail(r.i) + '</td></tr>';
      });
      h += '</tbody></table></div></div>';
      if (!rows.length) h = '<div class="card mute">No crop matches.</div>';
      $('#app').innerHTML = h;
    }
    function detail(c) {
      var list = d.parishes.map(function (p, i) { return { p: p, v: m.at(state.week, i, c), prev: m.at(state.base, i, c) }; }).filter(function (x) { return x.v; });
      list.sort(function (a, b) { return a.v.most - b.v.most; });
      var h = '<table class="data"><thead><tr><th>Parish</th><th class="n">Low</th><th class="n">High</th><th class="n">Most frequent</th><th class="n">Was</th><th>Supply</th><th>Grade</th></tr></thead><tbody>';
      list.forEach(function (x, k) {
        h += '<tr><td>' + esc(x.p) + (k === 0 ? ' <span class="pill">cheapest</span>' : k === list.length - 1 && list.length > 1 ? ' <span class="pill">dearest</span>' : '') + '</td><td class="n">' + jd(x.v.low) + '</td><td class="n">' + jd(x.v.high) + '</td><td class="n"><b>' + jd(x.v.most) + '</b></td><td class="n mute">' + jd(x.prev && x.prev.most) + '</td><td>' + esc(supplyWord(d, x.v.supply)) + '</td><td>' + esc(x.v.grade ? d.grade_scale[x.v.grade - 1] : '–') + '</td></tr>';
      });
      return h + '</tbody></table>';
    }
  }
  function kpi(label, value, sub) { return '<div class="kpi"><small>' + esc(label) + '</small><b>' + esc(value) + '</b><span>' + esc(sub || '') + '</span></div>'; }

  /* ================================================================ Seller Edge */
  /* Score 0-100 per crop for a seller who sources in one parish and sells in a chosen market:
       margin      up to 50 pts  (sell - buy - transport) / buy, capped at +150%
       cost edge   up to 20 pts  your source price vs the national median, -50% .. +50%
       scarcity    up to 15 pts  how short supply is in the market (Scarce = 15, Abundant = 0)
       momentum    up to 15 pts  market price change since the previous report, -20% .. +20%
     Tiers: 60+ Strong, 40+ Good, 20+ Thin, below 20 Weak. */
  function edgeScore(x) {
    var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
    var s = 0;
    s += x.marginPct == null ? 0 : clamp(x.marginPct, 0, 150) / 150 * 50;
    s += x.costEdge == null ? 10 : (clamp(x.costEdge, -50, 50) + 50) / 100 * 20;
    s += x.supply ? (5 - x.supply) / 4 * 15 : 7.5;
    s += x.momentum == null ? 7.5 : (clamp(x.momentum, -20, 20) + 20) / 40 * 15;
    return Math.round(s);
  }
  function tier(s, marginPct) {
    if (marginPct != null && marginPct <= 0) return ['Weak', ''];
    return s >= 60 ? ['Strong', 'go'] : s >= 40 ? ['Good', ''] : s >= 20 ? ['Thin', ''] : ['Weak', ''];
  }

  function sellerPage(m) {
    var d = m.d, last = m.W - 1, prev = Math.max(0, m.W - 2);
    var P = d.parishes.map(function (p, i) { return [i, p]; });
    var st = {
      src: store('se-src') != null ? store('se-src') : String(d.parishes.indexOf('St. Elizabeth')),
      mkt: (/[?&]mkt=fl\b/.test(location.search) ? 'fl' : null) || store('se-mkt') || 'best',  // ?mkt=fl opens the Florida view
      tr: +(store('se-tr') || 0), fx: +(store('se-fx') || DEFAULT_FX)
    };
    $('#controls').innerHTML = '<div class="controls3">' +
      '<div><label class="f" for="src">I grow or buy in</label><select id="src">' + opts([['cheap', 'Wherever it is cheapest']].concat(P), st.src) + '</select></div>' +
      '<div><label class="f" for="mkt">I sell in</label><select id="mkt">' + opts([['best', 'The best-paying parish']].concat(P).concat([['fl', 'Florida (export)']]), st.mkt) + '</select></div>' +
      '<div><label class="f" for="tr">Transport and handling, J$ per kg</label><input type="number" id="tr" min="0" step="10" value="' + st.tr + '"></div>' +
      '<div><label class="f" for="fx">Exchange rate, J$ per US$1</label><input type="number" id="fx" min="1" step="0.01" value="' + st.fx + '"></div></div>' +
      '<p class="mute" style="margin:.6rem 0 0">Prices from the ' + esc(fmtWeek(d.weeks[last])) + ' farmgate report. Your choices are saved in this browser.</p>';
    ['src', 'mkt', 'tr', 'fx'].forEach(function (id) {
      $('#' + id).addEventListener(id === 'tr' || id === 'fx' ? 'input' : 'change', function () {
        st[id] = id === 'tr' || id === 'fx' ? Math.max(0, +this.value || 0) : this.value;
        store('se-' + id, st[id]); render();
      });
    });
    render();

    function render() {
      if (st.mkt === 'fl') return renderExport();
      var src = st.src === 'cheap' ? null : +st.src, mkt = st.mkt === 'best' ? null : +st.mkt;
      var rows = [], gaps = [];
      d.crops.forEach(function (c, i) {
        var nat = m.national(last, i); if (!nat.n) return;
        var buy, buyAt;
        if (src == null) { var e = m.extremes(last, i, mkt == null ? -1 : mkt); if (!e.lo) return; buy = e.lo.v.most; buyAt = d.parishes[e.lo.p]; }
        else { var v = m.at(last, src, i); if (!v) return; buy = v.most; buyAt = d.parishes[src]; }
        var sell, sellAt, sup, mom = null, sv;
        if (mkt == null) {
          var ex = m.extremes(last, i, src == null ? -1 : src); if (!ex.hi) return;
          sv = ex.hi.v; sell = sv.most; sellAt = d.parishes[ex.hi.p]; sup = sv.supply;
          var pv = m.at(prev, ex.hi.p, i); mom = pv && prev !== last ? (sell - pv.most) / pv.most * 100 : null;
        } else {
          sv = m.at(last, mkt, i);
          if (!sv) { gaps.push({ name: cropName(c), buy: buy, buyAt: buyAt, nat: nat.median }); return; }
          sell = sv.most; sellAt = d.parishes[mkt]; sup = sv.supply;
          var pv2 = m.at(prev, mkt, i); mom = pv2 && prev !== last ? (sell - pv2.most) / pv2.most * 100 : null;
        }
        if (src != null && mkt != null && src === mkt) { sell = buy; }
        var margin = sell - buy - st.tr, marginPct = buy > 0 ? margin / buy * 100 : null;
        var costEdge = nat.median ? (nat.median - buy) / nat.median * 100 : null;
        var x = { i: i, name: cropName(c), buy: buy, buyAt: buyAt, sell: sell, sellAt: sellAt, margin: margin, marginPct: marginPct, costEdge: costEdge, supply: sup, momentum: mom,
          odd: nat.median && sell > 3 * nat.median };  // one parish far above the rest is often a typo in the report
        x.score = edgeScore(x); x.tier = tier(x.score, marginPct); rows.push(x);
      });
      rows.sort(function (a, b) { return b.score - a.score || b.margin - a.margin; });
      var strong = rows.filter(function (r) { return r.tier[0] === 'Strong'; }), best = rows[0];
      var topMargin = rows.filter(function (r) { return r.margin > 0; }).sort(function (a, b) { return b.marginPct - a.marginPct; }).slice(0, 12);
      var maxPct = Math.max.apply(null, topMargin.map(function (r) { return r.marginPct; }).concat([1]));
      var who = (src == null ? 'Buying wherever it is cheapest' : 'Growing or buying in ' + d.parishes[src]) + ', selling in ' + (mkt == null ? 'the best-paying parish' : d.parishes[mkt]);
      var h = '<div class="card"><h2 style="margin:0 0 .6rem;font-size:1.1rem">' + esc(who) + '</h2><div class="kpis">' +
        kpi('Strong edge', strong.length, 'of ' + rows.length + ' crops') +
        kpi('Top crop', best ? best.name : '–', best ? 'score ' + best.score + ' / 100' : '') +
        kpi('Best margin', topMargin[0] ? jd(topMargin[0].margin) + '/kg' : '–', topMargin[0] ? topMargin[0].name + ', ' + pct(topMargin[0].marginPct) : 'no crop clears transport') +
        (mkt != null ? kpi('Supply gaps', gaps.length, 'crops ' + d.parishes[mkt] + ' did not report') : kpi('Transport', jd(st.tr) + '/kg', 'subtracted from every margin')) +
        '</div></div>';
      h += '<div class="card"><h3 class="sec" style="margin-top:0">Margin after transport, top ' + topMargin.length + '</h3>' +
        (topMargin.length ? topMargin.map(function (r) {
          return '<div class="hbar" data-tip="' + esc(r.name + ': buy ' + jd(r.buy) + ' in ' + r.buyAt + ', sell ' + jd(r.sell) + ' in ' + r.sellAt + ', margin ' + jd(r.margin) + '/kg') + '"><span>' + esc(r.name) + (r.odd ? ' ⚠' : '') + '</span><span class="track"><i style="width:' + Math.max(2, r.marginPct / maxPct * 100) + '%"></i></span><em>' + pct(r.marginPct) + '</em></div>';
        }).join('') : '<p class="mute">No crop makes money on this route after transport.</p>') + (topMargin.some(function (r) { return r.odd; }) ? '<p class="legend">⚠ = the market price is more than 3 times the national median. Check it before acting on it.</p>' : '') + '</div>';
      h += '<div class="card"><h3 class="sec" style="margin-top:0">Every crop, ranked by edge score</h3>' +
        '<div class="tablewrap"><table class="data"><thead><tr><th>Crop</th><th>Edge</th><th class="n">Buy</th><th>From</th><th class="n">Sell</th><th>In</th><th class="n">Margin/kg</th><th class="n">Margin</th><th class="n">vs national</th><th>Market supply</th><th class="n">Price trend</th></tr></thead><tbody>' +
        rows.map(function (r) {
          return '<tr><td>' + esc(r.name) + '</td><td><span class="pill ' + r.tier[1] + '" data-tip="Score ' + r.score + ' / 100">' + r.tier[0] + ' ' + r.score + '</span></td><td class="n">' + jd(r.buy) + '</td><td class="mute">' + esc(r.buyAt) + '</td><td class="n">' + jd(r.sell) + (r.odd ? ' <span class="pill" data-tip="More than 3 times the national median. Check this price before acting on it.">check</span>' : '') + '</td><td class="mute">' + esc(r.sellAt) + '</td><td class="n"><b>' + jd(r.margin) + '</b></td><td class="n">' + pct(r.marginPct) + '</td><td class="n" data-tip="Your buy price compared with the national median; positive means you buy cheaper than most.">' + pct(r.costEdge) + '</td><td>' + esc(supplyWord(d, r.supply)) + '</td><td class="n">' + pct(r.momentum) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
      if (gaps.length) {
        h += '<div class="card"><h3 class="sec" style="margin-top:0">Supply gaps in ' + esc(d.parishes[mkt]) + '</h3><p class="mute" style="margin:.2rem 0 .6rem">No farmgate price was reported here this week. That can mean nobody local is growing it, so a seller who brings it in may face little competition. Check demand before you load a truck.</p><ul class="subs">' +
          gaps.sort(function (a, b) { return a.buy - b.buy; }).map(function (g) { return '<li><strong>' + esc(g.name) + '</strong> <span class="mute">buy at ' + jd(g.buy) + '/kg in ' + esc(g.buyAt) + ' (national median ' + jd(g.nat) + ')</span></li>'; }).join('') + '</ul></div>';
      }
      h += howItWorks();
      $('#app').innerHTML = h;
    }

    function renderExport() {
      var src = st.src === 'cheap' ? null : +st.src, fx = st.fx || DEFAULT_FX;
      var rows = [];
      d.crops.forEach(function (c, i) {
        var buy, at;
        if (src == null) { var e = m.extremes(last, i, -1); if (!e.lo) return; buy = e.lo.v.most; at = d.parishes[e.lo.p]; }
        else { var v = m.at(last, src, i); if (!v) return; buy = v.most; at = d.parishes[src]; }
        var nat = m.national(last, i), pv = src == null ? null : m.at(prev, src, i);
        var usdLb = (buy + st.tr) / fx * KG_PER_LB;
        var tr = c.variety === 'Local' && m.trade && m.trade[c.name], impLb = tr ? tr.us_imports_12m.usd_per_kg * KG_PER_LB : null;
        rows.push({ name: cropName(c), impLb: impLb, room: impLb != null ? impLb - usdLb : null, buy: buy, at: at, usdLb: usdLb, nat: nat.median, ch: pv && prev !== last ? (buy - pv.most) / pv.most * 100 : null, calc: /papaya|pineapple|plantain|banana|mango|avocado|lime/i.test(c.name) });
      });
      rows.sort(function (a, b) { return a.usdLb - b.usdLb; });
      var calc = rows.filter(function (r) { return r.calc; });
      var maxU = Math.max.apply(null, rows.slice(0, 15).map(function (r) { return r.usdLb; }).concat([0.01]));
      var h = '<div class="card"><h2 style="margin:0 0 .6rem;font-size:1.1rem">Exporting to Florida: your farmgate cost in US$ per lb</h2><div class="kpis">' +
        kpi('Crops you can source', rows.length, src == null ? 'from any parish' : 'in ' + d.parishes[src]) +
        kpi('Lowest cost', rows[0] ? '$' + rows[0].usdLb.toFixed(2) + '/lb' : '–', rows[0] ? rows[0].name : '') +
        kpi('In the container calculator', calc.length, 'crops with duty and load data') +
        kpi('Exchange rate', 'J$' + fx.toFixed(2), 'per US$1') + '</div>' +
        '<p class="mute" style="margin:.8rem 0 0">Farmgate price plus your transport and handling, converted at your exchange rate. This is the buy-side cost only. Shipping, duty, US fees and permits come next: open the <a href="import-calculator.html" data-track="open-import-calculator">container calculator</a> and enter the US$/lb below as the buy price. ' + (Object.keys(m.trade || {}).length ? 'US import $/lb is what US importers paid over the last 12 months (US Census trade data, <a href="trade.html">US Trade tab</a>); headroom is that minus your cost.' : 'US import prices appear here once the US Trade data is connected (see the <a href="trade.html">US Trade tab</a>).') + '</p></div>';
      h += '<div class="card"><h3 class="sec" style="margin-top:0">Lowest cost per lb, top 15</h3>' + rows.slice(0, 15).map(function (r) {
        return '<div class="hbar" data-tip="' + esc(r.name + ': ' + jd(r.buy) + '/kg in ' + r.at + ' = $' + r.usdLb.toFixed(2) + '/lb') + '"><span>' + esc(r.name) + (r.calc ? ' ✓' : '') + '</span><span class="track"><i style="width:' + Math.max(2, r.usdLb / maxU * 100) + '%"></i></span><em>$' + r.usdLb.toFixed(2) + '</em></div>';
      }).join('') + '<p class="legend">✓ = has duty and load figures in the container calculator</p></div>';
      h += '<div class="card"><div class="tablewrap"><table class="data"><thead><tr><th>Crop</th><th class="n">US$/lb</th><th class="n" data-tip="What US importers paid per lb over 12 months, from US Census trade data">US import $/lb</th><th class="n">Headroom</th><th class="n">J$/kg</th><th>From</th><th class="n">National median</th><th class="n">Change vs last report</th><th>Calculator</th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td class="n"><b>$' + r.usdLb.toFixed(2) + '</b></td><td class="n">' + (r.impLb != null ? '$' + r.impLb.toFixed(2) : '<span class="mute">–</span>') + '</td><td class="n">' + (r.room != null ? (r.room >= 0 ? '+$' : '−$') + Math.abs(r.room).toFixed(2) : '<span class="mute">–</span>') + '</td><td class="n">' + jd(r.buy) + '</td><td class="mute">' + esc(r.at) + '</td><td class="n">' + jd(r.nat) + '</td><td class="n">' + pct(r.ch) + '</td><td>' + (r.calc ? '<a href="import-calculator.html" data-track="open-import-calculator">Open</a>' : '<span class="mute">enter specs</span>') + '</td></tr>'; }).join('') +
        '</tbody></table></div></div>' + howItWorks();
      $('#app').innerHTML = h;
    }
  }
  function howItWorks() {
    return '<div class="card"><details><summary>How the edge score works</summary><dl>' +
      '<dt>Margin, up to 50 points</dt><dd>Market price minus your buy price minus transport, as a share of your buy price. +150% or more earns the full 50.</dd>' +
      '<dt>Cost edge, up to 20 points</dt><dd>How much cheaper you buy than the national median for that crop. Buying at the median earns 10.</dd>' +
      '<dt>Scarcity, up to 15 points</dt><dd>How short supply is in the market you sell in. Scarce earns 15, Abundant earns 0.</dd>' +
      '<dt>Momentum, up to 15 points</dt><dd>The market price change since the previous report. Rising prices help a seller.</dd>' +
      '<dt>Tiers</dt><dd>60 or more is Strong, 40 Good, 20 Thin, under 20 Weak. Any crop that loses money after transport is Weak.</dd>' +
      '<dt>Limits</dt><dd>These are farmgate prices reported by parish, not retail or market-stall prices. They say nothing about demand, volume, spoilage or your labour, and one week can be noisy. Use this to choose what to look at, then check prices at the market itself.</dd>' +
      '</dl></details></div>';
  }

  var page = document.body.dataset.page;
  load().then(function (m) {
    if (page !== 'seller') return pricesPage(m);
    // US import prices (Census) for the Florida view; the tab works without them
    return fetch('data/trade.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (t) { m.trade = {}; ((t && t.products) || []).forEach(function (p) { if (p.us_imports_12m.usd_per_kg) m.trade[p.farmgate_crop] = p; }); sellerPage(m); });
  }).catch(fail);
})();
