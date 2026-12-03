/* Service worker – Kel Torres
   Aumente VERSION sempre que alterar arquivos do site, para forçar a atualização do cache. */
const VERSION = 'v7';
const CACHE = `kel-torres-${VERSION}`;
const FONT_CACHE = 'kel-torres-fonts';

const PRECACHE = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './download.js',
  './guia.html',
  './manifest.webmanifest',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  './assets/img/kel-torres.jpg',
  './assets/video/upa-cajazeiras-poster.jpg',
  './assets/video/upa-cajazeiras.mp4',
  './assets/docs/guia-homem-anti-feminicidio-kel-torres.pdf',
  './assets/docs/guia/p01.jpg',
  './assets/docs/guia/p02.jpg',
  './assets/docs/guia/p03.jpg',
  './assets/docs/guia/p04.jpg',
  './assets/docs/guia/p05.jpg',
  './assets/docs/guia/p06.jpg',
  './assets/docs/guia/p07.jpg',
  './assets/docs/guia/p08.jpg',
  './assets/docs/guia/p09.jpg',
  './assets/docs/guia/p10.jpg',
  './assets/docs/guia/p11.jpg',
  './assets/docs/guia/p12.jpg',
  './assets/docs/guia/p13.jpg',
  './assets/docs/guia/p14.jpg',
  './assets/docs/guia/p15.jpg',
  './assets/docs/guia/p16.jpg',
  './assets/docs/guia/p17.jpg',
  './assets/docs/guia/p18.jpg',
  './assets/docs/guia/p19.jpg'
];

// Entrega o vídeo do cache em partes (HTTP 206), como o Safari/iPhone exige para tocar.
async function videoResponse(req) {
  const cache = await caches.open(CACHE);
  const path = new URL(req.url).pathname;
  let cached = await cache.match(path, { ignoreSearch: true });
  if (!cached) {
    try {
      const net = await fetch(path);
      if (net.ok && net.status === 200) { await cache.put(path, net.clone()); cached = net; }
      else return net;
    } catch (_) { return Response.error(); }
  }
  const buf = await cached.arrayBuffer();
  const size = buf.byteLength;
  const type = cached.headers.get('content-type') || 'video/mp4';
  const range = req.headers.get('range');
  const m = range && /bytes=(\d*)-(\d*)/.exec(range);
  if (!m) {
    return new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' } });
  }
  let start = m[1] === '' ? NaN : Number(m[1]);
  let end = m[2] === '' ? NaN : Number(m[2]);
  if (Number.isNaN(start)) { start = Math.max(0, size - end); end = size - 1; } // bytes=-N
  if (Number.isNaN(end) || end >= size) end = size - 1;
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type,
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Accept-Ranges': 'bytes'
    }
  });
}

// Mesma URL usada no <link> do index.html
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;600;700;800;900&family=Inter:wght@400;500;600&display=swap';

// Guarda o CSS das fontes e os arquivos .woff2 para o site abrir offline já na 1ª visita.
// Falhas aqui não impedem a instalação (o site usa fontes do sistema como reserva).
async function precacheFonts() {
  try {
    const cache = await caches.open(FONT_CACHE);
    const res = await fetch(FONT_CSS, { mode: 'cors' });
    if (!res.ok) return;
    const css = await res.clone().text();
    await cache.put(FONT_CSS, res);
    const urls = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map((m) => m[1]);
    await Promise.all([...new Set(urls)].map((u) =>
      fetch(u, { mode: 'cors' }).then((r) => r.ok && cache.put(u, r)).catch(() => {})
    ));
  } catch (_) { /* sem rede: ignora */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(precacheFonts)
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('kel-torres-') && k !== CACHE && k !== FONT_CACHE)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Vídeo do site: servido do cache, com suporte a Range (funciona offline e no iPhone)
  if (url.origin === self.location.origin && url.pathname.endsWith('.mp4')) {
    event.respondWith(videoResponse(req));
    return;
  }
  if (req.headers.has('range')) return; // outras requisições parciais: rede

  // Google Fonts: cache-first (arquivos versionados pela própria URL)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
          if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
          return res;
        }).catch(() => Response.error()))
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Página do site: rede primeiro (conteúdo sempre atualizado), cache como reserva offline.
  // Só trata navegações para HTML — abrir o PDF ("Ler online") não pode sobrescrever a página.
  const isPage = req.mode === 'navigate' && (req.headers.get('accept') || '').includes('text/html')
    && !/\.(pdf|png|jpe?g|webmanifest)$/i.test(url.pathname);
  if (isPage) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const isHtml = (res.headers.get('content-type') || '').includes('text/html');
          if (res.ok && isHtml) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((hit) => hit || caches.match('./index.html'))
          .then((hit) => hit || Response.error()))
    );
    return;
  }

  // CSS/JS: rede primeiro — evita HTML novo com estilo/script antigo logo após um deploy
  if (/\.(css|js)$/i.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Response.error()))
    );
    return;
  }

  // Demais arquivos: stale-while-revalidate
  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(req).then((hit) => {
        const net = fetch(req).then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => hit || Response.error());
        return hit || net;
      })
    )
  );
});
