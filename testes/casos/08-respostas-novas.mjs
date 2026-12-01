// Respostas novas ao convite: selo no cartão do evento, destaque em Convidados e some depois de ver.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, SITE } from '../lib.mjs';

const responder = (ev, nome) => api(`/dados/confirmacoes/r-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, { metodo: 'PUT', corpo: { evento: ev, nome, resposta: 'sim', adultos: 1 } });
const selo = (p) => p.evaluate(() => { const b = document.querySelector('.ev-novas'); return b ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });

export default async function () {
  const c = caso('respostas novas');
  const a = await novaConta('Novas');
  const ev = await novoEvento(a, { nome: 'Festa das Respostas', data: '2030-12-01', convite: { titulo: 'Festa das Respostas' } });
  await publicar(ev);
  await responder(ev, 'Antiga Um'); await responder(ev, 'Antiga Dois');

  const p = await pagina();
  await entrar(p, a, '#eventos');
  await p.waitForTimeout(1200);
  c.verificar(!(await selo(p)), 'na primeira vez, o que já existia conta como visto (sem selo)');

  await new Promise((r) => setTimeout(r, 1100));
  await responder(ev, 'Nova Pessoa');
  await p.reload(); await p.waitForTimeout(2500);
  c.verificar(/1 resposta nova/.test(await selo(p)), `selo no cartão: "${await selo(p)}"`);
  if (process.env.TESTE_FOTOS) { await (await p.$('.ev-card')).screenshot({ path: `${process.env.TESTE_FOTOS}/novas-cartao.png` }); }

  await p.click('.ev-novas'); await p.waitForTimeout(1500);
  c.verificar(await p.evaluate(() => location.hash.startsWith('#evento/')), 'o selo abre o evento');
  const destacadas = await p.$$eval('.ct-linha.nova', (xs) => xs.map((x) => x.textContent.replace(/\s+/g, ' ')));
  if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('.ct-linha.nova').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/novas-lista.png` }); }
  c.verificar(destacadas.length === 1 && /Nova Pessoa/.test(destacadas[0]) && /nova/i.test(destacadas[0]), 'em Convidados, só a resposta nova fica destacada');

  await p.goto(SITE + '#eventos'); await p.waitForTimeout(1500);
  c.verificar(!(await selo(p)), 'depois de ver, o selo some');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
