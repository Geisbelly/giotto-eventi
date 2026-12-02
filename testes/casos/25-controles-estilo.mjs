// Nenhuma caixinha nem lista de escolha visível com a cara padrão do navegador, em todas as abas do evento,
// nos dois temas; e marcar uma tarefa como feita continua funcionando.
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, ate } from '../lib.mjs';

export default async function () {
  const c = caso('controles no estilo do site');
  const dono = await novaConta('Controles');
  const ev = await novoEvento(dono, { nome: 'Festa dos controles', data: '2031-06-01' });
  await publicar(ev); // tarefas só existem no evento publicado
  const r = await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa dos controles', tipo: 'Aniversário infantil', data: '2031-06-01', atualizado_em: new Date().toISOString(),
    tarefas: [{ texto: 'Encomendar bolo', prazo: '2031-05-10' }],
    itens_festa: [{ id: 'it1', nome: 'Caixinha de massinha', tipo: 'lembrancinha', status: 'orcando' }],
    escolhas: [{ id: 'arena-42', cat: 'espacos', nome: 'Arena 42', status: 'contratado', valor: 1300 }],
    gastos: [{ descricao: 'Bolo', categoria: 'comida', qtd: 1, unitario: 300, status: 'aprovado' }],
  } });
  c.verificar(r.status === 200, `evento com tarefa, item, fornecedor e gasto${r.status === 200 ? '' : ` (${r.status})`}`);

  for (const tema of ['light', 'dark']) {
    const p = await pagina({ viewport: { width: 375, height: 800 }, colorScheme: tema });
    await entrar(p, dono, `#evento/${ev}`);
    const nativos = new Set();
    for (const aba of ['fornecedores', 'convidados', 'convite', 'festa', 'orcamento', 'dia']) {
      await p.evaluate((a) => { const b = document.querySelector(`[data-ev-aba="${a}"]`); if (b) b.click(); }, aba); await p.waitForTimeout(350);
      (await p.evaluate(() => [...document.querySelectorAll('select:not([multiple]), input[type="checkbox"]')].filter((el) => {
        const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
        return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.opacity !== '0' && s.appearance !== 'none' && s.webkitAppearance !== 'none';
      }).map((el) => el.dataset.evc || el.id || el.className || el.tagName))).forEach((x) => nativos.add(x));
    }
    if (process.env.TESTE_FOTOS) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/controles-${tema}.png`, fullPage: true });
    c.verificar(!nativos.size, `${tema === 'dark' ? 'escuro' : 'claro'}: controles desenhados pelo site${nativos.size ? ` (com cara de navegador: ${[...nativos].join(', ')})` : ''}`);
    if (tema === 'light') {
      const caixa = await p.$('[data-evc="tarefas.0.feito"]');
      c.verificar(!!caixa, 'tarefa aparece com a caixinha');
      if (caixa) {
        await caixa.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await p.click('.tar-chk'); await p.waitForTimeout(300);
        c.verificar(await p.evaluate(() => { const el = document.querySelector('[data-evc="tarefas.0.feito"]'); return !!el && el.checked && getComputedStyle(el).backgroundImage.includes('svg'); }), 'tocar marca a tarefa e mostra o visto');
        c.verificar(await ate(async () => {
          const e = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
          return !!(e && e.dados.tarefas && e.dados.tarefas[0].feito === true);
        }), 'tarefa feita salva na nuvem');
      }
    }
    await p.context().close();
  }
  return c;
}
