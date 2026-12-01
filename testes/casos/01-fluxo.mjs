// Fluxo principal: visitante vê a página inicial, cria conta pelo site, o evento é publicado e um convidado
// confirma presença pelo convite. Também confere que nenhuma tela gera erro nem bloqueio da regra de segurança.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, SITE, SENHA } from '../lib.mjs';

export default async function () {
  const c = caso('fluxo principal');

  // Visitante
  const v = await pagina();
  await entrar(v, null, '#inicio');
  c.verificar(await v.isVisible('#inicio h1'), 'página inicial abre para o visitante');
  await v.goto(SITE + '#espacos'); await v.waitForTimeout(1200);
  c.verificar((await v.$$('#lista article')).length > 0, 'catálogo mostra locais sem conta');

  // Criar conta pelo formulário
  const email = `fluxo.${Date.now()}@teste.local`;
  await v.goto(SITE + '#inicio'); await v.waitForTimeout(600);
  await v.click('#inicio .btn.grande[data-modo="criar"] >> nth=0');
  await v.fill('#form-conta [name=nome]', 'Pessoa Fluxo');
  await v.fill('#form-conta [name=email]', email);
  await v.fill('#form-conta [name=senha]', SENHA);
  await v.click('#form-conta [type=submit]');
  await v.waitForTimeout(1500);
  const logado = await v.evaluate(() => JSON.parse(localStorage.getItem('lep.usuario') || 'null'));
  c.verificar(logado && logado.email === email, 'conta criada pelo site e já logada');

  // Evento publicado e resposta de convidado
  const dono = await novaConta('Dono');
  const ev = await novoEvento(dono, { nome: 'Aniversário de Teste', data: '2030-05-10', hora_inicio: '15:00', convite: { titulo: 'Aniversário de Teste' } });
  c.verificar((await publicar(ev)).status === 200, 'admin publica o evento');
  const g = await pagina();
  await g.goto(`${SITE}convite.html?e=${ev}`); await g.waitForTimeout(1500);
  await g.click('text=Vou sim');
  await g.fill('input[name=nome]', 'Convidado Teste');
  await g.click('[data-mais="adultos"]');
  await g.click('button[type=submit]:has-text("Confirmar presença")');
  await g.waitForTimeout(1200);
  c.verificar(/Presença confirmada/.test(await g.textContent('main')), 'convidado confirma presença');
  const resp = await api(`/dados/confirmacoes?evento=${ev}`, { chave: dono.token });
  c.verificar(resp.status === 200 && resp.j.some((x) => x.dados.nome === 'Convidado Teste' && x.dados.adultos === 2), 'quem organiza recebe a resposta com 2 adultos');

  // Telas logadas sem erro
  const p = await pagina();
  await entrar(p, dono, `#evento/${ev}`);
  for (const aba of ['fornecedores', 'convidados', 'convite', 'festa', 'orcamento', 'dia']) {
    await p.evaluate((a) => document.querySelector(`[data-ev-aba="${a}"]`).click(), aba);
    await p.waitForTimeout(300);
  }
  for (const rota of ['#espacos', '#eventos', '#local/arena-42']) { await p.goto(SITE + rota); await p.waitForTimeout(600); }
  for (const pg of ['termos.html', 'privacidade.html']) { await p.goto(SITE + pg); await p.waitForTimeout(400); }
  const erros = [...v.erros, ...g.erros, ...p.erros];
  c.verificar(!erros.length, `nenhum erro nem bloqueio de segurança nas telas${erros.length ? `: ${erros.slice(0, 3).join(' | ')}` : ''}`);
  for (const x of [v, g, p]) await x.context().close();
  return c;
}
