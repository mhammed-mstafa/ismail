/* زر ملء الشاشة المشترك: يُضاف تلقائياً لأي صفحة ليس فيها زر ملء شاشة خاص بها */
(function () {
  var de = document.documentElement;
  var req = de.requestFullscreen || de.webkitRequestFullscreen;
  if (!req) return; /* مثل iPhone: المتصفح لا يدعم ملء الشاشة */
  function isFs() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggle() {
    if (isFs()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    else { var p = req.call(de); if (p && p.catch) p.catch(function () {}); }
  }
  function init() {
    if (document.querySelector('#bFS, #fsBtn, [title="ملء الشاشة"], [aria-label="ملء الشاشة"]')) return;
    var b = document.createElement('button');
    b.id = 'tchrFsBtn'; b.type = 'button';
    b.title = 'ملء الشاشة'; b.setAttribute('aria-label', 'ملء الشاشة');
    var enter = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
    var exit = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';
    b.innerHTML = enter;
    b.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483000;width:40px;height:40px;padding:0;display:flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:rgba(15,23,42,.72);color:#fff;cursor:pointer;opacity:.75;box-shadow:0 2px 8px rgba(0,0,0,.35)';
    b.onmouseenter = function () { b.style.opacity = 1; };
    b.onmouseleave = function () { b.style.opacity = .75; };
    b.onclick = toggle;
    function sync() { b.innerHTML = isFs() ? exit : enter; b.title = isFs() ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'; }
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    document.body.appendChild(b);
  }
  if (document.body) init(); else document.addEventListener('DOMContentLoaded', init);
})();
