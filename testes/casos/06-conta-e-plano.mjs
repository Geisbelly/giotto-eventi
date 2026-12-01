// Plano grátis (limites no rascunho), baixar meus dados e excluir a própria conta.
import { caso, api, admin, novaConta, novoEvento, publicar, SENHA } from '../lib.mjs';

const convidados = (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, nome: `Convidado ${i + 1}` }));

export default async function () {
  const c = caso('conta e plano grátis');
  const a = await novaConta('Plano');
  const ev = await novoEvento(a, { nome: 'Rascunho', data: '2030-10-01', convidados: convidados(3) });
  const put = (dados) => api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: a.token, corpo: { id: ev, nome: 'Rascunho', atualizado_em: new Date().toISOString(), ...dados } });
  const r4 = await put({ convidados: convidados(4) });
  c.verificar(r4.status === 402 && r4.j.limite === 'convidados', 'rascunho não passa de 3 convidados (402)');
  c.verificar((await put({ convidados: convidados(3), tarefas: [{ texto: 'x' }] })).status === 402, 'rascunho não tem tarefas');
  const resp = await api('/dados/confirmacoes/rsvp-rascunho', { metodo: 'PUT', corpo: { evento: ev, nome: 'X', resposta: 'sim' } });
  c.verificar(resp.status === 402, 'convidado não responde convite em rascunho');
  c.verificar((await api(`/convite/${ev}`)).status === 402, 'convite em rascunho não abre para quem não é dono');
  await publicar(ev);
  c.verificar((await put({ convidados: convidados(10) })).status === 200, 'publicado, a lista passa de 3');

  // LGPD
  const d = await api('/conta/dados', { chave: a.token });
  c.verificar(d.status === 200 && d.j.conta.email === a.email && d.j.eventos.some((x) => x.id === ev), 'baixar meus dados traz a conta e o evento');
  c.verificar((await api('/conta/excluir', { metodo: 'POST', chave: a.token, corpo: { senha: 'errada-123' } })).status === 401, 'excluir conta pede a senha certa');
  c.verificar((await api('/conta/excluir', { metodo: 'POST', chave: a.token, corpo: { senha: SENHA } })).status === 200, 'excluir a própria conta');
  c.verificar((await api('/conta/entrar', { metodo: 'POST', corpo: { email: a.email, senha: SENHA } })).status === 401, 'depois de excluir, não entra mais');
  c.verificar((await api(`/convite/${ev}`)).status === 404, 'o convite da conta excluída para de abrir');

  // Admin exclui conta de outra pessoa, confirmando o e-mail
  const b = await novaConta('Outra');
  const us = (await admin('/admin/usuarios')).j;
  const u = (us.itens || us).find((x) => x.email === b.email);
  c.verificar((await admin(`/admin/usuarios/${u.id}/excluir`, { metodo: 'POST', corpo: { confirmar: 'errado@x' } })).status === 400, 'admin precisa confirmar o e-mail certo');
  c.verificar((await admin(`/admin/usuarios/${u.id}/excluir`, { metodo: 'POST', corpo: { confirmar: b.email } })).status === 200, 'admin exclui a conta');
  return c;
}
