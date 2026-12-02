// Letra larga e maior (fonte do sistema enquanto a do site carrega, ou "tamanho da fonte" aumentado no celular):
// a 320px, nada passa da tela e nenhum botão fica com o texto cortado, nas telas principais.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar } from '../lib.mjs';

const LETRA = 'html{font-size:112.5% !important}*{font-family:"DejaVu Sans",Verdana,sans-serif !important}';

// O que estoura: elementos visíveis além da borda direita, fora das faixas que rolam de lado de propósito.
function problemas() {
  const W = innerWidth;
  const rolaDeLado = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true; } return false; };
  const nome = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}`;
  const visivel = (e) => { const s = getComputedStyle(e); return e.offsetParent !== null && s.visibility !== 'hidden' && !e.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)'); };
  const fora = [...document.querySelectorAll('body *')].filter((e) => {
    const b = e.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && b.right > W + 1 && visivel(e) && !rolaDeLado(e) && !e.closest('.toast, #toast');
  });
  // Só o mais de fora de cada grupo (o filho de quem já estourou não conta de novo).
  const topo = fora.filter((e) => !fora.some((o) => o !== e && o.contains(e)));
  const cortados = [...document.querySelectorAll('button, a.btn, .btn, label.btn')].filter((b) => {
    if (!visivel(b) || !b.offsetWidth) return false;
    if (getComputedStyle(b).textOverflow === 'ellipsis') return false;
    // O texto (medido de verdade) passa da borda do botão: está cortado ou vazando por cima do vizinho.
    // Texto só para leitor de tela (classe sr: 1px, recortado) fica de fora de propósito e não conta.
    const escondido = (el) => { for (let a = el; a && a !== b.parentElement; a = a.parentElement) { const s = getComputedStyle(a); if (a.classList.contains('sr') || s.display === 'none' || s.visibility === 'hidden' || (s.position === 'absolute' && s.clip !== 'auto') || s.clipPath.startsWith('inset(50%')) return true; } return false; };
    const bb = b.getBoundingClientRect();
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      if (!t.textContent.trim() || escondido(t.parentElement)) continue;
      const rg = document.createRange(); rg.selectNodeContents(t);
      if ([...rg.getClientRects()].some((r) => r.width > 0 && (r.left < bb.left - 1 || r.right > bb.right + 1))) return true;
    }
    return false;
  });
  return [...topo.map((e) => `passa: ${nome(e)} (${Math.round(e.getBoundingClientRect().right)}px)`), ...cortados.map((b) => `cortado: ${nome(b)} "${b.textContent.trim().slice(0, 30)}"`)];
}

export default async function () {
  const c = caso('letra larga');
  const dono = await novaConta('Letra Larga');
  const ev = await novoEvento(dono, { nome: 'Aniversário de quinze anos da Maria Eduarda', data: '2031-09-10' });
  await publicar(ev);
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, atualizado_em: new Date().toISOString(), nome: 'Aniversário de quinze anos da Maria Eduarda', data: '2031-09-10', hora_inicio: '19:00',
    tipo: 'Debutante (15 anos)', orcamento: 25000, adultos: 120, criancas: 15,
    convidados: [{ id: 'c1', nome: 'Família Albuquerque Nascimento', telefone: '63 99999-0000', lugares: 4 }],
    tarefas: [{ texto: 'Confirmar o horário da cerimonialista e do fotógrafo', prazo: '2031-08-01' }],
    cronograma: [{ hora: '19:00', oque: 'Recepção dos convidados com coquetel' }],
    gastos: [{ descricao: 'Decoração completa do salão', valor: 4500, qtd: 1, status: 'aprovado' }],
    escolhas: [{ id: 'arena-42', cat: 'espacos', nome: 'Arena 42', status: 'contratado', valor: 1300 }],
    itens_festa: [{ id: 'i1', nome: 'Lembrancinha personalizada', tipo: 'lembrancinha', status: 'encomendado' }],
    presentes: [{ id: 'g1', nome: 'Jogo de panelas antiaderente' }],
    convite: { titulo: 'Os quinze anos da Maria Eduarda', mensagem: 'Venha celebrar comigo!' },
  } });
  const telas = [
    ['página inicial', null, '#inicio'], ['catálogo', dono, '#espacos'], ['detalhe do local', dono, '#local/arena-42'], ['Meus eventos', dono, '#eventos'],
    ...['geral', 'fornecedores', 'convidados', 'convite', 'festa', 'orcamento', 'dia'].map((a) => [`evento: ${a}`, dono, `#evento/${ev}`, a]),
    ['editar evento', dono, `#evento/${ev}`, null, '[data-acao="editar-evento"]'],
    ['convite', null, `convite.html?e=${ev}`],
  ];
  const p = await pagina({ viewport: { width: 320, height: 700 } });
  for (const [nome, conta, rota, aba, clicar] of telas) {
    await entrar(p, conta, rota);
    await p.waitForTimeout(500);
    if (aba) { await p.evaluate((a) => document.querySelector(`[data-ev-aba="${a}"]`).click(), aba); await p.waitForTimeout(400); }
    if (clicar) { await p.evaluate((s) => document.querySelector(s).click(), clicar); await p.waitForTimeout(500); }
    await p.addStyleTag({ content: LETRA }); await p.waitForTimeout(300);
    const r = await p.evaluate(problemas);
    c.verificar(!r.length, `${nome}${r.length ? `: ${r.slice(0, 6).join(' | ')}` : ''}`);
    if (process.env.TESTE_FOTOS) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/larga-${nome.replace(/\W+/g, '-')}.png`, fullPage: true });
  }
  await p.context().close();
  return c;
}
