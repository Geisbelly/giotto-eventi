// Giotto Eventi funcionando sem internet (ex.: no salão, no dia da festa, com sinal fraco).
// Rede primeiro: com internet, sempre vem a versão nova do site; a cópia guardada só é usada quando a rede
// falha ou demora demais. Guarda só o próprio site (páginas, assets, dados do catálogo e config); a API e os
// eventos não passam por aqui: os eventos já ficam no aparelho e sincronizam quando a conexão volta.
const CACHE = 'giotto-v1';
const ESPERA_MS = 4000; // sem resposta nesse tempo, usa a cópia guardada (e a rede continua atualizando)
const BASE = new URL('./', self.location).pathname;
// Só o que o app precisa para abrir e para o convite: fotos do catálogo e páginas de locais ficam de fora.
const GUARDA = /^(?:$|index\.html$|convite\.html$|termos\.html$|privacidade\.html$|config\.js$|manifest\.webmanifest$|assets\/|data\/)/;

const relativo = (url) => (url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null);
const ehGuardavel = (url) => url.origin === self.location.origin && relativo(url) !== null && GUARDA.test(relativo(url)) && !/^assets\/img\/og-/.test(relativo(url));
// Páginas são guardadas sem a parte depois do "?" (o convite recebe o evento por ela; o conteúdo é o mesmo).
const chave = (req) => { const u = new URL(req.url); u.hash = ''; if (req.mode === 'navigate' || /\.html$/.test(u.pathname) || u.pathname.endsWith('/')) u.search = ''; return u.href; };

async function guardar(req, resp) {
  if (!resp || !resp.ok || resp.type !== 'basic') return;
  const c = await caches.open(CACHE);
  const k = chave(req);
  await c.put(k, resp);
  // Versões antigas do mesmo arquivo (style.css?v=114 quando chegou o ?v=115) saem da cópia.
  const u = new URL(k);
  for (const r of await c.keys()) {
    const v = new URL(r.url);
    if (v.pathname === u.pathname && v.search !== u.search && v.searchParams.has('v') && u.searchParams.has('v')) await c.delete(r);
  }
}

async function daCopia(req) {
  const c = await caches.open(CACHE);
  const achou = await c.match(chave(req));
  if (achou) return achou;
  // Página do app pedida por outro caminho (/index.html, com #evento/...): abre o app guardado.
  if (req.mode === 'navigate') return (await c.match(new URL('./', self.location).href)) || c.match(new URL('index.html', self.location).href);
  return undefined;
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('giotto-')) await caches.delete(k);
  await self.clients.claim();
})()));

// A página manda a lista do que ela carregou antes do service worker existir (a primeira visita), para já
// ficar tudo guardado sem precisar abrir o site duas vezes.
self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.tipo !== 'guardar' || !Array.isArray(d.urls)) return;
  e.waitUntil(Promise.all(d.urls.slice(0, 80).map(async (s) => {
    try {
      const u = new URL(s, self.location);
      if (!ehGuardavel(u)) return;
      const req = new Request(u.href);
      const c = await caches.open(CACHE);
      if (await c.match(chave(req))) return;
      await guardar(req, await fetch(u.href, { cache: 'no-cache' }));
    } catch { /* sem rede agora: fica para a próxima visita */ }
  })));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (!ehGuardavel(url)) return; // API, fontes, mapas e fotos seguem direto, sem passar por aqui
  e.respondWith((async () => {
    const rede = fetch(req).then(async (resp) => { await guardar(req, resp.clone()).catch(() => {}); return resp; });
    e.waitUntil(rede.catch(() => {}));
    let timer;
    const demora = new Promise((ok) => { timer = setTimeout(ok, ESPERA_MS); });
    try {
      const primeiro = await Promise.race([rede, demora.then(() => null)]);
      if (primeiro) return primeiro;
      const copia = await daCopia(req);
      return copia || await rede;
    } catch {
      const copia = await daCopia(req);
      if (copia) return copia;
      throw new Error('sem rede e sem cópia');
    } finally { clearTimeout(timer); }
  })());
});
