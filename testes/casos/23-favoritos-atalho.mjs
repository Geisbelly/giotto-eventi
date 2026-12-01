// Favoritos sempre a um toque: logado, a página inicial tem atalho e a barra de baixo; no computador, link no topo.
import { caso, pagina, entrar, api, novaConta, SITE } from '../lib.mjs';

const listaFavoritos = (p) => p.evaluate(() => ({
  aba: (document.querySelector('[data-aba="favoritos"][aria-checked="true"]') || {}).dataset ? 'favoritos' : '',
  nomes: [...document.querySelectorAll('#lista article h2')].map((h) => h.textContent.trim()),
}));

export default async function () {
  const c = caso('atalho dos favoritos');
  const a = await novaConta('FavAtalho');
  for (const id of ['arena-42', 'plenitude']) await api(`/visitas/${id}`, { metodo: 'PUT', chave: a.token, corpo: { favorito: true, atualizado_em: new Date().toISOString() } });

  // Celular, logado, na página inicial
  {
    const p = await pagina();
    await entrar(p, a, '#inicio'); await p.waitForTimeout(800);
    c.verificar(await p.isVisible('#nav-baixo') && await p.isVisible('#nav-baixo [data-acao="ver-favoritos"]'), 'celular: na página inicial, logado vê a barra de baixo com Favoritos');
    c.verificar(/Meus favoritos \(2\)/.test(await p.textContent('#inicio [data-acao="ver-favoritos"]')), 'página inicial tem o atalho "Meus favoritos (2)"');
    await p.click('#inicio [data-acao="ver-favoritos"]'); await p.waitForTimeout(1200);
    const r = await listaFavoritos(p);
    c.verificar(r.aba === 'favoritos' && r.nomes.length === 2, `o atalho abre a lista de favoritos (${r.nomes.join(', ')})`);
    c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }
  // Computador, logado, na página inicial
  {
    const p = await pagina({ viewport: { width: 1280, height: 860 } });
    await entrar(p, a, '#inicio'); await p.waitForTimeout(800);
    const link = await p.$('#nav-principal [data-acao="ver-favoritos"]');
    c.verificar(!!link && /Favoritos/.test(await link.textContent()), 'computador: link "Favoritos" no topo da página inicial');
    await link.click(); await p.waitForTimeout(1200);
    c.verificar((await listaFavoritos(p)).nomes.length === 2, 'o link do topo abre os favoritos');
    await p.context().close();
  }
  // Visitante continua sem a barra de baixo na página inicial
  {
    const p = await pagina();
    await entrar(p, null, '#inicio'); await p.waitForTimeout(600);
    c.verificar(!(await p.isVisible('#nav-baixo')) && !(await p.isVisible('#inicio [data-acao="ver-favoritos"]')), 'visitante: página inicial sem barra de baixo nem atalho de favoritos');
    await p.context().close();
  }
  return c;
}
