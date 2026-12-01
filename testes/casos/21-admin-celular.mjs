// Console do admin no celular: as tabelas de Eventos, Contas e Pagamentos viram um cartão por linha, cada
// valor com o nome da coluna ao lado, e os botões ficam à mão (antes ficavam escondidos à direita, numa
// tabela que rolava de lado). E-mail comprido quebra a linha em vez de sair da tela.
import { caso, pagina, entrar, api, admin, novaConta, novoEvento, SITE } from '../lib.mjs';

const LARG = 375;

export default async function () {
  const c = caso('console do admin no celular');
  const cli = await novaConta('Celular-com-um-nome-de-email-bem-comprido-para-testar');
  const ev = await novoEvento(cli, { nome: 'Festa vista no celular', data: '2031-10-10' });
  await api('/pagamentos/aviso', { metodo: 'POST', chave: cli.token, corpo: { evento: ev, nota: 'paguei' } });
  const adm = await novaConta('AdminCel');
  await admin('/admin/usuarios/' + adm.usuario.id, { metodo: 'PUT', corpo: { papel: 'admin' } });

  const p = await pagina({ viewport: { width: LARG, height: 812 } });
  await entrar(p, adm, '#inicio');
  await p.goto(SITE + 'admin.html');
  await p.waitForSelector('.adm-kpis');

  for (const aba of ['eventos', 'usuarios', 'pagamentos']) {
    await p.click(`[data-aba="${aba}"]`);
    await p.waitForTimeout(300);
    const r = await p.evaluate((larg) => {
      const tds = [...document.querySelectorAll('#adm .adm-tabela tbody td:not([colspan])')];
      const semRot = tds.filter((td) => !td.classList.contains('adm-acoes') && !td.dataset.rot).length;
      const rotulo = tds.find((td) => td.dataset.rot) ? getComputedStyle(tds.find((td) => td.dataset.rot), '::before').content : '';
      const thead = document.querySelector('#adm .adm-tabela thead');
      const btns = [...document.querySelectorAll('#adm .adm-tabela .adm-acoes .btn')].filter((b) => b.offsetWidth);
      const foraBtn = btns.filter((b) => { const q = b.getBoundingClientRect(); return q.left < 0 || q.right > larg; }).length;
      const foraTd = tds.filter((td) => td.getBoundingClientRect().right > larg + 0.5).length;
      return { n: tds.length, semRot, rotulo, theadAlto: thead ? thead.getBoundingClientRect().height : 0, btns: btns.length, foraBtn, foraTd, larg: document.documentElement.scrollWidth };
    }, LARG);
    c.verificar(r.n > 0 && r.semRot === 0, `${aba}: toda célula tem o nome da coluna (${r.n} células)`);
    c.verificar(r.rotulo && r.rotulo !== 'none' && r.rotulo !== 'normal', `${aba}: o nome da coluna aparece ao lado do valor (${r.rotulo})`);
    c.verificar(r.theadAlto <= 1, `${aba}: o cabeçalho da tabela some (fica só para leitores de tela)`);
    c.verificar(r.larg <= LARG && r.foraTd === 0, `${aba}: nada passa da borda da tela (largura ${r.larg})`);
    if (aba !== 'pagamentos') c.verificar(r.btns > 0 && r.foraBtn === 0, `${aba}: os ${r.btns} botões ficam dentro da tela`);
  }

  // Os botões continuam funcionando no cartão
  await p.click('[data-aba="eventos"]');
  await p.waitForTimeout(300);
  const linha = p.locator('#adm .adm-tabela tbody tr', { hasText: 'Festa vista no celular' });
  await linha.locator('button', { hasText: 'Publicar' }).click();
  await p.waitForTimeout(800);
  c.verificar(/publicado/.test(await linha.textContent()), 'o botão Publicar, no cartão, publica o evento');

  // No computador, continua tabela
  await p.setViewportSize({ width: 1200, height: 900 });
  await p.waitForTimeout(200);
  c.verificar(await p.evaluate(() => getComputedStyle(document.querySelector('#adm .adm-tabela tbody tr')).display) === 'table-row', 'no computador, continua sendo tabela');
  c.verificar(!p.erros.length, `sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
