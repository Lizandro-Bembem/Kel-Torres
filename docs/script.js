(function () {
  const root = document.documentElement;
  const nav = document.querySelector('.nav');
  const toggle = document.querySelector('.nav__toggle');
  const toTop = document.querySelector('.to-top');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Navbar com fundo ao rolar + botão "voltar ao topo"
  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle('is-scrolled', y > 40);
    toTop.classList.toggle('is-visible', y > 700);
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  onScroll();

  // Menu mobile
  const setMenu = (open) => {
    nav.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  };
  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('is-open')));
  document.querySelectorAll('.nav__links a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  const desktop = window.matchMedia('(min-width: 921px)');
  const onDesktop = (e) => { if (e.matches) setMenu(false); };
  if (desktop.addEventListener) desktop.addEventListener('change', onDesktop);
  else if (desktop.addListener) desktop.addListener(onDesktop); // Safari antigo

  // Ano no rodapé
  const ano = document.getElementById('ano');
  if (ano) ano.textContent = new Date().getFullYear();

  // Service worker (PWA) – só funciona em https ou localhost
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker não registrado:', err));
    });
  }

  // Vídeo de fundo: pausado se o usuário pede menos movimento; só toca quando visível
  const bgVideos = [...document.querySelectorAll('.card__video')];
  bgVideos.forEach((v) => {
    v.muted = true;
    if (reduceMotion) { v.removeAttribute('autoplay'); v.pause(); }
  });
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const safePlay = (v) => { const p = v.play(); if (p) p.catch(() => {}); };

  if (!reduceMotion && 'IntersectionObserver' in window) {
    const vio = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (fsElement() === e.target || e.target.dataset.fs) return; // em tela cheia: não mexe
        if (e.isIntersecting) safePlay(e.target);
        else e.target.pause();
      });
    }, { threshold: 0.15 });
    bgVideos.forEach((v) => vio.observe(v));
  }

  // Clique no card: abre o vídeo em tela cheia, do início, com áudio e controles
  const backToBackground = (v) => {
    delete v.dataset.fs;
    v.controls = false;
    v.muted = true;
    v.loop = true;
    if (reduceMotion) v.pause(); else safePlay(v);
  };
  const openFullscreen = (v) => {
    v.dataset.fs = '1';
    v.muted = false;
    v.loop = false;
    v.controls = true;
    v.currentTime = 0;
    safePlay(v); // dentro do clique: o navegador permite som
    if (v.requestFullscreen) {
      v.requestFullscreen().catch(() => { if (v.webkitEnterFullscreen) v.webkitEnterFullscreen(); });
    } else if (v.webkitRequestFullscreen) {
      v.webkitRequestFullscreen();
    } else if (v.webkitEnterFullscreen) {
      v.webkitEnterFullscreen(); // iPhone
    }
  };
  bgVideos.forEach((v) => {
    const card = v.closest('.card--video');
    if (!card) return;
    card.addEventListener('click', () => { if (!v.dataset.fs) openFullscreen(v); });
    card.addEventListener('keydown', (e) => {
      if (e.target !== card || v.dataset.fs) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFullscreen(v); }
    });
    v.addEventListener('webkitendfullscreen', () => backToBackground(v)); // saiu da tela cheia no iPhone
    v.addEventListener('ended', () => {
      if (!v.dataset.fs) return;
      if (fsElement() === v) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else if (v.webkitExitFullscreen) v.webkitExitFullscreen();
      backToBackground(v);
    });
  });
  const onFsChange = () => {
    bgVideos.forEach((v) => { if (v.dataset.fs && fsElement() !== v) backToBackground(v); });
  };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  // Sem IntersectionObserver: mostra tudo e encerra
  if (!('IntersectionObserver' in window)) {
    root.classList.add('no-io');
    return;
  }

  // Animações de entrada
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  // Contadores animados
  if (!reduceMotion) {
    const fmt = (n) => n.toLocaleString('pt-BR');
    const counter = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const el = e.target;
        const end = Number(el.dataset.count);
        const dur = 1600;
        const t0 = performance.now();
        const tick = (t) => {
          const p = Math.min((t - t0) / dur, 1);
          el.textContent = fmt(Math.round(end * (1 - Math.pow(1 - p, 3))));
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        counter.unobserve(el);
      });
    }, { threshold: 0.6 });
    document.querySelectorAll('[data-count]').forEach((el) => counter.observe(el));
  }

  // Link ativo no menu conforme a seção visível
  const links = [...document.querySelectorAll('.nav__links a[href^="#"]')];
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        links.forEach((l) => l.classList.toggle('is-active', l.getAttribute('href') === '#' + e.target.id));
      }
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach((s) => spy.observe(s));
})();
