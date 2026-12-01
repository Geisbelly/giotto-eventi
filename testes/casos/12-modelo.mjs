// "Usar como modelo": evento novo em rascunho com o convite e os fornecedores do original, sem dados da festa anterior.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, ate } from '../lib.mjs';

export default async function () {
  const c = caso('usar como modelo');
  const dono = await novaConta('Modelo');
  const ev = await novoEvento(dono, { nome: 'Aniversário 7 anos', data: '2031-05-01' });
  await publicar(ev);
  const original = {
    id: ev, nome: 'Aniversário 7 anos', tipo: 'Aniversário infantil', data: '2031-05-01', hora_inicio: '15:00', hora_fim: '20:00', orcamento: 8000,
    atualizado_em: new Date().toISOString(),
    convite: { titulo: 'Festa da Luna', estilo: 'rosa', mensagem: 'Vem brincar!', prazo: '2031-04-20', abertura: { tipo: 'cortina', dica: 'Abra a cortina' },
      paginas: [{ id: 'p1', titulo: 'Cardápio', texto: 'Salgados' }] },
    convidados: Array.from({ length: 10 }, (_, i) => ({ id: `c${i}`, nome: `Convidado ${i + 1}` })),
    tarefas: [{ texto: 'Encomendar bolo', prazo: '2031-04-10' }], cronograma: [{ hora: '15:00', oque: 'Recepção' }],
    presentes: Array.from({ length: 5 }, (_, i) => ({ id: `g${i}`, nome: `Presente ${i + 1}` })),
    escolhas: [{ id: 'arena-42', cat: 'espacos', nome: 'Arena 42', status: 'contratado', valor: 1300, pago: 650, vencimento: '2031-04-01', obs: 'Salão de cima' },
      { id: 'fgl-pula-pula', cat: 'brinquedos', nome: 'FGL Pula Pula', status: 'descartado', valor: 400 }],
    gastos: [{ descricao: 'Bolo', categoria: 'comida', qtd: 1, unitario: 300, status: 'aprovado', pago: true }],
  };
  c.verificar((await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: original })).status === 200, 'evento original completo (publicado)');

  const p = await pagina();
  await entrar(p, dono, `#evento/${ev}`);
  await p.evaluate(() => document.querySelector('[data-acao="editar-evento"]').click()); await p.waitForTimeout(500);
  await p.click('#editor [data-acao="ev-duplicar"]'); await p.waitForTimeout(800);
  const novoId = await p.evaluate(() => decodeURIComponent(location.hash).replace('#evento/', ''));
  c.verificar(novoId && novoId !== ev, 'abre o evento novo, com outro endereço');
  c.verificar(await p.evaluate(() => document.querySelector('#editor').open), 'já abre a edição para trocar nome e data');

  let novo = null;
  await ate(async () => { novo = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === novoId); return !!novo; });
  const d = novo ? novo.dados : {};
  c.verificar(!!novo && novo.conta && novo.conta.ativo === false, 'evento novo salvo na nuvem, como rascunho');
  c.verificar(d.nome === 'Aniversário 7 anos (novo)' && !d.data && d.hora_inicio === '15:00' && d.orcamento === 8000, 'nome "(novo)", sem data, com horário e orçamento');
  c.verificar(d.convite && d.convite.titulo === 'Festa da Luna' && d.convite.estilo === 'rosa' && d.convite.abertura.tipo === 'cortina' && d.convite.paginas.length === 1 && !d.convite.prazo,
    'convite copiado (título, aparência, abertura, páginas), sem o prazo de resposta');
  c.verificar(!(d.convidados || []).length && !(d.tarefas || []).length && !(d.cronograma || []).length, 'sem convidados, tarefas e cronograma');
  const esc = d.escolhas || [];
  c.verificar(esc.length === 1 && esc[0].id === 'arena-42' && esc[0].status === 'opcao' && esc[0].valor == null && esc[0].pago == null && esc[0].obs === 'Salão de cima',
    'fornecedores viram opções a confirmar, sem valores nem pagamentos (descartados ficam de fora)');
  c.verificar((d.gastos || []).length === 1 && d.gastos[0].pago === false && d.gastos[0].status === 'rascunho', 'orçamento copiado como previsto, sem pagamento');
  c.verificar((d.presentes || []).length === 3, 'presentes até o limite do plano grátis (3 de 5)');
  const orig = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev).dados;
  c.verificar(orig.convidados.length === 10 && orig.escolhas[0].status === 'contratado', 'evento original não muda');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
