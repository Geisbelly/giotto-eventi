// O HTML próprio do convite (feito pelo organizador) não pode rodar código para quem abre o convite.
import { caso, pagina, novaConta, novoEvento, publicar, SITE } from '../lib.mjs';

const CARGAS = {
  'fuga de <style> dentro de <svg>': '<svg><style>&lt;/style&gt;&lt;img src=x onerror="window.__pwn=1"&gt;</style></svg><h1>{{titulo}}</h1>{{conteudo}}',
  'mXSS em atributo': '<svg></p><style><a id="</style><img src=x onerror=window.__pwn=1>"></a></style></svg>{{conteudo}}',
  'mXSS com <math>': '<math><mtext><table><mglyph><style><img src=x onerror=window.__pwn=1></style></mglyph></table></mtext></math>{{conteudo}}',
  'onerror direto': '<img src=x onerror="window.__pwn=1">{{conteudo}}',
  'link javascript:': '<a id="lnk" href=" javascript:window.__pwn=1">x</a>{{conteudo}}',
  '<script>': '<script>window.__pwn=1</script>{{conteudo}}',
  'iframe srcdoc': '<iframe srcdoc="<script>parent.__pwn=1</script>"></iframe>{{conteudo}}',
};

export default async function () {
  const c = caso('injeção de código no convite');
  const dono = await novaConta('Org');
  const casos = [...Object.entries(CARGAS).map(([n, html]) => [n, { titulo: 'T', paginas: [{ id: 'p1', titulo: 'Pagina', texto: 'oi', modelo_html: html }] }, '#pagina']),
    ['modelo principal do convite', { titulo: 'T', modelo_html: CARGAS['fuga de <style> dentro de <svg>'].replace('{{conteudo}}', '{{confirmacao}}') }, '']];
  for (const [nome, convite, rota] of casos) {
    const ev = await novoEvento(dono, { nome: 'Teste', data: '2030-08-01', convite });
    await publicar(ev);
    const p = await pagina();
    await p.goto(`${SITE}convite.html?e=${ev}${rota}`); await p.waitForTimeout(1500);
    await p.evaluate(() => { for (const r of [document, ...[...document.querySelectorAll('*')].filter((h) => h.shadowRoot).map((h) => h.shadowRoot)]) { const l = r.getElementById && r.getElementById('lnk'); if (l) l.click(); } });
    await p.waitForTimeout(300);
    c.verificar(!(await p.evaluate(() => window.__pwn)), `barrado: ${nome}`);
    await p.context().close();
  }
  return c;
}
