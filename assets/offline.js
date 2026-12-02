// Liga o service worker (sw.js): o site abre mesmo sem internet depois da primeira visita.
(function () {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function () { return navigator.serviceWorker.ready; }).then(function (reg) {
      // O que esta primeira visita já carregou antes do service worker existir também vai para a cópia.
      var urls = [location.href].concat(performance.getEntriesByType('resource').map(function (r) { return r.name; }));
      if (reg.active) reg.active.postMessage({ tipo: 'guardar', urls: urls });
    }).catch(function () { /* navegador sem suporte ou modo privado: segue só online */ });
  });
})();
