// Abertura do convite: cada tipo aparece, abre ao tocar e libera o convite; HTML próprio seguro; editor salva a escolha.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { caso, pagina, entrar, api, novaConta, novoEvento, publicar, SITE } from '../lib.mjs';

const EXEMPLO = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'modelos', 'abertura-exemplo.html'), 'utf8');
const SVG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="40" fill="#b4781f"><animate attributeName="r" values="30;40;30" dur="1s" repeatCount="indefinite"/></circle></svg>').toString('base64');
const temCena = (p) => p.evaluate(() => [...document.body.children].some((h) => h.shadowRoot && h.shadowRoot.querySelector('.cena')));
const clicarAlvo = (p) => p.evaluate(() => { const h = [...document.body.children].find((x) => x.shadowRoot && x.shadowRoot.querySelector('.cena')); const a = h.shadowRoot.querySelector('.alvo, [data-abrir], .env'); a.click(); });
const esperarSumir = async (p, ms) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (!(await temCena(p))) return true; await p.waitForTimeout(250); } return false; };

export default async function () {
  const c = caso('abertura do convite');
  const dono = await novaConta('Abertura');
  const cenas = [
    ['envelope', {}], ['cortina', {}], ['presente', {}], ['livro', {}], ['confete', {}], ['gol', {}],
    ['html', { html: EXEMPLO, duracao: 800 }], ['imagem', { midia: SVG }],
  ];
  for (const [tipo, extra] of cenas) {
    const ev = await novoEvento(dono, { nome: `Festa ${tipo}`, data: '2031-01-10', hora_inicio: '16:00', convite: { titulo: `Festa ${tipo}`, abertura: { tipo, ...extra } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}&c=x&p=Maria`); await p.waitForTimeout(1500);
    const apareceu = await temCena(p);
    if (process.env.TESTE_FOTOS && apareceu) await p.screenshot({ path: `${process.env.TESTE_FOTOS}/abertura-${tipo}.png` });
    if (apareceu) await clicarAlvo(p);
    const saiu = apareceu && await esperarSumir(p, 6000);
    const convite = await p.evaluate(() => !!document.querySelector('#rsvp, [data-convite="rsvp"], .rsvp'));
    c.verificar(apareceu && saiu && convite, `${tipo}: aparece, abre ao tocar e mostra o convite`);
    c.verificar(!p.erros.length, `${tipo}: sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }

  // Quem pede menos movimento no celular vai direto ao convite
  {
    const ev = await novoEvento(dono, { nome: 'Calmo', data: '2031-01-10', convite: { titulo: 'Calmo', abertura: { tipo: 'confete' } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'reduce' });
    await p.goto(`${SITE}convite.html?e=${ev}`); await p.waitForTimeout(1500);
    c.verificar(!(await temCena(p)), 'com "menos movimento" ligado, o convite abre direto');
    await p.context().close();
  }

  // Sem abertura, e convites antigos com o envelope desligado
  for (const [rot, convite] of [['sem abertura', { abertura: { tipo: 'nenhuma' } }], ['envelope desligado (convite antigo)', { envelope: false }]]) {
    const ev = await novoEvento(dono, { nome: 'Direto', data: '2031-01-10', convite: { titulo: 'Direto', ...convite } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}`); await p.waitForTimeout(1500);
    c.verificar(!(await temCena(p)), `${rot}: convite abre direto`);
    await p.context().close();
  }

  // Vídeo com link quebrado não prende o convidado
  {
    const ev = await novoEvento(dono, { nome: 'Vídeo', data: '2031-01-10', convite: { titulo: 'Vídeo', abertura: { tipo: 'video', midia: 'https://127.0.0.1:9/nao-existe.mp4' } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}`); await p.waitForTimeout(1200);
    c.verificar(await esperarSumir(p, 5000), 'vídeo que não carrega: a abertura sai sozinha');
    await p.context().close();
  }

  // HTML próprio não roda código
  {
    const html = '<svg><style>&lt;/style&gt;&lt;img src=x onerror="window.__pwn=1"&gt;</style></svg><img src=x onerror="window.__pwn=1"><script>window.__pwn=1</script><div data-abrir>abrir</div>';
    const ev = await novoEvento(dono, { nome: 'Seguro', data: '2031-01-10', convite: { titulo: 'Seguro', abertura: { tipo: 'html', html } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}`); await p.waitForTimeout(1500);
    c.verificar(await temCena(p) && !(await p.evaluate(() => window.__pwn)), 'HTML próprio aparece sem rodar código');
    await p.context().close();
  }

  // Cor livre: o convite e a abertura usam a cor escolhida, com tons escuros legíveis
  {
    const ev = await novoEvento(dono, { nome: 'Cor', data: '2031-01-10', convite: { titulo: 'Cor', estilo: 'personalizada', cor: '#f6c945', abertura: { tipo: 'gol' } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}&abertura=1`); await p.waitForTimeout(1200);
    const r = await p.evaluate(() => {
      const b = getComputedStyle(document.body), g = (k) => b.getPropertyValue(k).trim();
      const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
      const h = [...document.body.children].find((x) => x.shadowRoot && x.shadowRoot.querySelector('.cena'));
      const css = h ? [...h.shadowRoot.querySelectorAll('style')].map((s) => s.textContent).join('') : '';
      return { cor: g('--cor'), contraste: 1.05 / (lum(g('--cor-escura')) + .05), gol: !!(h && h.shadowRoot.querySelector('.gol-campo')), usaCor: css.includes('#f6c945') && !css.includes('#b4781f') };
    });
    c.verificar(r.cor === '#f6c945', `cor livre aplicada ao convite (${r.cor})`);
    c.verificar(r.contraste >= 4.5, `tom escuro da cor livre é legível (contraste ${r.contraste.toFixed(1)})`);
    c.verificar(r.gol && r.usaCor, 'abertura Gol usa a cor escolhida');
    c.verificar(!p.erros.length, `cor livre: sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }

  // Editor: "Escolher a cor…" mostra o seletor e salva o código hexadecimal
  {
    const ev = await novoEvento(dono, { nome: 'Editor cor', data: '2031-01-10', convite: { titulo: 'Editor cor' } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await entrar(p, dono, `#evento/${ev}`);
    await p.evaluate(() => document.querySelector('[data-ev-aba="convite"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('[data-conv-sub="personalizar"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => { const d = document.querySelector('select[data-evc="convite.estilo"]').closest('details'); if (d) d.open = true; });
    await p.selectOption('select[data-evc="convite.estilo"]', 'personalizada'); await p.waitForTimeout(800);
    const temSeletor = !!(await p.$('input[type="color"][data-evc="convite.cor"]'));
    const txt = 'input[data-evc="convite.cor"]:not([type="color"])';
    await p.fill(txt, 'zz'); await p.press(txt, 'Tab'); await p.waitForTimeout(400);
    await p.fill(txt, 'C0F'); await p.press(txt, 'Tab'); await p.waitForTimeout(2500);
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('.cor-livre').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/cor-editor.png` }); }
    const salvo = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
    const cv = salvo && salvo.dados.convite;
    c.verificar(temSeletor, 'editor mostra o seletor de cor');
    c.verificar(cv && cv.estilo === 'personalizada' && cv.cor === '#cc00ff', `editor salva a cor em hexadecimal (${cv && cv.cor})`);
    c.verificar(await p.$eval('input[type="color"][data-evc="convite.cor"]', (i) => i.value) === '#cc00ff', 'seletor e código ficam iguais');
    await p.context().close();
  }

  // Símbolo do carimbo: Envelope com coração, Gol com letras (a cera troca a bola)
  for (const [tipo, abertura, marca, rot] of [
    ['envelope', { tipo: 'envelope', selo: 'coracao' }, 'M50 70C31', 'Envelope com carimbo de coração'],
    ['gol', { tipo: 'gol', selo: 'texto', selo_texto: 'Ravi' }, '>Rav</text>', 'Gol com carimbo de letras (até 3)'],
  ]) {
    const ev = await novoEvento(dono, { nome: `Selo ${tipo}`, data: '2031-01-10', convite: { titulo: `Selo ${tipo}`, abertura } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await p.goto(`${SITE}convite.html?e=${ev}&abertura=1`); await p.waitForTimeout(1500);
    const html = await p.evaluate(() => { const h = [...document.body.children].find((x) => x.shadowRoot && x.shadowRoot.querySelector('.selo, .gol-selo')); const e = h && h.shadowRoot.querySelector('.selo, .gol-selo'); return e ? e.innerHTML : ''; });
    c.verificar(html.includes(marca), rot);
    c.verificar(!p.erros.length, `${rot}: sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
    await p.context().close();
  }

  // Carimbo opcional nas outras aberturas: aparece só quando escolhido
  for (const tipo of ['cortina', 'presente', 'livro', 'confete']) {
    for (const selo of ['coracao', undefined]) {
      const ev = await novoEvento(dono, { nome: `Carimbo ${tipo}`, data: '2031-01-10', convite: { titulo: `Carimbo ${tipo}`, abertura: { tipo, ...(selo ? { selo } : {}) } } });
      await publicar(ev);
      const p = await pagina({ reducedMotion: 'no-preference' });
      await p.goto(`${SITE}convite.html?e=${ev}&abertura=1`); await p.waitForTimeout(1200);
      const html = await p.evaluate(() => { const h = [...document.body.children].find((x) => x.shadowRoot && x.shadowRoot.querySelector('.cena')); const e = h && h.shadowRoot.querySelector('.carimbo'); return e ? e.innerHTML : null; });
      c.verificar(selo ? !!html && html.includes('M50 70C31') : html === null, `${tipo}: ${selo ? 'carimbo de coração aparece' : 'sem escolha, fica sem carimbo'}`);
      c.verificar(!p.erros.length, `${tipo} carimbo: sem erros${p.erros.length ? `: ${p.erros[0]}` : ''}`);
      await p.context().close();
    }
  }

  // Editor: o símbolo do carimbo aparece no Envelope e salva a escolha
  {
    const ev = await novoEvento(dono, { nome: 'Editor selo', data: '2031-01-10', convite: { titulo: 'Editor selo', abertura: { tipo: 'envelope' } } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await entrar(p, dono, `#evento/${ev}`);
    await p.evaluate(() => document.querySelector('[data-ev-aba="convite"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('[data-conv-sub="personalizar"]').click()); await p.waitForTimeout(400);
    const temGaleria = (await p.locator('input[name="ab-selo"]').count()) >= 10;
    await p.check('input[name="ab-selo"][value="texto"]'); await p.waitForTimeout(800);
    await p.fill('input[data-evc="convite.abertura.selo_texto"]', 'Ravi'); await p.press('input[data-evc="convite.abertura.selo_texto"]', 'Tab'); await p.waitForTimeout(2500);
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('.selo-cfg').scrollIntoView({ block: 'center' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/selo-editor.png` }); }
    const salvo = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
    const ab = salvo && salvo.dados.convite.abertura;
    c.verificar(temGaleria, 'editor mostra os símbolos do carimbo');
    c.verificar(ab && ab.selo === 'texto' && ab.selo_texto === 'Rav', `editor salva o carimbo de letras (${ab && ab.selo}/${ab && ab.selo_texto})`);
    await p.context().close();
  }

  // Editor: escolher "Cortina" salva no evento
  {
    const ev = await novoEvento(dono, { nome: 'Editor', data: '2031-01-10', convite: { titulo: 'Editor' } });
    await publicar(ev);
    const p = await pagina({ reducedMotion: 'no-preference' });
    await entrar(p, dono, `#evento/${ev}`);
    await p.evaluate(() => document.querySelector('[data-ev-aba="convite"]').click()); await p.waitForTimeout(400);
    await p.evaluate(() => document.querySelector('[data-conv-sub="personalizar"]').click()); await p.waitForTimeout(400);
    await p.check('input[name="ab-tipo"][value="cortina"]'); await p.waitForTimeout(2500);
    if (process.env.TESTE_FOTOS) { await p.evaluate(() => document.querySelector('.ab-cfg').scrollIntoView({ block: 'start' })); await p.screenshot({ path: `${process.env.TESTE_FOTOS}/abertura-editor.png` }); }
    const salvo = (await api('/dados/eventos', { chave: dono.token })).j.find((x) => x.id === ev);
    c.verificar(salvo && salvo.dados.convite.abertura && salvo.dados.convite.abertura.tipo === 'cortina', 'editor salva a abertura escolhida');
    c.verificar(!!(await p.$('.ab-cfg a[href*="abertura=1"]')), 'botão "Ver a abertura" disponível');
    await p.context().close();
  }
  return c;
}
