// "Da agenda": no celular com Chrome (Android), escolher convidados da agenda traz nome e WhatsApp, sem repetir
// quem já está na lista. Onde o navegador não tem a agenda, o botão não aparece.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, ate } from '../lib.mjs';

// Agenda falsa, no formato do navegador: cada contato com listas de nomes e telefones.
const AGENDA = [
  { name: ['Tia Rosa'], tel: ['(63) 3215-0000', '+55 63 99999-1111'] },
  { name: ['Vizinho João'], tel: [] },
  { name: ['Ana Prima'], tel: ['63 98888-2222'] },
  { name: [''], tel: ['63 97777-3333'] },
];

export default async function () {
  const c = caso('convidados da agenda');
  const dono = await novaConta('Agenda');
  const ev = await novoEvento(dono, { nome: 'Festa da agenda', data: '2031-08-01' });
  await publicar(ev);
  const r = await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa da agenda', data: '2031-08-01', atualizado_em: new Date().toISOString(), convidados: [{ id: 'c1', nome: 'Ana Prima' }],
  } });
  c.verificar(r.status === 200, 'evento com um convidado');

  {
    const p = await pagina();
    await entrar(p, dono, `#evento/${ev}`);
    await p.evaluate(() => document.querySelector('[data-ev-aba="convidados"]').click()); await p.waitForTimeout(400);
    c.verificar(!(await p.$('[data-acao="conv-agenda"]')) && !!(await p.$('.conv-fixo [data-acao="conv-colar-abrir"]')), 'navegador sem agenda: sem o botão, "Colar lista" fica no lugar');
    await p.context().close();
  }

  const p = await pagina({ viewport: { width: 320, height: 700 } });
  await p.addInitScript((agenda) => {
    window.ContactsManager = function () {};
    Object.defineProperty(Navigator.prototype, 'contacts', { configurable: true, get: () => ({
      getProperties: async () => ['name', 'tel'],
      select: async (props, opts) => { window.__pedido = { props, opts }; return agenda; },
    }) });
  }, AGENDA);
  await entrar(p, dono, `#evento/${ev}`);
  await p.evaluate(() => document.querySelector('[data-ev-aba="convidados"]').click()); await p.waitForTimeout(400);
  const b = await p.$('.conv-fixo [data-acao="conv-agenda"]');
  c.verificar(!!b && await b.isVisible(), 'celular com agenda: botão "Da agenda" na barra de baixo');
  const colar = await p.$$('[data-acao="conv-colar-abrir"]');
  c.verificar((await Promise.all(colar.map((x) => x.isVisible()))).some(Boolean), 'celular com agenda: "Colar lista" continua à mão');
  await b.click(); await p.waitForTimeout(600);
  c.verificar(await p.evaluate(() => !!window.__pedido && window.__pedido.opts.multiple && window.__pedido.props.includes('tel')), 'pede nome e telefone, vários de uma vez');
  c.verificar(/2 convidados adicionados \(1 já estava na lista\)/.test(await p.textContent('body')), 'avisa quantos entraram e quantos já estavam');
  let lista = [];
  c.verificar(await ate(async () => {
    const e = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
    lista = (e && e.dados.convidados) || [];
    return lista.length === 3;
  }), `lista com 3 (o repetido e o sem nome ficam de fora)${lista.length === 3 ? '' : `: ${JSON.stringify(lista.map((x) => x.nome))}`}`);
  const rosa = lista.find((x) => x.nome === 'Tia Rosa'); const joao = lista.find((x) => x.nome === 'Vizinho João');
  c.verificar(!!rosa && rosa.telefone === '+55 63 99999-1111', `entre fixo e celular, fica o celular (WhatsApp)${rosa ? `: ${rosa.telefone}` : ''}`);
  c.verificar(!!joao && joao.telefone === '', 'contato sem telefone entra só com o nome');
  c.verificar(lista.filter((x) => x.nome === 'Ana Prima').length === 1, 'quem já estava na lista não repete');
  const fora = () => p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && b.right > innerWidth + 1; })
    .slice(0, 3).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`));
  let f = await fora();
  c.verificar(!f.length, `320px: nada passa da tela${f.length ? ` (${f.join(', ')})` : ''}`);
  // Letra mais larga (a fonte do Ubuntu, a do sistema enquanto a do site carrega, ou letra maior no celular).
  await p.addStyleTag({ content: '*{font-family:"DejaVu Sans",Verdana,sans-serif !important}' }); await p.waitForTimeout(200);
  f = await fora();
  c.verificar(!f.length, `320px com letra mais larga: nada passa da tela${f.length ? ` (${f.join(', ')})` : ''}`);
  const cortados = await p.evaluate(() => [...document.querySelectorAll('.conv-fixo .btn, .ev-topo .btn, .aba-cab .btn')]
    .filter((b) => b.offsetWidth && b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent.trim()));
  c.verificar(!cortados.length, `320px com letra mais larga: nenhum botão com o texto cortado${cortados.length ? ` (${cortados.join(', ')})` : ''}`);
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  if (process.env.TESTE_FOTOS) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/agenda.png` });
  await p.context().close();
  return c;
}
