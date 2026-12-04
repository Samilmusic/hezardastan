(() => {
  const card = document.getElementById('soundgate');
  const rail = card?.querySelector('.soundgate-stage');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!rail || motion.matches || !('IntersectionObserver' in window)) return;
  const tracks = [...rail.querySelectorAll('circle[data-route]')].map(dot => {
    const path = rail.querySelector('#sg-line-' + dot.dataset.route);
    return {dot,path,length:path?.getTotalLength()??0,delay:Number(dot.dataset.delay)*1000,duration:Number(dot.dataset.duration)*1000};
  }).filter(t=>t.path && t.length && t.duration>0);
  const end = Math.max(0,...tracks.map(t=>t.delay+t.duration));
  let timer;
  function play(){
    if(motion.matches || document.hidden) return;
    card.classList.add('is-playing');
    const at=performance.now();
    function show(now){
      const elapsed=now-at;
      if(motion.matches || document.hidden){
        for(const t of tracks)t.dot.setAttribute('opacity','0');
        return;
      }
      for(const t of tracks){
        const ratio=(elapsed-t.delay)/t.duration;
        if(ratio<=0 || ratio>=1){t.dot.setAttribute('opacity','0');continue}
        const p=t.path.getPointAtLength(t.length*ratio);
        t.dot.setAttribute('cx',p.x.toFixed(1));
        t.dot.setAttribute('cy',p.y.toFixed(1));
        t.dot.setAttribute('opacity',Math.min(1,ratio*10,(1-ratio)*7).toFixed(2));
      }
      if(elapsed<end)requestAnimationFrame(show);
    }
    requestAnimationFrame(show);
  }
  const observer = new IntersectionObserver(([entry]) => {
    if(!entry.isIntersecting){
      clearTimeout(timer);
      timer=undefined;
    }else if(timer===undefined){
      timer=setTimeout(()=>{observer.disconnect();play();},140);
    }
  },{threshold:.4,rootMargin:'0px 0px -14px 0px'});
  observer.observe(rail);
})();
