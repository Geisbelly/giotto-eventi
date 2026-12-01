// "Organizar junto" por link: o dono cria, quem abre entra (com ou sem conta), cancelar invalida, só o dono cria.
import { caso, pagina, entrar, api, novaConta, novoEvento, SITE, SENHA } from '../lib.mjs';

const link = (conta, ev) => api(`/organizadores/${ev}/link`, { metodo: 'POST', chave: conta.token, corpo: {} });
const aceitar = (conta, token) => api('/organizar/aceitar', { metodo: 'POST', chave: conta.token, corpo: { token } });
const organiza = async (conta, ev) => (await api('/dados/eventos', { chave: conta.token })).j.some((x) => x.id === ev);

export default async function () {
  const c = caso('organizar junto por link');
  const dono = await novaConta('DonaLink'), bia = await novaConta('BiaLink'), ze = await novaConta('ZeLink');
  const ev = await novoEvento(dono, { nome: 'Festa do Link', data: '2031-07-01' });

  const l1 = await link(dono, ev);
  c.verificar(l1.status === 201 && /^[A-Za-z0-9_-]{20,}$/.test(l1.j.token) && l1.j.dias === 7, 'dona cria um link (vale 7 dias)');
  c.verificar((await link(ze, ev)).status === 403, 'quem não organiza não cria link');
  c.verificar((await aceitar(bia, l1.j.token)).status === 201 && await organiza(bia, ev), 'Bia aceita o link e passa a organizar');
  c.verificar((await link(bia, ev)).status === 403, 'quem entrou pelo link não cria outros links');
  const de_novo = await aceitar(bia, l1.j.token);
  c.verificar(de_novo.status === 200 && de_novo.j.ja, 'aceitar de novo não duplica');
  c.verificar((await aceitar(ze, 'codigo-que-nao-existe-123')).status === 410 && !(await organiza(ze, ev)), 'código inválido não dá acesso');
  c.verificar((await api('/organizar/aceitar', { metodo: 'POST', corpo: { token: l1.j.token } })).status === 401, 'sem conta, a API pede para entrar');
  c.verificar((await api(`/organizadores/${ev}/link/cancelar`, { metodo: 'POST', chave: dono.token, corpo: {} })).status === 200
    && (await aceitar(ze, l1.j.token)).status === 410 && !(await organiza(ze, ev)), 'depois de cancelar, o link não funciona mais');
  c.verificar(await organiza(bia, ev), 'cancelar links não tira quem já entrou');

  // Telas: a dona gera o link
  const l2 = await (async () => {
    const p = await pagina();
    await entrar(p, dono, `#evento/${ev}`);
    await p.waitForSelector('#pg-org [data-acao="org-link"]', { timeout: 8000 }).catch(() => {});
    await p.click('#pg-org [data-acao="org-link"]'); await p.waitForTimeout(1000);
    const url = await p.$eval('[data-org-link-txt]', (i) => i.value).catch(() => '');
    c.verificar(/#organizar\/[A-Za-z0-9_-]{20,}$/.test(url), 'pelo site, a dona gera o link com botões de copiar e WhatsApp');
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('.org-link').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/org-link.png` }); }
    await p.context().close();
    return url.split('#organizar/')[1];
  })();

  // Quem já tem conta abre o link
  {
    const p = await pagina();
    await entrar(p, ze, '#eventos');
    await p.goto(`${SITE}#organizar/${l2}`); await p.waitForTimeout(2500);
    c.verificar(await p.evaluate((e) => location.hash === `#evento/${e}`, ev) && await organiza(ze, ev), 'com conta: abrir o link leva direto ao evento');
    c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }

  // Quem não tem conta abre o link, cria a conta e cai no evento
  {
    const p = await pagina();
    await p.goto(`${SITE}termos.html`); await p.evaluate(() => localStorage.clear());
    await p.goto(`${SITE}#organizar/${l2}`); await p.waitForTimeout(1500);
    c.verificar(await p.isVisible('#form-conta[data-modo="criar"]'), 'sem conta: abre "Crie sua conta grátis"');
    const email = `nova.link.${Date.now()}@teste.local`;
    await p.fill('#form-conta [name=nome]', 'Nova Pessoa');
    await p.fill('#form-conta [name=email]', email);
    await p.fill('#form-conta [name=senha]', SENHA);
    await p.click('#form-conta [type=submit]'); await p.waitForTimeout(3000);
    const nova = (await api('/conta/entrar', { metodo: 'POST', corpo: { email, senha: SENHA } })).j;
    c.verificar(await p.evaluate((e) => location.hash === `#evento/${e}`, ev) && await organiza(nova, ev), 'cria a conta e já entra na organização do evento');
    c.verificar(!(await p.evaluate(() => { const d = document.querySelector('#config'); return d && d.open; })), 'não abre o assistente de primeiro evento por cima');
    await p.context().close();
  }
  return c;
}
