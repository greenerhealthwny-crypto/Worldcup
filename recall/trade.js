/* US Trade tab: official US Census trade data (data/trade.json) set against Jamaica farmgate prices (data/jamaica.json). */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var KG_PER_LB = 0.45359237, DEFAULT_FX = 158.29;
  var TSE = 'https://www.trade.gov/tradestats-express-national-and-state-trade-data';
  var GMF = 'https://www.census.gov/library/visualizations/interactive/export-markets.html';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function store(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function usd(n) { if (n == null) return '–'; var a = Math.abs(n); return (n < 0 ? '−' : '') + '$' + (a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : Math.round(a)); }
  function perKg(n) { return n == null ? '–' : '$' + n.toFixed(2); }
  function month(m) { var p = m.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }); }
  function median(a) { if (!a.length) return null; var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function getJSON(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(u + ' HTTP ' + r.status); return r.json(); }); }
  function kpi(l, v, s) { return '<div class="kpi"><small>' + esc(l) + '</small><b>' + esc(v) + '</b><span>' + esc(s || '') + '</span></div>'; }
  var sources = '<p class="mute" style="margin:.6rem 0 0">Explore the same official data interactively: <a href="' + TSE + '" target="_blank" rel="noopener" data-track="open-tradestats-express">TradeStats Express</a> (ITA, national and state trade) and the <a href="' + GMF + '" target="_blank" rel="noopener" data-track="open-global-market-finder">Global Market Finder</a> (Census, export markets).</p>';

  var tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
  document.addEventListener('mousemove', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.style.display = 'none'; return; }
    tip.textContent = t.getAttribute('data-tip'); tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = (e.clientY + 16) + 'px';
  });

  /* farmgate median (latest week) per crop name, in J$/kg */
  function farmgate(j) {
    var w = j.weeks.length - 1, by = {};
    j.prices.forEach(function (p) { if (p[0] !== w) return; var c = j.crops[p[2]]; if (c.variety !== 'Local') return; (by[c.name] = by[c.name] || []).push(p[5]); });
    var out = {}; Object.keys(by).forEach(function (k) { out[k] = median(by[k]); }); return { prices: out, week: j.weeks[w] };
  }

  Promise.all([getJSON('data/trade.json').catch(function () { return null; }), getJSON('data/jamaica.json').catch(function () { return null; })])
    .then(function (r) { render(r[0], r[1]); })
    .catch(function (e) { $('#app').innerHTML = '<div class="card err">Could not load trade data: ' + esc(e.message) + '</div>'; });

  function render(t, j) {
    if (!t || !t.products || !t.products.length) {
      $('#app').innerHTML = '<div class="card"><h2 style="margin-top:0;font-size:1.1rem">Not connected yet</h2><p>This tab reads the official US Census trade figures that power TradeStats Express and the Global Market Finder. It switches on once a free Census API key is added to the site\'s automatic refresh.</p>' + sources + '</div>';
      return;
    }
    var fx = +(store('se-fx') || DEFAULT_FX) || DEFAULT_FX, fg = j ? farmgate(j) : { prices: {} };
    var rows = t.products.map(function (p) {
      var jd = fg.prices[p.farmgate_crop], fgUsd = jd != null ? jd / fx : null, imp = p.us_imports_12m.usd_per_kg;
      return { p: p, fgUsd: fgUsd, imp: imp, gap: imp != null && fgUsd != null ? imp - fgUsd : null };
    });
    var latest = t.products.map(function (p) { return p.latest_month; }).sort().pop();
    var totUS = rows.reduce(function (a, r) { return a + r.p.us_imports_12m.value; }, 0);
    var totJM = rows.reduce(function (a, r) { return a + (r.p.jamaica_12m ? r.p.jamaica_12m.value : 0); }, 0);
    var room = rows.filter(function (r) { return r.gap != null && r.gap > 0; });
    var h = '<div class="card"><div class="kpis">' +
      kpi('Latest month', month(latest), 'Census data, updated ' + new Date(t.built).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) +
      kpi('US imports, 12 months', usd(totUS), t.products.length + ' produce items') +
      kpi('From Jamaica', usd(totJM), totUS ? (totJM / totUS * 100).toFixed(1) + '% of those imports' : '') +
      kpi('Price headroom', room.length + ' of ' + rows.filter(function (r) { return r.gap != null; }).length, 'items where US import price beats farmgate cost') +
      '</div>' + sources + '</div>';

    var bars = rows.filter(function (r) { return r.gap != null; }).sort(function (a, b) { return b.gap - a.gap; });
    var maxG = Math.max.apply(null, bars.map(function (r) { return Math.abs(r.gap); }).concat([0.01]));
    h += '<div class="card"><h3 class="sec" style="margin-top:0">Headroom: US import price minus Jamaican farmgate cost, US$ per kg</h3>' +
      '<p class="mute" style="margin:.2rem 0 .6rem">What US importers paid per kg over the last 12 months (Census customs value), minus the median Jamaican farmgate price converted at J$' + fx.toFixed(2) + ' per US$1. Freight, duty and fees still come out of this; work those out in the <a href="import-calculator.html" data-track="open-import-calculator">container calculator</a>.</p>' +
      '<div class="legend"><span class="down"><i></i>room above farmgate cost</span><span class="up"><i></i>farmgate cost above import price</span></div>' +
      bars.map(function (r) {
        var cls = r.gap >= 0 ? 'down' : 'up';
        return '<div class="hbar ' + cls + '" data-tip="' + esc(r.p.name + ': US pays ' + perKg(r.imp) + '/kg, Jamaica farmgate ' + perKg(r.fgUsd) + '/kg') + '"><span>' + esc(r.p.name) + '</span><span class="track"><i style="width:' + Math.max(2, Math.abs(r.gap) / maxG * 100) + '%"></i></span><em>' + (r.gap >= 0 ? '+' : '−') + perKg(Math.abs(r.gap)).slice(0) + '</em></div>';
      }).join('') + '</div>';

    h += '<div class="card"><h3 class="sec" style="margin-top:0">Every item</h3><div class="tablewrap"><table class="data"><thead><tr><th>Item</th><th class="n">US imports, 12 mo</th><th class="n">From Jamaica</th><th class="n">Jamaica share</th><th class="n">US import $/kg</th><th class="n">Jamaica farmgate $/kg</th><th>Top supplier</th><th class="n">Florida imports</th><th class="n">Florida from Jamaica</th></tr></thead><tbody>' +
      rows.sort(function (a, b) { return b.p.us_imports_12m.value - a.p.us_imports_12m.value; }).map(function (r) {
        var p = r.p, jm = p.jamaica_12m, top = p.top_suppliers[0] || {};
        return '<tr><td data-tip="HS ' + esc(p.hs) + (p.census_desc ? ': ' + esc(p.census_desc) : '') + '">' + esc(p.name) + '</td><td class="n">' + usd(p.us_imports_12m.value) + '</td><td class="n">' + usd(jm ? jm.value : 0) + '</td><td class="n">' + (jm ? jm.share + '%' : '0%') + '</td><td class="n">' + perKg(r.imp) + '</td><td class="n">' + perKg(r.fgUsd) + '</td><td>' + esc(top.country || '–') + (top.share != null ? ' <span class="mute">' + top.share + '%</span>' : '') + '</td><td class="n">' + usd(p.florida_imports_12m.value) + '</td><td class="n">' + usd(p.florida_imports_12m.from_jamaica) + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="legend">US$ values are customs values of general imports. "$/kg" is value divided by reported kilograms.</p></div>';

    var M = t.export_markets || {};
    function mk(key, title) {
      var list = M[key] || []; if (!list.length) return '';
      var mx = Math.max.apply(null, list.map(function (x) { return x.value; }).concat([1]));
      return '<div><h3 class="sec">' + esc(title) + '</h3>' + list.slice(0, 8).map(function (x) {
        return '<div class="hbar" data-tip="' + esc(x.country + ': ' + usd(x.value) + ' in 12 months') + '"><span>' + esc(x.country) + (x.is_caribbean ? ' ★' : '') + '</span><span class="track"><i style="width:' + Math.max(2, x.value / mx * 100) + '%"></i></span><em>' + usd(x.value) + '</em></div>';
      }).join('') + '</div>';
    }
    h += '<div class="card"><h3 class="sec" style="margin-top:0">Where US and Florida produce is exported, last 12 months</h3><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(280px,1fr))">' +
      mk('florida_vegetables', 'Florida vegetable exports') + mk('florida_fruit_and_nuts', 'Florida fruit and nut exports') + mk('florida_fruit', 'Florida fruit exports') + mk('us_vegetables', 'US vegetable exports') + mk('us_fruit_and_nuts', 'US fruit and nut exports') + mk('us_fruit', 'US fruit exports') +
      '</div><p class="legend">★ = Caribbean market. Fruit includes nuts (almonds, pistachios), as Census groups them in one chapter. Source: Census export statistics, the data behind the Global Market Finder.</p></div>';
    $('#app').innerHTML = h;
  }
})();
