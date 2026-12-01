// Páginas de texto (termos e privacidade): preenche o WhatsApp de suporte, que vem da configuração da API.
// Sem WhatsApp configurado, o texto já aponta para o formulário de sugestões do site.
(function () {
  'use strict';
  var api = ((window.LEP_CONFIG || {}).apiUrl || '').replace(/\/+$/, '');
  if (!api || !window.fetch) return;
  fetch(api + '/config').then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
    var n = c && String(c.whatsapp || '').replace(/\D/g, '');
    if (!n) return;
    var tel = n.length <= 11 ? '55' + n : n;
    document.querySelectorAll('[data-zap]').forEach(function (el) {
      el.innerHTML = '';
      var a = document.createElement('a');
      a.href = 'https://wa.me/' + tel;
      a.target = '_blank'; a.rel = 'noopener';
      a.textContent = 'pelo WhatsApp de suporte';
      el.appendChild(a);
    });
  }).catch(function () { /* fica o texto padrão */ });
})();
