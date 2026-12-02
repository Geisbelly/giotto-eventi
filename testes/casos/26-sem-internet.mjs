// Sem internet (ex.: no salão, no dia da festa): depois de uma visita, o site abre do aparelho, mostra o evento,
// aceita mudanças e manda tudo para a nuvem quando a conexão volta.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, ate } from '../lib.mjs';

export default async function () {
  const c = caso('sem internet');
  const dono = await novaConta('Offline');
  const ev = await novoEvento(dono, { nome: 'Festa no salão', data: '2031-07-01' });
  await publicar(ev);
  const r = await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa no salão', data: '2031-07-01', hora_inicio: '15:00', atualizado_em: new Date().toISOString(),
    tarefas: [{ texto: 'Buscar o bolo' }], cronograma: [{ hora: '15:00', oque: 'Recepção dos convidados' }],
    convidados: [{ id: 'c1', nome: 'Tia Rosa' }],
  } });
  c.verificar(r.status === 200, 'evento com tarefa, cronograma e convidado');

  const p = await pagina({ serviceWorkers: 'allow' });
  await entrar(p, dono, `#evento/${ev}`);
  const pronto = await ate(async () => p.evaluate(async () => {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (!reg || !reg.active) return false;
    const nomes = (await (await caches.open('giotto-v1')).keys()).map((x) => x.url);
    return ['/assets/app.js', '/assets/style.css', '/config.js', '/data/locais.json'].every((f) => nomes.some((u) => u.includes(f)))
      && nomes.some((u) => new URL(u).pathname === '/');
  }), 15000);
  const guardado = await p.evaluate(async () => ({ ativo: !!(navigator.serviceWorker && (await navigator.serviceWorker.getRegistration() || {}).active), nomes: (await (await caches.open('giotto-v1')).keys()).map((x) => new URL(x.url).pathname + new URL(x.url).search) }));
  c.verificar(pronto, `primeira visita já guarda o site no aparelho${pronto ? '' : ` (${JSON.stringify(guardado)})`}`);
  c.verificar(await p.evaluate(async () => !(await (await caches.open('giotto-v1')).keys()).some((x) => /\/fotos\/|workers\.dev|:8797/.test(x.url))), 'não guarda fotos nem respostas da API');

  await p.context().setOffline(true);
  await p.reload(); await p.waitForTimeout(1500);
  c.verificar(await p.evaluate(() => /Festa no salão/.test(document.body.textContent)), 'sem internet: o site abre e mostra o evento');
  await p.evaluate(() => document.querySelector('[data-ev-aba="dia"]').click()); await p.waitForTimeout(400);
  c.verificar(await p.evaluate(() => { const t = document.body.textContent + [...document.querySelectorAll('input, textarea')].map((x) => x.value).join(' '); return /Recepção dos convidados/.test(t) && /Buscar o bolo/.test(t); }), 'sem internet: tarefas e cronograma do dia');
  await p.click('.tar-chk'); await p.waitForTimeout(500);
  c.verificar(await p.evaluate(() => document.querySelector('.ponto-sync') && document.querySelector('.ponto-sync').dataset.estado !== 'ok'), 'mudança feita sem internet aparece como não salva ainda');

  await p.context().setOffline(false);
  await p.evaluate(() => window.dispatchEvent(new Event('online')));
  c.verificar(await ate(async () => {
    const e = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
    return !!(e && e.dados.tarefas && e.dados.tarefas[0].feito === true);
  }), 'internet de volta: a tarefa marcada vai para a nuvem');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
