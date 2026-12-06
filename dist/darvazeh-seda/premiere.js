(() => {
  'use strict';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  for (const frame of document.querySelectorAll('.studio-frame,.mini-stage')) {
    let started = false, timer;
    const finish = () => {
      clearTimeout(timer);
      frame.classList.remove('is-playing');
      frame.dataset.settled = 'true';
    };
    const play = () => {
      if (started) return;
      started = true;
      if (reduced.matches) { finish(); return; }
      frame.classList.add('is-playing');
      timer = window.setTimeout(finish, 4150);
    };
    reduced.addEventListener?.('change',e=>{if(e.matches){started=true;finish()}});
    if (!('IntersectionObserver' in window)) { play(); continue; }
    const observer = new IntersectionObserver(([entry])=>{
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      play();
    }, {threshold:.34});
    observer.observe(frame);
  }
})();
