// Presentes: o convidado desmarca antes e depois de confirmar; quem organiza libera uma reserva.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, SITE } from '../lib.mjs';

const reservaDe = async (dono, ev, gid) => (await api(`/dados/confirmacoes?evento=${ev}`, { chave: dono.token })).j.find((x) => x.dados.presente === gid && !x.dados.removido);

export default async function () {
  const c = caso('presentes');
  const dono = await novaConta('Presentes');
  const ev = await novoEvento(dono, { nome: 'Chá de Teste', data: '2031-03-01', convite: { titulo: 'Chá de Teste' },
    presentes: [{ id: 'g1', nome: 'Kit de banho' }, { id: 'g2', nome: 'Livro de pano' }] });
  await publicar(ev);
  const url = `${SITE}convite.html?e=${ev}`;

  // 1) Antes de confirmar: escolhe e desmarca na lista de presentes
  {
    const p = await pagina();
    await p.goto(url + '#presentes'); await p.waitForTimeout(1500);
    await p.click('[data-reservar="g1"]'); await p.waitForTimeout(900);
    await p.goto(url + '#presentes'); await p.waitForTimeout(1200);
    c.verificar(!!(await p.$('[data-desmarcar="g1"]')), 'presente escolhido mostra o botão Desmarcar');
    if (process.env.TESTE_FOTOS) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/pres-convidado.png` });
    await p.click('[data-desmarcar="g1"]'); await p.waitForTimeout(500);
    const escolha = await p.evaluate((e) => (JSON.parse(localStorage.getItem(`lep.rsvp.${e}`) || '{}').presente || ''), ev);
    c.verificar(!escolha && !!(await p.$('[data-reservar="g1"]')), 'depois de desmarcar, o presente volta a "Reservar"');

    // 2) No formulário de confirmação
    await p.click('[data-reservar="g2"]'); await p.waitForTimeout(1200);
    c.verificar(/Presente escolhido/.test(await p.textContent('#rsvp')), 'formulário mostra o presente escolhido');
    await p.click('[data-pres-tirar]'); await p.waitForTimeout(400);
    c.verificar(!/Presente escolhido/.test(await p.textContent('#rsvp')), 'botão Desmarcar do formulário tira o presente');
    await p.context().close();
  }

  // 3) Depois de confirmar: desmarca e outra pessoa consegue reservar
  {
    const p = await pagina();
    p.on('dialog', (d) => d.accept());
    await p.goto(url + '#presentes'); await p.waitForTimeout(1500);
    await p.click('[data-reservar="g1"]'); await p.waitForTimeout(1200);
    await p.click('#rsvp [data-resp="sim"]'); await p.fill('#rsvp input[name=nome]', 'Ana Presente');
    await p.click('#rsvp button[type=submit]'); await p.waitForTimeout(1500);
    c.verificar(!!(await reservaDe(dono, ev, 'g1')), 'confirmou com o presente reservado');
    await p.goto(url + '#presentes'); await p.waitForTimeout(1500);
    await p.click('[data-desistir="g1"]'); await p.waitForTimeout(1500);
    c.verificar(!(await reservaDe(dono, ev, 'g1')), 'depois de confirmar, Desmarcar libera o presente na nuvem');
    await p.context().close();
    const outra = await api('/dados/confirmacoes/r-outra', { metodo: 'PUT', corpo: { evento: ev, nome: 'Bia', resposta: 'sim', adultos: 1, presente: 'g1' } });
    c.verificar(outra.status === 200, 'outra pessoa consegue reservar o mesmo presente');
  }

  // 4) Quem organiza libera a reserva da Bia
  {
    const p = await pagina();
    p.on('dialog', (d) => d.accept());
    await entrar(p, dono, `#evento/${ev}`);
    await p.evaluate(() => document.querySelector('[data-ev-aba="convite"]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('[data-conv-sub="personalizar"]').click()); await p.waitForTimeout(1200);
    c.verificar(!!(await p.$('[data-acao="pres-liberar"][data-id="g1"]')), 'quem organiza vê "Liberar" no presente reservado');
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('#pres-linhas').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/pres-organizador.png` }); }
    await p.click('[data-acao="pres-liberar"][data-id="g1"]'); await p.waitForTimeout(1800);
    c.verificar(!(await reservaDe(dono, ev, 'g1')), 'Liberar desmarca a reserva na nuvem');
    c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }
  return c;
}
