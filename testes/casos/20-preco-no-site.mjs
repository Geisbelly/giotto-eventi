// A taxa que o admin muda aparece em todo o site, inclusive na página inicial (que antes tinha R$ 29,90 fixo
// e só buscava o preço ao abrir o formulário de conta). E o rodapé fica centralizado em todas as telas,
// inclusive nas páginas de Termos e Privacidade.
import { caso, pagina, entrar, admin, novaConta, novoEvento, ate, SITE } from '../lib.mjs';

const precos = (p) => p.evaluate(() => [...document.querySelectorAll('[data-preco]')].map((el) => el.textContent.replace(/\s+/g, ' ').trim()));
const taxa = (c) => admin('/admin/config', { metodo: 'PUT', corpo: { preco_evento_centavos: c } });

export default async function () {
  const c = caso('preço em todo o site');
  await taxa(4590);

  // Visitante na página inicial, sem abrir nada
  const v = await pagina();
  await entrar(v, null, '#inicio');
  c.verificar(await ate(async () => { const ps = await precos(v); return ps.length >= 3 && ps.every((x) => x === 'R$ 45,90'); }, 10000),
    'a página inicial mostra a taxa atual (R$ 45,90) em todos os lugares, sem abrir o formulário de conta');
  c.verificar(!(await v.evaluate(() => /29,90/.test(document.querySelector('#inicio').textContent))), 'o R$ 29,90 fixo não aparece mais');

  // Página aberta enquanto o admin muda: ao voltar para a aba, atualiza
  await taxa(3590);
  await v.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  c.verificar(await ate(async () => (await precos(v)).every((x) => x === 'R$ 35,90'), 10000), 'com a página aberta, ao voltar para a aba a taxa nova aparece');
  await v.reload(); await v.waitForTimeout(300);
  c.verificar((await precos(v)).every((x) => x === 'R$ 35,90'), 'ao recarregar, já abre com a última taxa conhecida');

  // Rodapé centralizado no catálogo e na página inicial
  const alinh = () => v.evaluate(() => getComputedStyle(document.querySelector('footer.rodape')).textAlign);
  c.verificar(await alinh() === 'center', 'rodapé centralizado na página inicial');
  await v.goto(SITE + '#espacos'); await v.waitForTimeout(600);
  c.verificar(await alinh() === 'center', 'rodapé centralizado no catálogo');
  const centro = await v.evaluate(() => { const p = document.querySelector('.rodape-links'); const r = p.getBoundingClientRect(); return Math.abs((r.left + r.right) / 2 - document.documentElement.clientWidth / 2); });
  c.verificar(centro < 4, 'a linha dos links do rodapé fica no meio da tela');
  for (const pg of ['termos.html', 'privacidade.html']) {
    await v.goto(SITE + pg); await v.waitForTimeout(300);
    c.verificar(await v.evaluate(() => getComputedStyle(document.querySelector('.doc-pe')).textAlign) === 'center', `rodapé centralizado em ${pg}`);
  }
  await v.context().close();

  // Logado: lista de eventos e tela de publicar usam a taxa atual
  const dono = await novaConta('PrecoSite');
  const ev = await novoEvento(dono, { nome: 'Festa com taxa nova', data: '2031-12-01' });
  const p = await pagina();
  await entrar(p, dono, '#eventos');
  await p.click('#btn-config'); await p.waitForTimeout(500);
  c.verificar(await ate(async () => /publicar custa R\$\s*35,90/.test(await p.evaluate(() => document.querySelector('#config').textContent)), 8000), 'em Sua conta, "publicar custa R$ 35,90"');
  await p.keyboard.press('Escape');
  await p.goto(`${SITE}#evento/${ev}`);
  c.verificar(await ate(async () => /35,90\s*por este evento/.test(await p.evaluate(() => document.body.textContent)), 10000), 'a tela de publicar cobra R$ 35,90');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  await taxa(null);
  return c;
}
