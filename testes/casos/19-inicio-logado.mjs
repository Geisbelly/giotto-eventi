// Página inicial também para quem está logado: o logo leva a ela, o menu dela tem "Meus eventos" e os
// convites de cadastro viram atalhos (ir para os eventos, criar um evento).
import { caso, pagina, entrar, novaConta, SITE } from '../lib.mjs';

const visivel = (p, sel) => p.evaluate((s) => { const el = document.querySelector(s); return !!el && !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }, sel);

export default async function () {
  const c = caso('página inicial com conta');

  // Visitante: como antes
  const v = await pagina();
  await entrar(v, null, '#inicio');
  c.verificar(await visivel(v, '#inicio .ini-ctas [data-acao="conta-modo"]') && !(await visivel(v, '#inicio .ini-ctas a[href="#eventos"]')), 'visitante vê "Criar conta grátis", sem o atalho de eventos');
  c.verificar(!(await v.evaluate(() => /Meus eventos/.test(document.querySelector('#nav-principal').textContent))), 'o menu do visitante não tem "Meus eventos"');
  await v.context().close();

  // Logado
  const conta = await novaConta('Inicio');
  const p = await pagina({ viewport: { width: 1100, height: 900 } });
  await entrar(p, conta, '#espacos');
  c.verificar(await p.getAttribute('#marca', 'href') === '#inicio', 'logado, o logo leva à página inicial');
  await p.click('#marca');
  await p.waitForTimeout(600);
  c.verificar(await visivel(p, '#inicio-tit'), 'a página inicial abre para quem está logado');
  c.verificar(await visivel(p, '#inicio .ini-ctas a[href="#eventos"]') && !(await visivel(p, '#inicio .ini-ctas [data-acao="conta-modo"]')),
    'no topo, "Ir para meus eventos" no lugar de "Criar conta grátis"');
  c.verificar(!(await p.evaluate(() => [...document.querySelectorAll('#inicio a, #inicio button')].some((b) => b.offsetWidth && /sem cadastro|Criar conta/.test(b.textContent)))),
    'nenhum botão visível fala em criar conta ou "sem cadastro"');
  c.verificar(/Explore o catálogo/.test(await p.evaluate(() => [...document.querySelectorAll('.ini-faixa h2')].filter((h) => h.offsetWidth).map((h) => h.textContent).join())), 'a faixa do catálogo fala com quem já tem conta');
  const nav = await p.evaluate(() => document.querySelector('#nav-principal').textContent);
  c.verificar(/Como funciona/.test(nav) && /Meus eventos/.test(nav), 'o menu da página inicial tem as seções e "Meus eventos"');
  await p.evaluate(() => document.querySelector('#inicio [data-logado][data-acao="novo-evento"]').click());
  await p.waitForTimeout(500);
  c.verificar(await p.evaluate(() => document.querySelector('#editor').open), '"Criar um evento", em Preço simples, abre o evento novo');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.click('#inicio .ini-ctas a[href="#eventos"]');
  await p.waitForTimeout(500);
  c.verificar(await p.evaluate(() => location.hash) === '#eventos', '"Ir para meus eventos" leva aos eventos');

  // Sem endereço, quem está logado continua abrindo o catálogo
  await p.goto(SITE); await p.waitForTimeout(800);
  c.verificar(!(await visivel(p, '#inicio-tit')), 'sem endereço, logado abre o catálogo (como antes)');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
