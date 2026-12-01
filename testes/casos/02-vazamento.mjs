// Eventos de uma conta não podem aparecer para outra no mesmo aparelho (cópia guardada no navegador).
import { caso, pagina, entrar, api, admin, novaConta, novoEvento, browser, ate, SITE, SENHA } from '../lib.mjs';

const nomes = (p) => p.evaluate(() => [...document.querySelectorAll('#lista .ev-card .ev-tit strong')].map((h) => h.textContent.trim()));
const SEGREDO = 'Festa secreta da Ana';

export default async function () {
  const c = caso('vazamento de eventos entre contas');
  const ana = await novaConta('Ana'), bia = await novaConta('Bia');
  const evAna = await novoEvento(ana, { nome: SEGREDO, data: '2030-07-01' });

  // 1) Duas abas: na segunda, Ana sai e Bia entra. A primeira não pode seguir mostrando a Ana.
  {
    const ctx = await (await browser()).newContext({ viewport: { width: 375, height: 800 } });
    const p1 = await ctx.newPage();
    await p1.goto(SITE + 'termos.html'); await p1.evaluate((a) => { localStorage.setItem('lep.chave', JSON.stringify(a.token)); localStorage.setItem('lep.usuario', JSON.stringify(a.usuario)); }, ana);
    await p1.goto(SITE + '#eventos'); await p1.reload(); await p1.waitForTimeout(1500);
    c.verificar((await nomes(p1)).includes(SEGREDO), 'aba 1 mostra o evento da Ana');
    const p2 = await ctx.newPage(); await p2.goto(SITE + '#eventos'); await p2.waitForTimeout(1200);
    await p2.evaluate(() => document.querySelector('#btn-config').click()); await p2.waitForTimeout(400);
    await p2.click('[data-acao="esquecer-chave"]'); await p2.waitForTimeout(500);
    await p2.evaluate((b) => { localStorage.setItem('lep.chave', JSON.stringify(b.token)); localStorage.setItem('lep.usuario', JSON.stringify(b.usuario)); localStorage.setItem('lep.dono.v1', JSON.stringify('u:' + b.usuario.id)); }, bia);
    await p1.waitForTimeout(2500);
    await p1.goto(SITE + '#eventos'); await p1.waitForTimeout(1500);
    c.verificar(!(await nomes(p1)).includes(SEGREDO), 'aba 1 deixa de mostrar o evento da Ana');
    c.verificar(!(await p1.evaluate(() => localStorage.getItem('lep.eventos.v1') || '')).includes(SEGREDO), 'aparelho não guarda mais o evento da Ana');
    await ctx.close();
  }
  // Ana saiu no cenário 1 (sessão encerrada): entra de novo para os próximos.
  Object.assign(ana, (await api('/conta/entrar', { metodo: 'POST', corpo: { email: ana.email, senha: SENHA } })).j);

  // 2) Cópia marcada como de outra conta e 3) cópia antiga sem marca: Bia não vê e nada sobe para a conta dela.
  for (const [rot, marca] of [['marcada de outra conta', 'u:outra'], ['antiga, sem marca', null]]) {
    const p = await pagina();
    await p.goto(SITE + 'termos.html'); // página sem o app: nada corre junto com a preparação do aparelho
    await p.evaluate(([b, ev, nome, marca]) => {
      localStorage.clear();
      const e = { id: ev, nome, data: '2030-07-01', atualizado_em: '2026-12-01T10:00:00Z' };
      localStorage.setItem('lep.eventos.v1', JSON.stringify({ [ev]: e })); localStorage.setItem('lep.eventos.base.v1', JSON.stringify({ [ev]: e }));
      localStorage.setItem('lep.eventos.pend.v1', JSON.stringify([ev]));
      if (marca) localStorage.setItem('lep.dono.v1', JSON.stringify(marca));
      localStorage.setItem('lep.chave', JSON.stringify(b.token)); localStorage.setItem('lep.usuario', JSON.stringify(b.usuario));
    }, [bia, evAna, SEGREDO, marca]);
    await p.goto(SITE + '#eventos'); await p.reload(); await p.waitForTimeout(2500);
    c.verificar(!(await nomes(p)).includes(SEGREDO), `cópia ${rot} não aparece para a Bia`);
    await p.context().close();
  }
  const daBia = await api('/dados/eventos', { chave: bia.token });
  c.verificar(!daBia.j.some((x) => x.id === evAna), 'evento da Ana não foi parar na conta da Bia');

  // 4) Admin passa o evento para a Bia: some do aparelho da Ana.
  {
    const p = await pagina();
    await entrar(p, ana, '#eventos');
    c.verificar((await nomes(p)).includes(SEGREDO), 'Ana vê o próprio evento');
    c.verificar((await admin(`/admin/eventos/${evAna}`, { metodo: 'PUT', corpo: { dono_email: bia.email } })).status === 200, 'admin troca o dono');
    await p.reload(); await p.waitForTimeout(2000);
    c.verificar(!(await nomes(p)).includes(SEGREDO), 'depois da troca, a Ana não vê mais o evento');
    await p.context().close();
  }

  // 5) Mesma conta que volta mantém o evento criado sem internet, e ele sobe para ela.
  {
    const p = await pagina();
    const ev = `ev-offline-${Date.now()}`;
    await p.goto(SITE + 'termos.html'); // página sem o app: nada corre junto com a preparação do aparelho
    await p.evaluate(([b, ev]) => {
      localStorage.clear();
      localStorage.setItem('lep.eventos.v1', JSON.stringify({ [ev]: { id: ev, nome: 'Rascunho offline', escolhas: [], convidados: [], atualizado_em: new Date().toISOString() } }));
      localStorage.setItem('lep.eventos.pend.v1', JSON.stringify([ev]));
      localStorage.setItem('lep.dono.v1', JSON.stringify('u:' + b.usuario.id));
      localStorage.setItem('lep.chave', JSON.stringify(b.token)); localStorage.setItem('lep.usuario', JSON.stringify(b.usuario));
    }, [bia, ev]);
    await p.goto(SITE + '#eventos'); await p.reload(); await p.waitForTimeout(2500);
    const subiu = await ate(async () => (await api('/dados/eventos', { chave: bia.token })).j.some((x) => x.id === ev));
    c.verificar(subiu, 'evento criado sem internet pela própria Bia sobe para a conta dela');
    await p.context().close();
  }

  // API: uma conta não lê nem grava evento de outra.
  const ze = await novaConta('Ze');
  c.verificar((await api(`/dados/eventos/${evAna}`, { metodo: 'PUT', chave: ze.token, corpo: { nome: 'invadido' } })).status === 403, 'API recusa gravar em evento de outra conta');
  c.verificar((await api(`/dados/confirmacoes?evento=${evAna}`, { chave: ze.token })).status === 403, 'API recusa ler respostas de evento de outra conta');
  return c;
}
