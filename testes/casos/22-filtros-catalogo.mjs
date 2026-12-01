// Filtros do catálogo: nada cortado e controles no estilo do site.
// - No celular, as linhas de categorias e de Minha lista iam só até a margem e cortavam o último botão
//   ("Alu…", "Vis…"); agora vão até a borda da tela e esmaecem só do lado que ainda tem mais.
// - O texto de exemplo da busca cabia só no computador ("o que t…" no celular).
// - Listas de escolha e caixas de seleção usavam a seta e o quadrado do navegador; agora usam os do site.
// - No tablet, os filtros abrem num painel ao lado, e tocar fora fecha.
import { caso, pagina, entrar } from '../lib.mjs';

export default async function () {
  const c = caso('filtros do catálogo');

  // Celular
  const p = await pagina({ viewport: { width: 375, height: 812 } });
  await entrar(p, null, '#espacos');
  await p.waitForTimeout(800);
  const linhas = await p.evaluate(() => ['#secoes', '#abas-mob'].map((s) => {
    const el = document.querySelector(s), r = el.getBoundingClientRect();
    return { s, esq: Math.round(r.left), dir: Math.round(r.right), maisDir: el.hasAttribute('data-mais-dir'), maisEsq: el.hasAttribute('data-mais-esq') };
  }));
  for (const l of linhas) {
    c.verificar(l.esq === 0 && l.dir === 375, `${l.s}: a linha vai de borda a borda da tela (${l.esq}–${l.dir}), sem corte na margem`);
    c.verificar(l.maisDir && !l.maisEsq, `${l.s}: no começo, esmaece só à direita (tem mais para rolar)`);
  }
  const fim = await p.evaluate(async () => {
    const el = document.querySelector('#abas-mob');
    el.scrollLeft = el.scrollWidth;
    await new Promise((r) => setTimeout(r, 150));
    return { maisDir: el.hasAttribute('data-mais-dir'), maisEsq: el.hasAttribute('data-mais-esq') };
  });
  c.verificar(!fim.maisDir && fim.maisEsq, 'rolada até o fim, a linha esmaece só à esquerda');
  c.verificar(await p.evaluate(() => document.documentElement.scrollWidth) <= 375, 'a página não rola de lado');

  const busca = await p.evaluate(() => {
    const i = document.querySelector('#f-busca'), cs = getComputedStyle(i);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    return { texto: Math.ceil(ctx.measureText(i.placeholder).width), cabe: i.clientWidth };
  });
  c.verificar(busca.texto <= busca.cabe, `o texto de exemplo da busca cabe inteiro no celular (${busca.texto}px em ${busca.cabe}px)`);

  await p.click('#btn-filtros');
  await p.waitForTimeout(400);
  const ctl = await p.evaluate(() => {
    const est = (s) => getComputedStyle(document.querySelector(s));
    return {
      selects: ['#f-tipo', '#f-evento', '#f-ordem'].map((s) => [est(s).appearance, est(s).backgroundImage.includes('svg')]),
      num: est('#f-cap').appearance,
      chk: est('#chips-rapidos .check input').appearance,
    };
  });
  c.verificar(ctl.selects.every(([a, svg]) => a === 'none' && svg), 'as listas de escolha (tipo de espaço, de evento e ordenar) usam a seta do site');
  c.verificar(ctl.num === 'textfield', 'os campos de número não mostram as setinhas do navegador');
  c.verificar(ctl.chk === 'none', 'as caixas de "O que precisa ter" são desenhadas pelo site');
  const caixa = p.locator('#chips-rapidos .check input').nth(1);
  const antes = await caixa.evaluate((i) => getComputedStyle(i).backgroundImage);
  await p.locator('#chips-rapidos .check').nth(1).click();
  await p.waitForTimeout(300);
  const depois = await caixa.evaluate((i) => [i.checked, getComputedStyle(i).backgroundImage]);
  c.verificar(depois[0] && antes === 'none' && depois[1].includes('svg'), 'marcar a caixa mostra o ✓ do site');
  c.verificar(/com esses filtros/.test(await p.textContent('#aplicados')), 'e o filtro é aplicado');
  c.verificar(!p.erros.length, `sem erros no celular${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();

  // Celular no escuro: a seta e o ✓ trocam de cor
  const e = await pagina({ viewport: { width: 375, height: 812 }, colorScheme: 'dark' });
  await entrar(e, null, '#espacos');
  await e.waitForTimeout(500);
  c.verificar(await e.evaluate(() => /c4bbb0/.test(getComputedStyle(document.documentElement).getPropertyValue('--seta-sel'))), 'no tema escuro, a seta fica clara');
  await e.context().close();

  // Tablet: painel ao lado, tocar fora fecha
  const t = await pagina({ viewport: { width: 820, height: 1100 } });
  await entrar(t, null, '#espacos');
  await t.waitForTimeout(600);
  await t.click('#btn-filtros');
  await t.waitForTimeout(400);
  const painel = await t.evaluate(() => { const r = document.querySelector('#painel-filtros').getBoundingClientRect(); return { esq: Math.round(r.left), dir: Math.round(r.right), larg: Math.round(r.width) }; });
  c.verificar(painel.dir === 820 && painel.larg <= 420, `no tablet, os filtros abrem num painel à direita (${painel.larg}px), não na tela toda`);
  c.verificar(await t.evaluate(() => getComputedStyle(document.querySelector('.filtros-fundo')).display === 'block'), 'com o catálogo escurecido atrás');
  await t.mouse.click(150, 600);
  await t.waitForTimeout(300);
  c.verificar(await t.getAttribute('#btn-filtros', 'aria-expanded') === 'false' && !(await t.evaluate(() => document.body.classList.contains('travado'))), 'tocar fora do painel fecha os filtros e solta a página');
  c.verificar(await t.evaluate(() => !document.querySelector('#detalhe').open), 'o toque fora não abre o cartão que estava atrás');
  await t.context().close();

  // Computador: filtros na lateral, sem nada sobrando de lado
  const d = await pagina({ viewport: { width: 1280, height: 900 } });
  await entrar(d, null, '#espacos');
  await d.waitForTimeout(600);
  const lat = await d.evaluate(() => { const l = document.querySelector('#painel-filtros'); return { vis: !!l.offsetWidth, sobra: l.scrollWidth - l.clientWidth, fundo: getComputedStyle(document.querySelector('.filtros-fundo')).display }; });
  c.verificar(lat.vis && lat.sobra <= 0 && lat.fundo === 'none', 'no computador, filtros na lateral, sem rolagem de lado e sem fundo escuro');
  c.verificar(!d.erros.length, `sem erros no computador${d.erros.length ? `: ${d.erros[0]}` : ''}`);
  await d.context().close();
  return c;
}
