/* Shared visit and click counter for every site under greenerhealthwny-crypto.github.io/Worldcup/.
   Uses GoatCounter (free, no cookies, no personal data). Set GOATCOUNTER_CODE once here and every page
   that includes this file starts counting. Left empty, nothing is loaded or sent.
   - Page views are counted automatically.
   - Clicks on anything with data-track="name" are counted as events named "name".
   - Visits from localhost are ignored by GoatCounter.
   Counting is best-effort: if an ad blocker stops it or it errors, the page is unaffected. */
(function () {
  'use strict';
  var GOATCOUNTER_CODE = '';
  if (!/^[a-z0-9-]{2,50}$/.test(GOATCOUNTER_CODE)) return;
  function track(name, title) {
    try {
      if (window.goatcounter && typeof window.goatcounter.count === 'function') {
        window.goatcounter.count({ path: name, title: title || name, event: true });
      }
    } catch (e) { /* counting is optional */ }
  }
  try {
    var gc = document.createElement('script');
    gc.async = true;
    gc.src = 'https://gc.zgo.at/count.js';
    gc.setAttribute('data-goatcounter', 'https://' + GOATCOUNTER_CODE + '.goatcounter.com/count');
    gc.onerror = function () { if (gc.parentNode) gc.parentNode.removeChild(gc); };
    (document.head || document.documentElement).appendChild(gc);
    // One listener for the whole page, so content drawn after load is counted too.
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest && e.target.closest('[data-track]');
      if (el) track(el.getAttribute('data-track'), (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100));
    });
  } catch (e) { /* counting is optional */ }
})();
