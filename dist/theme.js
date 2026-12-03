/* آوای هزاردستان — light / dark theme. Runs in <head> before the page is painted, so there is no flash.
   The choice is kept on this device only (localStorage 'hz:theme'); nothing is sent anywhere. Default: light. */
(function () {
  var KEY = 'hz:theme', doc = document, root = doc.documentElement;
  function saved() { try { return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; } }
  function apply(t) {
    if (t === 'dark') root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
    var m = doc.querySelector('meta[name="theme-color"]');
    if (m) { if (!m.getAttribute('data-light')) m.setAttribute('data-light', m.content); m.content = t === 'dark' ? '#1a1916' : m.getAttribute('data-light'); }
    var bs = doc.querySelectorAll('.hz-theme');
    for (var i = 0; i < bs.length; i++) { bs[i].setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false'); bs[i].setAttribute('aria-label', t === 'dark' ? 'حالت روشن' : 'حالت تیره'); bs[i].title = t === 'dark' ? 'حالت روشن' : 'حالت تیره'; }
    try { doc.dispatchEvent(new CustomEvent('hz:theme', { detail: t })); } catch (e) {}
  }
  var now = saved(); apply(now);
  function set(t, animate) {
    now = t; try { localStorage.setItem(KEY, t); } catch (e) {}
    if (animate) { root.classList.add('hz-theme-anim'); setTimeout(function () { root.classList.remove('hz-theme-anim'); }, 480); }
    apply(t);
  }
  function button() {
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'hz-theme';
    b.innerHTML = '<svg class="hz-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>' +
      '<svg class="hz-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
    b.addEventListener('click', function () { set(now === 'dark' ? 'light' : 'dark', true); });
    return b;
  }
  function mount() {
    var host = doc.querySelector('.sx-actions') || doc.querySelector('[data-theme-host]');
    if (host && !host.querySelector('.hz-theme')) host.insertBefore(button(), host.firstChild);
    apply(now);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', mount); else mount();
  // another tab, or the page that embeds this one, changed the theme
  addEventListener('storage', function (e) { if (e.key === KEY) { now = saved(); apply(now); } });
  window.hzTheme = { get: function () { return now; }, set: function (t) { set(t === 'dark' ? 'dark' : 'light', true); } };
})();
