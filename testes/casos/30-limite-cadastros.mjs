// Criar conta: no máximo 10 cadastros a cada 15 minutos por endereço de internet (barra robôs criando contas
// em massa); outro endereço continua cadastrando normalmente.
import { caso, api, pagina, novaConta, novoEvento, publicar, SITE } from '../lib.mjs';

export default async function () {
  const c = caso('limite de cadastros');
  const base = `robo.${Date.now()}`;
  const cadastrar = (i, ip) => api('/conta/cadastro', { metodo: 'POST', ip, corpo: { nome: 'Robô', email: `${base}.${i}@teste.local`, senha: 'senha-de-teste-123' } });
  let barrou = 0, r = null;
  for (let i = 0; i < 12 && !barrou; i++) { r = await cadastrar(i, '198.51.100.23'); if (r.status === 429) barrou = i + 1; }
  c.verificar(barrou === 11, `11º cadastro seguido do mesmo endereço é barrado (barrou no ${barrou || 'nenhum'})`);
  c.verificar(!!r && r.status === 429 && Number(r.headers.get('Retry-After')) > 0 && r.j && r.j.minutos > 0, 'resposta diz quanto tempo esperar');
  const outro = await cadastrar(99, '198.51.100.24');
  c.verificar(outro.status === 201, 'outro endereço cadastra normalmente');

  // As telas explicam o bloqueio certo (a resposta 429 é simulada, para não gastar o limite de verdade).
  const bloqueio = (rota) => rota.fulfill({ status: 429, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Retry-After': '600' }, body: JSON.stringify({ erro: 'muitas tentativas', minutos: 10 }) });
  {
    const p = await pagina();
    await p.route('**/conta/cadastro', bloqueio);
    await p.goto(SITE + '#inicio'); await p.waitForTimeout(800);
    await p.click('#inicio .btn.grande[data-modo="criar"] >> nth=0');
    await p.fill('#form-conta [name=nome]', 'Robô');
    await p.fill('#form-conta [name=email]', 'robo@teste.local');
    await p.fill('#form-conta [name=senha]', 'senha-de-teste-123');
    await p.click('#form-conta [type=submit]'); await p.waitForTimeout(800);
    const msg = await p.evaluate(() => (document.querySelector('#conta-erro') || {}).textContent || '');
    c.verificar(/Muitas contas criadas a partir desta conexão\. Espere 10 minutos/.test(msg), `cadastro bloqueado: mensagem certa (${msg || 'sem mensagem'})`);
    await p.context().close();
  }
  {
    const dono = await novaConta('Limite');
    const ev = await novoEvento(dono, { nome: 'Festa do limite', data: '2031-12-01', convite: { titulo: 'Festa do limite' } });
    await publicar(ev);
    const p = await pagina();
    await p.route('**/dados/confirmacoes/**', bloqueio);
    await p.goto(`${SITE}convite.html?e=${ev}`); await p.waitForTimeout(1500);
    await p.click('#rsvp [data-resp="sim"]'); await p.fill('#rsvp input[name=nome]', 'Convidada');
    await p.click('#rsvp button[type=submit]'); await p.waitForTimeout(1000);
    c.verificar(/Muitas respostas enviadas desta conexão/.test(await p.textContent('#rsvp')), 'convite bloqueado: explica e pede para esperar');
    await p.context().close();
  }
  return c;
}
