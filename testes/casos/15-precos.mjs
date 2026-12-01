// Preços: o admin muda a taxa de publicar (geral e de um evento só) no console, e cada evento tem o seu
// preço para os itens do catálogo, que aparece no lugar do preço da loja quando se olha pelo evento.
import { caso, pagina, entrar, api, admin, novaConta, novoEvento, ate, SITE, CHAVE_ADMIN } from '../lib.mjs';

const situacao = (conta, ev) => api('/pagamentos/situacao', { metodo: 'POST', chave: conta.token, corpo: { evento: ev } });

export default async function () {
  const c = caso('preços');
  const padrao = (await api('/config')).j.preco_evento_centavos;
  c.verificar(padrao === 2990, 'sem ajuste, vale a taxa do wrangler.toml (R$ 29,90)');

  // API: taxa geral
  const dono = await novaConta('Precos');
  c.verificar((await api('/admin/config', { metodo: 'PUT', chave: dono.token, corpo: { preco_evento_centavos: 100 } })).status === 403, 'quem não é admin não muda a taxa');
  c.verificar((await admin('/admin/config', { metodo: 'PUT', corpo: { preco_evento_centavos: 50 } })).status === 400, 'taxa abaixo de R$ 1,00 é recusada');
  c.verificar((await admin('/admin/config', { metodo: 'PUT', corpo: { preco_evento_centavos: 4990 } })).status === 200, 'admin muda a taxa geral');
  c.verificar((await api('/config')).j.preco_evento_centavos === 4990, 'a taxa nova vale para todos na hora');

  // API: taxa de um evento só
  const ev = await novoEvento(dono, { nome: 'Festa com preço', data: '2031-08-01' });
  c.verificar((await situacao(dono, ev)).j.preco_centavos === 4990, 'evento sem taxa própria usa a geral');
  c.verificar((await admin(`/admin/eventos/${ev}`, { metodo: 'PUT', corpo: { preco_centavos: 1990 } })).status === 200, 'admin dá uma taxa só para o evento');
  c.verificar((await situacao(dono, ev)).j.preco_centavos === 1990, 'quem organiza vê a taxa do evento');
  await api('/pagamentos/aviso', { metodo: 'POST', chave: dono.token, corpo: { evento: ev } });
  const pg = () => admin('/admin/pagamentos').then((r) => r.j.find((p) => p.evento_id === ev && p.status === 'pendente'));
  c.verificar((await pg()).valor_centavos === 1990, 'o aviso de Pix registra a taxa do evento');
  await admin(`/admin/eventos/${ev}`, { metodo: 'PUT', corpo: { preco_centavos: 2500 } });
  c.verificar((await pg()).valor_centavos === 2500, 'mudar a taxa atualiza o aviso que ainda está pendente');
  c.verificar((await admin('/admin/eventos')).j.find((e) => e.id === ev).preco_centavos === 2500, 'a lista do console mostra a taxa do evento');
  await admin(`/admin/eventos/${ev}`, { metodo: 'PUT', corpo: { preco_centavos: null } });
  c.verificar((await situacao(dono, ev)).j.preco_centavos === 4990, 'tirar a taxa própria volta para a geral');
  await api('/pagamentos/cancelar', { metodo: 'POST', chave: dono.token, corpo: { evento: ev } });

  // Console: mudar a taxa geral pelo formulário
  const a = await pagina({ viewport: { width: 1100, height: 900 } });
  await entrar(a, { token: CHAVE_ADMIN, usuario: { nome: 'Admin', email: '' } }, '#inicio');
  await a.goto(SITE + 'admin.html');
  await a.waitForSelector('#adm-taxa-v', { timeout: 15000 });
  c.verificar(await a.inputValue('#adm-taxa-v') === '49,90', 'o console mostra a taxa atual');
  await a.fill('#adm-taxa-v', '39,90');
  await a.click('#adm-taxa [type=submit]');
  c.verificar(await ate(async () => (await api('/config')).j.preco_evento_centavos === 3990), 'salvar no console muda a taxa (R$ 39,90)');
  await a.click('[data-taxa-padrao]');
  c.verificar(await ate(async () => (await api('/config')).j.preco_evento_centavos === 2990), '"Voltar para R$ 29,90" tira o ajuste');
  c.verificar(!a.erros.length, `console sem erros${a.erros.length ? `: ${a.erros[0]}` : ''}`);
  await a.context().close();

  // Site: a página do evento cobra a taxa própria, inclusive no Pix copia e cola
  await admin(`/admin/eventos/${ev}`, { metodo: 'PUT', corpo: { preco_centavos: 1990 } });
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa com preço', data: '2031-08-01', atualizado_em: new Date().toISOString(),
    escolhas: [{ id: 'plenitude', cat: 'espacos', nome: 'Espaço Plenitude', status: 'opcao', valor: 1100 },
      { id: 'kazara', cat: 'espacos', nome: 'Kazara', status: 'opcao', valor: 950 }],
  } });
  const p = await pagina();
  await entrar(p, dono, `#evento/${ev}`);
  const temTexto = (re) => ate(async () => re.test(await p.evaluate(() => document.body.textContent)), 10000);
  c.verificar(await temTexto(/19,90\s*por este evento/), 'publicar mostra a taxa do evento (R$ 19,90)');
  const cc = await p.evaluate(() => (document.querySelector('#pix-qr') || {}).dataset?.cc || '');
  c.verificar(cc.includes('540519.90'), 'o Pix copia e cola já vem com R$ 19,90');

  // Preço do catálogo para este evento
  c.verificar(await temTexto(/1\.100\s*para este evento/), 'a opção mostra o valor do evento no lugar do preço da loja');
  await p.evaluate(() => document.querySelector('[data-acao="esc-entrar"][data-cat="espacos"]').click());
  const card = 'article:has([data-abrir="plenitude"])';
  const noCard = await ate(async () => /1\.100\s*para Festa com preço/.test(await p.evaluate((s) => (document.querySelector(`${s} .preco-ev`) || {}).textContent || '', card)), 10000);
  c.verificar(noCard, 'no catálogo, escolhendo para o evento, o cartão mostra o valor do evento');
  await p.evaluate(() => document.querySelector('[data-acao="esc-comparar"]').click());
  await p.waitForSelector('#comparar[open]', { timeout: 5000 }).catch(() => {});
  const linha = await p.evaluate(() => [...document.querySelectorAll('#comparar tr')].map((tr) => tr.textContent).find((t) => t.includes('Para Festa com preço')) || '');
  c.verificar(/1\.100/.test(linha) && /950/.test(linha), 'o comparar tem a linha com o valor de cada um para o evento');
  const melhor = await p.evaluate(() => { const tr = [...document.querySelectorAll('#comparar tr')].find((x) => x.textContent.includes('Para Festa com preço')); return tr ? (tr.querySelector('td.melhor') || {}).textContent || '' : ''; });
  c.verificar(/950/.test(melhor), 'o menor valor para o evento fica em destaque');
  c.verificar(!p.erros.length, `site sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  await admin(`/admin/eventos/${ev}`, { metodo: 'PUT', corpo: { preco_centavos: null } });
  return c;
}
