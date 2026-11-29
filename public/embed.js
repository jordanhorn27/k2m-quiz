/*! Keys To Monterey home match quiz embed.
 * <div id="k2m-quiz"></div>
 * <script src="https://quiz.keys2monterey.com/embed.js" async></script>
 * Optional: <div id="k2m-quiz" data-src="youtube"></div> to tag where leads came from.
 */
(function () {
  var script = document.currentScript;
  var origin = script ? new URL(script.src).origin : 'https://quiz.keys2monterey.com';
  function mount(el) {
    if (el.getAttribute('data-k2m-mounted')) return;
    el.setAttribute('data-k2m-mounted', '1');
    var src = el.getAttribute('data-src');
    var f = document.createElement('iframe');
    f.src = origin + '/embed' + (src ? '?src=' + encodeURIComponent(src) : '');
    f.title = 'Find your Monterey County home match';
    f.loading = 'lazy';
    f.setAttribute('allow', 'clipboard-write');
    f.style.cssText = 'display:block;width:100%;border:0;min-height:560px;height:620px;background:transparent;color-scheme:normal';
    el.appendChild(f);
    var started = false;
    window.addEventListener('message', function (e) {
      if (e.origin !== origin || e.source !== f.contentWindow || !e.data || !e.data.k2mQuiz) return;
      if (e.data.height) f.style.height = Math.max(400, e.data.height) + 'px';
      if (typeof e.data.step === 'number') {
        // Keep the question in view as the quiz moves forward (not on first load).
        if (started && f.getBoundingClientRect().top < 0) f.scrollIntoView({ behavior: 'smooth', block: 'start' });
        started = true;
      }
    });
  }
  function init() { var els = document.querySelectorAll('#k2m-quiz, .k2m-quiz'); for (var i = 0; i < els.length; i++) mount(els[i]); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
