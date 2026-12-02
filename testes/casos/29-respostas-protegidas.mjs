// Respostas do convite protegidas: o link geral não mostra os ids das respostas (que permitem mudá-las),
// quem reservou ainda reconhece a própria reserva, e ninguém inunda um evento com respostas falsas.
import { caso, pagina, api, novaConta, novoEvento, publicar } from '../lib.mjs';

export default async function () {
  const c = caso('respostas protegidas');
  const dono = await novaConta('Protegido');
  const ev = await novoEvento(dono, { nome: 'Chá de bebê', data: '2031-10-01' });
  await publicar(ev);
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Chá de bebê', data: '2031-10-01', atualizado_em: new Date().toISOString(),
    convite: { titulo: 'Chá de bebê' }, presentes: [{ id: 'g1', nome: 'Banheira' }, { id: 'g2', nome: 'Carrinho' }],
  } });

  // Convidada reserva a banheira pelo link geral.
  const idAna = `${ev}-rk3j9x2m4p7qz`;
  const r1 = await api(`/dados/confirmacoes/${idAna}`, { metodo: 'PUT', corpo: { evento: ev, nome: 'Ana', resposta: 'sim', adultos: 1, criancas: 0, presente: 'g1', atualizado_em: new Date().toISOString() } });
  c.verificar(r1.status === 200, 'convidada responde e reserva um presente');

  // Intruso abre o link geral: vê que a banheira está reservada, mas não o id de quem reservou.
  const pub = await api(`/convite/${ev}`);
  const txt = JSON.stringify(pub.j);
  c.verificar(pub.status === 200 && pub.j.reservas.length === 1 && pub.j.reservas[0].presente === 'g1', 'o convite mostra que o presente está reservado');
  c.verificar(!txt.includes(idAna) && !txt.includes('k3j9x2m4p7qz') && !('id' in pub.j.reservas[0]) && !txt.includes('Ana'), 'sem o id nem o nome de quem reservou');

  // Sem o id, o intruso não tem o que sobrescrever. Uma resposta nova dele com o mesmo presente é barrada.
  const r2 = await api(`/dados/confirmacoes/${ev}-rintruso00001`, { metodo: 'PUT', corpo: { evento: ev, nome: 'Intruso', resposta: 'sim', adultos: 1, criancas: 0, presente: 'g1', atualizado_em: new Date().toISOString() } });
  c.verificar(r2.status === 409, 'presente reservado não pode ser tomado por outra resposta');

  // A convidada, no aparelho dela, continua vendo "é seu" e pode desmarcar.
  const p = await pagina();
  await p.goto(`${process.env.TESTE_SITE}termos.html`);
  await p.evaluate(([e, id]) => {
    localStorage.clear();
    localStorage.setItem(`lep.rsvp.${e}`, JSON.stringify({ id, evento: e, nome: 'Ana', resposta: 'sim', adultos: 1, criancas: 0, presente: 'g1', enviado: true }));
  }, [ev, idAna]);
  await p.goto(`${process.env.TESTE_SITE}convite.html?e=${ev}#presentes`); await p.waitForTimeout(1500);
  // As páginas do convite ficam num shadow DOM: p.$ do Playwright atravessa, document.querySelector não.
  const meu = !!(await p.$('[data-desistir="g1"]')) && !(await p.$('[data-reservar="g1"]'));
  c.verificar(meu, 'quem reservou ainda vê "Você reservou" e pode desmarcar');
  // Num aparelho que não reservou, a banheira aparece só como "Já reservado".
  const q = await pagina();
  await q.goto(`${process.env.TESTE_SITE}convite.html?e=${ev}#presentes`); await q.waitForTimeout(1500);
  c.verificar(!(await q.$('[data-desistir="g1"]')) && !(await q.$('[data-reservar="g1"]')) && !!(await q.$('[data-reservar="g2"]')),
    'para os outros, a banheira aparece como reservada e o carrinho livre');
  await q.context().close();
  c.verificar(!p.erros.length, `convite sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();

  // Enxurrada: muitas respostas novas seguidas do mesmo endereço no mesmo evento são barradas.
  let barrou = 0;
  for (let i = 0; i < 45 && !barrou; i++) {
    const r = await api(`/dados/confirmacoes/${ev}-rflood${String(i).padStart(6, '0')}`, { metodo: 'PUT', corpo: { evento: ev, nome: `Falso ${i}`, resposta: 'sim', adultos: 1, criancas: 0, atualizado_em: new Date().toISOString() } });
    if (r.status === 429) barrou = i + 1;
  }
  c.verificar(barrou > 30 && barrou <= 42, `respostas em massa barradas (na ${barrou || 'nenhuma'}ª)`);
  // Mudar a própria resposta não conta como nova.
  const r3 = await api(`/dados/confirmacoes/${idAna}`, { metodo: 'PUT', corpo: { evento: ev, nome: 'Ana', resposta: 'sim', adultos: 2, criancas: 0, presente: 'g1', atualizado_em: new Date().toISOString() } });
  c.verificar(r3.status === 200, 'a convidada ainda muda a própria resposta');
  // Outro evento não é afetado.
  const ev2 = await novoEvento(dono, { nome: 'Outro', data: '2031-11-01' }); await publicar(ev2);
  const r4 = await api(`/dados/confirmacoes/${ev2}-rqualquer0001`, { metodo: 'PUT', corpo: { evento: ev2, nome: 'Bia', resposta: 'sim', adultos: 1, criancas: 0, atualizado_em: new Date().toISOString() } });
  c.verificar(r4.status === 200, 'outro evento continua recebendo respostas');
  return c;
}
