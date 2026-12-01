// Organizar junto: o dono adiciona outra conta pelo e-mail; ela vê e edita; regras de quem adiciona, tira e sai.
import { caso, pagina, entrar, api, admin, novaConta, novoEvento, SITE, SENHA } from '../lib.mjs';

const eventosDe = async (c) => (await api('/dados/eventos', { chave: c.token })).j;
const nomes = (p) => p.evaluate(() => [...document.querySelectorAll('#lista .ev-card .ev-tit strong')].map((h) => h.textContent.trim()));

export default async function () {
  const c = caso('organizar junto');
  const dono = await novaConta('Dona'), bia = await novaConta('Bia'), ze = await novaConta('Ze');
  const ev = await novoEvento(dono, { nome: 'Festa a Quatro Mãos', data: '2031-04-01' });
  const put = (conta, nome) => api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: conta.token, corpo: { id: ev, nome, data: '2031-04-01', atualizado_em: new Date().toISOString() } });
  const add = (conta, email) => api(`/organizadores/${ev}`, { metodo: 'POST', chave: conta.token, corpo: { email } });
  const tirar = (conta, uid) => api(`/organizadores/${ev}/remover`, { metodo: 'POST', chave: conta.token, corpo: { usuario_id: uid } });

  // Antes de ser adicionada
  c.verificar(!(await eventosDe(bia)).some((x) => x.id === ev) && (await put(bia, 'x')).status === 403, 'sem ser adicionada, Bia não vê nem edita');

  // Regras de adicionar
  c.verificar((await add(dono, 'ninguem@nao.existe')).status === 404, 'e-mail sem conta: 404');
  c.verificar((await add(dono, dono.email)).status === 409, 'não adiciona a própria dona');
  c.verificar((await add(dono, bia.email)).status === 201, 'dona adiciona Bia pelo e-mail');
  c.verificar((await add(dono, bia.email)).status === 409, 'não adiciona duas vezes');
  c.verificar((await add(bia, ze.email)).status === 403, 'só quem criou adiciona pessoas');

  // Bia organiza junto
  const daBia = (await eventosDe(bia)).find((x) => x.id === ev);
  c.verificar(daBia && daBia.conta.papel === 'organizador', 'evento aparece para Bia como "organizador"');
  c.verificar((await put(bia, 'Festa editada pela Bia')).status === 200 && (await eventosDe(dono)).find((x) => x.id === ev).dados.nome === 'Festa editada pela Bia', 'Bia edita e a dona vê a mudança');
  c.verificar((await api(`/convite/${ev}`, { chave: bia.token })).status === 200, 'Bia vê a prévia do convite em rascunho');
  c.verificar((await api(`/dados/confirmacoes?evento=${ev}`, { chave: bia.token })).status === 200, 'Bia lê as respostas');

  // Ze continua de fora
  c.verificar((await put(ze, 'invadido')).status === 403 && (await api(`/dados/confirmacoes?evento=${ev}`, { chave: ze.token })).status === 403
    && (await api(`/organizadores/${ev}`, { chave: ze.token })).status === 403 && (await api(`/convite/${ev}`, { chave: ze.token })).status === 402, 'quem não foi adicionado continua sem acesso');

  // Tirar e sair
  const uidBia = bia.usuario.id, uidDono = dono.usuario.id;
  c.verificar((await tirar(bia, uidDono)).status === 403, 'Bia não tira a dona');
  c.verificar((await tirar(bia, uidBia)).status === 200 && (await put(bia, 'y')).status === 403, 'Bia sai e perde o acesso');
  await add(dono, bia.email);
  c.verificar((await tirar(dono, uidBia)).status === 200 && !(await eventosDe(bia)).some((x) => x.id === ev), 'dona tira Bia e o evento some da conta dela');

  // Excluir a conta de quem organiza junto limpa a participação
  const lu = await novaConta('Lu');
  await add(dono, lu.email);
  await api('/conta/excluir', { metodo: 'POST', chave: lu.token, corpo: { senha: SENHA } });
  const lista = (await api(`/organizadores/${ev}`, { chave: dono.token })).j.organizadores;
  c.verificar(lista.length === 1 && lista[0].dono, 'conta excluída sai da lista de quem organiza');

  // Telas: a dona adiciona pelo formulário; Bia vê o evento e sai
  {
    const p = await pagina();
    await entrar(p, dono, `#evento/${ev}`);
    await p.waitForSelector('#pg-org .org-add', { timeout: 8000 }).catch(() => {});
    await p.fill('#pg-org input[name=email]', bia.email);
    await p.click('#pg-org .org-add [type=submit]'); await p.waitForTimeout(1200);
    c.verificar(/Bia/.test(await p.textContent('#pg-org')), 'pelo site, a dona adiciona Bia e ela aparece na lista');
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('#pg-org').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/org-dona.png` }); }
    c.verificar(!p.erros.length, `sem erros (dona)${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }
  {
    const p = await pagina();
    p.on('dialog', (d) => d.accept());
    await entrar(p, bia, '#eventos');
    c.verificar((await nomes(p)).includes('Festa editada pela Bia') && /organizando junto/.test(await p.textContent('#lista')), 'Bia vê o evento com "organizando junto"');
    await p.goto(SITE + `#evento/${ev}`); await p.waitForTimeout(1500);
    await p.waitForSelector('#pg-org [data-acao="org-sair"]', { timeout: 8000 }).catch(() => {});
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('#pg-org').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/org-bia.png` }); }
    await p.click('#pg-org [data-acao="org-sair"]'); await p.waitForTimeout(1500);
    await p.reload(); await p.waitForTimeout(2000);
    c.verificar(!(await nomes(p)).includes('Festa editada pela Bia'), 'depois de sair, o evento some do aparelho da Bia');
    c.verificar(!p.erros.length, `sem erros (Bia)${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }
  return c;
}
