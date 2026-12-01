// Tema claro / escuro. Carregado no <head>, antes do CSS desenhar a página, para não piscar no tema errado.
// Escolha guardada em localStorage 'lep.tema': 'light', 'dark' ou nada (segue o aparelho).
// Botões com [data-tema-alternar] trocam entre claro e escuro; [data-tema-opcao="auto|light|dark"] escolhem direto.
(function () {
  'use strict';
  var CHAVE = 'lep.tema';
  var raiz = document.documentElement;
  var escuroAparelho = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function ler() { try { var v = JSON.parse(localStorage.getItem(CHAVE) || 'null'); return v === 'light' || v === 'dark' ? v : 'auto'; } catch (e) { return 'auto'; } }
  function atual() { var e = ler(); return e !== 'auto' ? e : escuroAparelho && escuroAparelho.matches ? 'dark' : 'light'; }
  var SOL = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var LUA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg>';
  function pintar() {
    var t = atual();
    document.querySelectorAll('[data-tema-alternar]').forEach(function (b) {
      var rot = t === 'dark' ? 'Usar o tema claro' : 'Usar o tema escuro';
      b.innerHTML = (t === 'dark' ? SOL : LUA) + '<span class="sr">' + rot + '</span>';
      b.title = rot;
      b.setAttribute('aria-label', rot);
    });
    var e = ler();
    document.querySelectorAll('[data-tema-opcao]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.temaOpcao === e)); });
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) { m.setAttribute('content', t === 'dark' ? '#14120f' : '#faf7f2'); m.removeAttribute('media'); });
  }
  function aplicar() {
    var e = ler();
    if (e === 'auto') raiz.removeAttribute('data-theme'); else raiz.setAttribute('data-theme', e);
  }
  function definir(v) {
    try { if (v === 'light' || v === 'dark') localStorage.setItem(CHAVE, JSON.stringify(v)); else localStorage.removeItem(CHAVE); } catch (e) { /* modo privado */ }
    aplicar(); pintar();
  }
  aplicar();
  if (escuroAparelho && escuroAparelho.addEventListener) escuroAparelho.addEventListener('change', function () { if (ler() === 'auto') pintar(); });
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-tema-alternar], [data-tema-opcao]');
    if (!b) return;
    if (b.hasAttribute('data-tema-alternar')) definir(atual() === 'dark' ? 'light' : 'dark');
    else definir(b.dataset.temaOpcao);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintar); else pintar();
  window.GiottoTema = { atual: atual, escolha: ler, definir: definir, pintar: pintar };
})();
