// Console de admin: eventos dos clientes separados dos eventos da administração (contas admin e antigos sem dono).
// Os rascunhos da administração não contam como "possíveis vendas".
import { caso, pagina, entrar, admin, novaConta, novoEvento, SITE } from '../lib.mjs';

export default async function () {
  const c = caso('admin: eventos de clientes e da administração');
  const antes = (await admin('/admin/resumo')).j.eventos;
  const cliente = await novaConta('Cliente');
  const evCli = await novoEvento(cliente, { nome: 'Aniversário do cliente', data: '2031-11-01' });
  const adm = await novaConta('Gestora');
  c.verificar((await admin(`/admin/usuarios/${adm.usuario.id}`, { metodo: 'PUT', corpo: { papel: 'admin' } })).status === 200, 'conta promovida a admin');
  const evAdm = await novoEvento(adm, { nome: 'Festa da administração', data: '2031-11-02' });

  const evs = (await admin('/admin/eventos')).j;
  const g = (id) => (evs.find((e) => e.id === id) || {}).grupo;
  c.verificar(g(evCli) === 'cliente', 'evento de conta cliente vem como grupo "cliente"');
  c.verificar(g(evAdm) === 'admin', 'evento de conta admin vem como grupo "admin"');
  c.verificar(evs.every((e) => e.grupo === 'cliente' ? e.dono && e.dono.papel === 'cliente' : true), 'só eventos com dono cliente ficam no grupo de clientes');
  const depois = (await admin('/admin/resumo')).j.eventos;
  c.verificar(depois.total === antes.total + 2 && depois.clientes.total === antes.clientes.total + 1 && depois.clientes.rascunhos === antes.clientes.rascunhos + 1,
    'o resumo conta os eventos de clientes à parte (o da administração fica fora)');

  const p = await pagina({ viewport: { width: 1100, height: 900 } });
  await entrar(p, adm, '#inicio');
  await p.goto(SITE + 'admin.html');
  await p.waitForSelector('.adm-kpis', { timeout: 15000 });
  const hoje = await p.textContent('#adm');
  c.verificar(/Rascunhos de clientes/.test(hoje) && /Últimos eventos de clientes/.test(hoje), 'a aba Hoje fala de clientes');
  const ult = await p.evaluate(() => (document.querySelector('[aria-labelledby="ult-tit"]') || {}).textContent || '');
  c.verificar(ult.includes('Aniversário do cliente') && !ult.includes('Festa da administração'), '"Últimos eventos de clientes" não mostra o evento da administração');

  await p.click('[data-aba="eventos"]');
  await p.waitForSelector('#ev-cli');
  const sec = (id) => p.evaluate((x) => document.querySelector(`[aria-labelledby="${x}"]`).textContent, id);
  const cli = await sec('ev-cli'), ad = await sec('ev-adm');
  c.verificar(cli.includes('Aniversário do cliente') && !cli.includes('Festa da administração'), 'a seção "Eventos dos clientes" tem só os de clientes');
  c.verificar(ad.includes('Festa da administração') && !ad.includes('Aniversário do cliente'), 'a seção "Eventos da administração" tem os da administração');
  c.verificar(await p.evaluate(() => { const tr = [...document.querySelectorAll('[aria-labelledby="ev-adm"] tr')].find((x) => x.textContent.includes('Festa da administração')); return !!(tr && tr.querySelector('.pill.ok') && /admin/.test(tr.textContent)); }), 'o dono admin tem a etiqueta "admin"');
  const ordem = await p.evaluate(() => [...document.querySelectorAll('.adm-grupo h2')].map((h) => h.textContent.replace(/\d+/g, '').trim()));
  c.verificar(ordem[0] === 'Eventos dos clientes' && ordem[1] === 'Eventos da administração', 'clientes primeiro, administração depois');
  await p.fill('#adm-busca', 'cliente');
  await p.waitForTimeout(300);
  c.verificar(/Nenhum evento da administração com essa busca/.test(await sec('ev-adm')), 'a busca vale para as duas seções');
  c.verificar(/Contas de clientes/.test(hoje), 'o indicador de contas da aba Hoje conta só clientes');

  // Contas: clientes e administradores separados
  await p.click('[data-aba="usuarios"]');
  await p.waitForSelector('#us-cli');
  const ucli = await sec('us-cli'), uadm = await sec('us-adm');
  c.verificar(ucli.includes(cliente.email) && !ucli.includes(adm.email), 'a seção "Contas de clientes" tem só clientes');
  c.verificar(uadm.includes(adm.email) && /\(você\)/.test(uadm) && !uadm.includes(cliente.email), '"Administradores" tem a conta admin, marcada como "(você)"');
  await p.click(`[data-papel="${cliente.usuario.id}"]`);
  c.verificar(await p.waitForFunction((e) => (document.querySelector('[aria-labelledby="us-adm"]') || {}).textContent?.includes(e), cliente.email, { timeout: 5000 }).then(() => true, () => false),
    '"Tornar admin" passa a conta para Administradores');
  await p.click(`[data-papel="${cliente.usuario.id}"]`);
  c.verificar(await p.waitForFunction((e) => (document.querySelector('[aria-labelledby="us-cli"]') || {}).textContent?.includes(e), cliente.email, { timeout: 5000 }).then(() => true, () => false),
    '"Tirar admin" devolve a conta para os clientes');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
