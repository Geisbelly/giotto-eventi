// Páginas estáticas do catálogo (para o Google): uma por local, índice e sitemap; dados atuais, acessíveis e levando ao app.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { caso, pagina, SITE } from '../lib.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const escHtml = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const dados = () => [...JSON.parse(readFileSync(join(RAIZ, 'data/locais.json'), 'utf8')).locais.map((l) => ({ ...l, cat: 'espacos' })),
  ...JSON.parse(readFileSync(join(RAIZ, 'data/fornecedores.json'), 'utf8')).itens].filter((l) => l.id && !l.removido);
const arq = (id) => join(RAIZ, 'locais', `${id}.html`);

export default async function () {
  const c = caso('páginas do catálogo');
  const todos = dados();
  const faltam = todos.filter((l) => !existsSync(arq(l.id)));
  c.verificar(!faltam.length, `uma página para cada um dos ${todos.length} locais${faltam.length ? ` (faltam ${faltam.map((l) => l.id).join(', ')}: rode python3 scripts/paginas_catalogo.py)` : ''}`);
  const velhas = todos.filter((l) => existsSync(arq(l.id)) && !readFileSync(arq(l.id), 'utf8').includes(escHtml(l.nome)));
  c.verificar(!velhas.length, `páginas com os dados atuais${velhas.length ? ` (rode python3 scripts/paginas_catalogo.py: ${velhas.map((l) => l.id).join(', ')})` : ''}`);
  const rMinusculo = todos.filter((l) => existsSync(arq(l.id)) && /\br\$/.test(readFileSync(arq(l.id), 'utf8')));
  c.verificar(!rMinusculo.length, `preço escrito como "R$" em todas as páginas${rMinusculo.length ? ` (erro em ${rMinusculo.map((l) => l.id).join(', ')})` : ''}`);
  const sm = readFileSync(join(RAIZ, 'sitemap.xml'), 'utf8');
  c.verificar(todos.every((l) => sm.includes(`locais/${l.id}.html`)) && sm.includes('/locais/</loc>'), 'sitemap.xml lista o índice e todas as páginas');

  const amostra = [todos.find((l) => l.id === 'arena-42') || todos.find((l) => l.cat === 'espacos'), todos.find((l) => l.cat !== 'espacos')];
  for (const l of amostra) {
    for (const [w, tema] of [[320, 'light'], [1280, 'dark']]) {
      // bypassCSP: a regra de segurança das páginas barra o script do axe-core injetado pelo teste.
      const p = await pagina({ viewport: { width: w, height: 800 }, colorScheme: tema, bypassCSP: true });
      await p.goto(`${SITE}locais/${l.id}.html`); await p.waitForTimeout(500);
      const info = await p.evaluate(() => ({
        titulo: document.title, h1: (document.querySelector('h1') || {}).textContent, desc: (document.querySelector('meta[name="description"]') || {}).content || '',
        canon: (document.querySelector('link[rel="canonical"]') || {}).href || '', ld: (document.querySelector('script[type="application/ld+json"]') || {}).textContent || '',
        larga: document.documentElement.scrollWidth > innerWidth + 1,
      }));
      let ld = null; try { ld = JSON.parse(info.ld); } catch { /* inválido */ }
      if (w === 320) {
        c.verificar(info.titulo.includes(l.nome) && info.h1 === l.nome && info.desc.length > 60 && info.canon.endsWith(`/locais/${l.id}.html`), `${l.id}: título, descrição e endereço canônico`);
        c.verificar(ld && ['EventVenue', 'LocalBusiness'].includes(ld['@type']) && ld.address && ld.address.addressLocality === 'Palmas', `${l.id}: dados estruturados válidos (${ld && ld['@type']})`);
      }
      c.verificar(!info.larga, `${l.id} (${w}px, ${tema === 'dark' ? 'escuro' : 'claro'}): nada passa da tela`);
      const erros = p.erros.slice();
      await p.addScriptTag({ content: AXE }).catch(() => {});
      const v = await p.evaluate(async () => (window.axe ? (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] } })).violations.map((x) => x.id) : null));
      if (v) c.verificar(!v.length, `${l.id} (${w}px, ${tema === 'dark' ? 'escuro' : 'claro'}): acessível${v.length ? `: ${v.join(', ')}` : ''}`);
      c.verificar(!erros.length, `${l.id}: sem erros${erros.length ? `: ${erros[0]}` : ''}`);
      if (process.env.TESTE_FOTOS && w === 320) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/pl-${l.id}.png`, fullPage: true });
      await p.context().close();
    }
  }
  {
    const l = amostra[0];
    const p = await pagina();
    await p.goto(`${SITE}locais/${l.id}.html`); await p.waitForTimeout(400);
    await p.click('.pl-cta a'); await p.waitForTimeout(2000);
    c.verificar(await p.evaluate((n) => { const d = document.querySelector('#detalhe'); return !!(d && d.open && d.textContent.includes(n)); }, l.nome), '"Ver no Giotto Eventi" abre o local no app');
    await p.goto(`${SITE}locais/`); await p.waitForTimeout(400);
    c.verificar((await p.$$('.pl-rel a')).length === todos.length, `índice lista os ${todos.length} locais`);
    await p.goto(SITE + '#espacos'); await p.waitForTimeout(800);
    c.verificar(!!(await p.$('.rodape-links a[href="locais/"]')), 'rodapé do app tem o link para as páginas');
    await p.context().close();
  }
  return c;
}
