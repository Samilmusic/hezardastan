(() => {
  const card = document.getElementById('soundgate');
  const rail = card?.querySelector('.soundgate-stage');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!rail || motion.matches || !('IntersectionObserver' in window)) return;
  const events = [...rail.querySelectorAll('[data-travel]')];
  let start;
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) {
      clearTimeout(start);
      start = undefined;
      return;
    }
    if (start !== undefined) return;
    start = setTimeout(() => {
      observer.disconnect();
      if (motion.matches || document.hidden) return;
      card.classList.add('is-playing');
      for (const event of events) {
        const offset = Number(event.getAttribute('data-travel'));
        if (typeof event.beginElementAt === 'function' && Number.isFinite(offset)) event.beginElementAt(offset);
      }
    }, 140);
  }, { threshold: .4, rootMargin: '0px 0px -14px 0px' });
  observer.observe(rail);
})();
