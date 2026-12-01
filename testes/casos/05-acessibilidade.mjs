// Acessibilidade (axe-core, WCAG 2.1 AA) nas telas principais, temas claro e escuro, celular e computador.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar } from '../lib.mjs';

const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');

async function auditar(p) {
  await p.addScriptTag({ content: AXE });
  return p.evaluate(async () => (await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }))
    .violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`));
}

export default async function () {
  const c = caso('acessibilidade');
  const dono = await novaConta('Acess');
  // Rascunho não aceita tarefas: publica primeiro e depois preenche.
  const ev = await novoEvento(dono, { nome: 'Festa Acessível', data: '2030-09-10' });
  await publicar(ev);
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, atualizado_em: new Date().toISOString(),
    nome: 'Festa Acessível', data: '2030-09-10', hora_inicio: '16:00', tipo: 'Aniversário infantil',
    convidados: [{ id: 'c1', nome: 'Convidado Um', adultos: 2, criancas: 1 }],
    tarefas: [{ texto: 'Encomendar o bolo', prazo: '2030-08-01' }],
    gastos: [{ descricao: 'Bolo', valor: 300, qtd: 1, status: 'aprovado' }],
    convite: { titulo: 'Festa Acessível' },
  } });
  const telas = [
    ['página inicial', null, '#inicio'], ['catálogo', dono, '#espacos'], ['Meus eventos', dono, '#eventos'],
    ...['geral', 'convidados', 'convite', 'orcamento', 'dia'].map((a) => [`evento: ${a}`, dono, `#evento/${ev}`, a]),
    ['convite', null, `convite.html?e=${ev}`],
  ];
  for (const [largura, tema] of [[375, 'light'], [375, 'dark'], [1280, 'light']]) {
    // bypassCSP: a regra de segurança do site barra scripts injetados, inclusive o do axe-core.
    const p = await pagina({ viewport: { width: largura, height: 860 }, colorScheme: tema, bypassCSP: true });
    for (const [nome, conta, rota, aba] of telas) {
      await entrar(p, conta, rota);
      if (aba) { await p.evaluate((a) => document.querySelector(`[data-ev-aba="${a}"]`).click(), aba); await p.waitForTimeout(400); }
      const v = await auditar(p);
      c.verificar(!v.length, `${nome} (${largura}px, ${tema === 'dark' ? 'escuro' : 'claro'})${v.length ? `: ${v.join(' | ')}` : ''}`);
    }
    await p.context().close();
  }
  return c;
}
