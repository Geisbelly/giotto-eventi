// Previsão do orçamento: com a opção mais barata de cada categoria ainda sem fornecedor escolhido, quanto fica
// e se cabe no previsto. E o valor de uma opção, ao ser digitado, já aparece na linha dela e na previsão.
import { caso, pagina, entrar, api, novaConta, novoEvento, ate } from '../lib.mjs';

export default async function () {
  const c = caso('previsão do orçamento');
  const dono = await novaConta('Previsao');
  const ev = await novoEvento(dono, { nome: 'Festa prevista', data: '2031-09-01' });
  const gravar = (orcamento) => api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa prevista', data: '2031-09-01', orcamento, atualizado_em: new Date().toISOString(),
    escolhas: [
      { id: 'plenitude', cat: 'espacos', nome: 'Espaço Plenitude', status: 'opcao', valor: 1100 },
      { id: 'kazara', cat: 'espacos', nome: 'Kazara', status: 'opcao', valor: 950 },
      { id: 'ranch-teixeira', cat: 'espacos', nome: 'Ranch Teixeira', status: 'descartado', valor: 100 },
      { id: 'fgl-pula-pula', cat: 'brinquedos', nome: 'FGL Pula Pula', status: 'contratado', valor: 400 },
    ] } });
  c.verificar((await gravar(3000)).status === 200, 'evento com opções, um contratado e orçamento de R$ 3.000');

  const p = await pagina();
  await entrar(p, dono, `#evento/${ev}`);
  const prev = () => p.evaluate(() => [...document.querySelectorAll('[data-orc-prev]')].map((x) => ({ t: x.textContent.replace(/\s+/g, ' '), ruim: x.classList.contains('ruim') })));
  c.verificar(await ate(async () => (await prev()).length > 0, 10000), 'o orçamento mostra a previsão');
  let ps = await prev();
  c.verificar(ps.some((x) => /1\.350/.test(x.t) && /sobram R\$\s*1\.650/.test(x.t) && !x.ruim), 'soma o contratado (R$ 400) com a opção mais barata em aberto (R$ 950): R$ 1.350, cabe');
  c.verificar(ps.some((x) => /Kazara R\$\s*950/.test(x.t)), 'diz qual opção entrou na conta');
  c.verificar(!ps.some((x) => /Ranch/.test(x.t)), 'opção descartada fica de fora, mesmo mais barata');

  // Digitar o valor de uma opção atualiza a linha e a previsão na hora
  await p.evaluate(() => document.querySelector('[data-esc-k="espacos|plenitude"] [data-esc-abrir]').click());
  const i = await p.evaluate(() => { const inp = document.querySelector('[data-esc-k="espacos|plenitude"] input[data-evc$=".valor"]'); return inp ? inp.dataset.evc.split('.')[1] : null; });
  c.verificar(i != null, 'o lápis da opção abre o campo "Valor para este evento"');
  await p.evaluate((n) => { const inp = document.querySelector(`input[data-evc="escolhas.${n}.valor"]`); inp.value = '800'; inp.dispatchEvent(new Event('change', { bubbles: true })); }, i);
  const linha = await ate(async () => /R\$\s*800 para este evento/.test(await p.evaluate((n) => (document.querySelector(`[data-esc-ref="${n}"]`) || {}).textContent || '', i)), 5000);
  c.verificar(linha, 'a linha da opção passa a mostrar R$ 800 para este evento');
  ps = await prev();
  c.verificar(ps.some((x) => /1\.200/.test(x.t) && /Espaço Plenitude R\$\s*800/.test(x.t)), 'a previsão troca para a opção que ficou mais barata (R$ 1.200)');

  // Orçamento menor que a previsão
  await gravar(1000);
  await entrar(p, dono, `#evento/${ev}`);
  c.verificar(await ate(async () => (await prev()).some((x) => x.ruim && /passa R\$\s*350/.test(x.t)), 10000), 'com R$ 1.000 previstos, avisa que passa R$ 350');

  // Escolher um espaço tira a categoria da previsão
  await api(`/dados/eventos/${ev}`, { metodo: 'PUT', chave: dono.token, corpo: {
    id: ev, nome: 'Festa prevista', data: '2031-09-01', orcamento: 3000, atualizado_em: new Date().toISOString(),
    escolhas: [{ id: 'kazara', cat: 'espacos', nome: 'Kazara', status: 'escolhido', valor: 950 }, { id: 'plenitude', cat: 'espacos', nome: 'Espaço Plenitude', status: 'opcao', valor: 800 }] } });
  await entrar(p, dono, `#evento/${ev}`);
  await p.waitForTimeout(1500);
  c.verificar(!(await prev()).length, 'com tudo escolhido, a previsão some');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
