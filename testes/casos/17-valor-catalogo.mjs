// Valor do evento digitado no catálogo: escolhendo para um evento, o detalhe da loja (e o item de uma loja)
// tem o campo "Valor para <evento>". Grava no evento; se o item ainda não está nele, entra como opção.
import { caso, pagina, entrar, api, novaConta, novoEvento, ate } from '../lib.mjs';

export default async function () {
  const c = caso('valor do evento no catálogo');
  const dono = await novaConta('ValorCat');
  const ev = await novoEvento(dono, { nome: 'Festa do Teo', data: '2031-10-01' });
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa do Teo', data: '2031-10-01', atualizado_em: new Date().toISOString(),
    escolhas: [{ id: 'plenitude', cat: 'espacos', nome: 'Espaço Plenitude', status: 'opcao' }] } });
  const nuvem = async () => (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev).dados.escolhas || [];
  const escolha = async (id, obj = '') => (await nuvem()).find((e) => e.id === id && (e.obj || '') === obj);

  const p = await pagina();
  await entrar(p, dono, `#evento/${ev}`);
  await p.evaluate(() => document.querySelector('[data-acao="esc-entrar"][data-cat="espacos"]').click());
  await p.waitForSelector('article [data-abrir="plenitude"]', { timeout: 10000 });
  const digitar = (sel, v) => p.evaluate(([s, x]) => { const i = document.querySelector(s); i.value = x; i.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);

  // Loja que já está no evento
  await p.evaluate(() => document.querySelector('article [data-abrir="plenitude"]').click());
  await p.waitForSelector('#valor-ev-loja', { timeout: 5000 }).catch(() => {});
  c.verificar(/Valor para\s*Festa do Teo/.test(await p.evaluate(() => (document.querySelector('label[for="valor-ev-loja"]') || {}).textContent || '')), 'o detalhe tem o campo "Valor para Festa do Teo"');
  await digitar('#valor-ev-loja', '1.250');
  c.verificar(await ate(async () => ((await escolha('plenitude')) || {}).valor === 1250), 'o valor vai para o evento (R$ 1.250), sem voltar à página dele');
  const doc = await nuvem();
  c.verificar(doc.length === 1 && doc[0].status === 'opcao', 'continua uma opção só, sem duplicar');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  c.verificar(await ate(async () => /1\.250\s*para Festa do Teo/.test(await p.evaluate(() => (document.querySelector('article:has([data-abrir="plenitude"]) .preco-ev') || {}).textContent || '')), 5000),
    'o cartão do catálogo já mostra R$ 1.250 para o evento');

  // Loja que ainda não está no evento: digitar o valor já adiciona
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.abrir = 'kazara'; document.body.appendChild(b); b.click(); b.remove(); });
  await p.waitForSelector('#valor-ev-loja', { timeout: 5000 }).catch(() => {});
  c.verificar(/entra no evento como opção/.test(await p.evaluate(() => document.querySelector('#detalhe').textContent)), 'avisa que digitar o valor adiciona ao evento');
  await digitar('#valor-ev-loja', '900');
  c.verificar(await ate(async () => { const e = await escolha('kazara'); return e && e.valor === 900 && e.status === 'opcao' && e.cat === 'espacos'; }), 'loja nova entra no evento como opção, com R$ 900');
  await digitar('#valor-ev-loja', '');
  c.verificar(await ate(async () => { const e = await escolha('kazara'); return e && e.valor == null; }), 'apagar o valor tira só o valor (a opção fica)');
  await digitar('#valor-ev-loja', 'abc');
  await p.waitForTimeout(400);
  c.verificar(/Não entendi o valor/.test(await p.evaluate(() => document.body.textContent)) && ((await escolha('kazara')) || {}).valor == null, 'texto que não é valor não grava e avisa');
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);

  // Item de uma loja (kit de buffet)
  await entrar(p, dono, `#evento/${ev}`);
  await p.waitForSelector('[data-acao="esc-entrar"][data-cat="buffet"]', { state: 'attached', timeout: 10000 });
  await p.evaluate(() => document.querySelector('[data-acao="esc-entrar"][data-cat="buffet"]').click());
  await p.waitForTimeout(800);
  await p.evaluate(() => { const b = document.createElement('button'); b.dataset.abrirObj = 'estacao-anime-fest'; b.dataset.obj = 'Pacotes de kit festa'; document.body.appendChild(b); b.click(); b.remove(); });
  await p.waitForSelector('#valor-ev-obj', { timeout: 5000 }).catch(() => {});
  c.verificar(await p.evaluate(() => !!document.querySelector('#valor-ev-obj')), 'o item da loja também tem o campo');
  await digitar('#valor-ev-obj', '480');
  c.verificar(await ate(async () => { const e = await escolha('estacao-anime-fest', 'Pacotes de kit festa'); return e && e.valor === 480 && e.cat === 'buffet'; }), 'o item entra no evento com o valor (R$ 480)');

  // Fora do modo de escolher, o campo não aparece
  await p.evaluate(() => { const b = document.querySelector('[data-acao="esc-sair"]'); if (b) b.click(); });
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.goto(p.url().replace(/#.*$/, '#local/plenitude')); await p.waitForTimeout(1200);
  c.verificar(await p.evaluate(() => !document.querySelector('#valor-ev-loja')), 'sem escolher para um evento, o detalhe não mostra o campo');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
