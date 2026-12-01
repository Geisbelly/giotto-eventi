/* Símbolos do carimbo (selo de cera do Envelope e da abertura Gol). Usado pelo editor (app.js) e pelo convite (convite.js).
   Cada desenho cabe num círculo de raio ~25 em volta de (50, 50), num viewBox 0 0 100 100, e usa currentColor
   (o convite pinta duas vezes, com deslocamento, para dar o relevo na cera). */
(() => {
  'use strict';
  const L = (d, w = 3) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const C = (cx, cy, r, w = 3) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;
  const E = (cx, cy, rx, ry, w = 3) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="currentColor" stroke-width="${w}"/>`;
  const pol = (n, r1, r2, cx = 50, cy = 50, rot = -90) => Array.from({ length: n * (r2 ? 2 : 1) }, (_, i) => {
    const a = (rot + (360 / (n * (r2 ? 2 : 1))) * i) * Math.PI / 180, r = r2 && i % 2 ? r2 : r1;
    return `${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  });
  const raio = (i, n, r1, r2, w) => { const a = (i / n) * Math.PI * 2; return `<line x1="${(50 + Math.cos(a) * r1).toFixed(2)}" y1="${(50 + Math.sin(a) * r1).toFixed(2)}" x2="${(50 + Math.cos(a) * r2).toFixed(2)}" y2="${(50 + Math.sin(a) * r2).toFixed(2)}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`; };
  const bolaPts = pol(5, 8);
  const DESENHOS = {
    sol: C(50, 50, 11, 2.6) + Array.from({ length: 16 }, (_, i) => raio(i, 16, 16, i % 2 ? 22 : 27, i % 2 ? 2.2 : 2.8)).join(''),
    coracao: L('M50 70C31 57 25 47 27 38 29 30 38 27 44 31 47 33 49 35 50 38 51 35 53 33 56 31 62 27 71 30 73 38 75 47 69 57 50 70Z'),
    estrela: L(`M${pol(5, 25, 10.5, 50, 52).join('L')}Z`),
    bola: C(50, 50, 23) + L(`M${bolaPts.join('L')}Z`, 2.6) + pol(5, 8).map((p, i) => { const [x, y] = pol(5, 23)[i].split(' '); return L(`M${p}L${x} ${y}`, 2.4); }).join(''),
    coroa: L('M29 66H71M31 66 27 38 40 50 50 31 60 50 73 38 69 66') + C(27, 36, 2.6, 2.4) + C(50, 29, 2.6, 2.4) + C(73, 36, 2.6, 2.4),
    flor: [0, 72, 144, 216, 288].map((a) => { const r = (a - 90) * Math.PI / 180; return C((50 + Math.cos(r) * 13).toFixed(1), (50 + Math.sin(r) * 13).toFixed(1), 9, 2.6); }).join('') + C(50, 50, 5.5, 2.6),
    balao: E(50, 43, 15, 18) + L('M46.5 61.5 50 65.5 53.5 61.5Z', 2.4) + L('M50 66Q45 71 50 75T50 80', 2.4),
    bolo: L('M30 70V54Q30 50 34 50H66Q70 50 70 54V70ZM30 59Q35 63 40 59T50 59T60 59T70 59M26 70H74M50 50V41') + L('M50 29Q55 34 50 38Q45 34 50 29Z', 2.4),
    lua: L('M57 27A23 23 0 1 0 73 60 18 18 0 1 1 57 27Z') + L(`M${pol(4, 6, 2, 68, 33).join('L')}Z`, 2),
    aneis: C(42, 56, 13) + C(58, 56, 13) + L('M37 36 42 31 47 36 42 41Z', 2.4),
    musica: E(39, 66, 7.5, 5.8) + E(61, 61, 7.5, 5.8) + L('M46.5 65V32L68.5 27V60M46.5 41 68.5 36'),
    presente: L('M31 47H69V71H31ZM28 38H72V47H28ZM50 38V71M50 38C44 27 33 30 40 38M50 38C56 27 67 30 60 38'),
    pezinho: E(50, 59, 11, 14.5) + C(40, 38, 3.4, 2.4) + C(47, 34, 3.4, 2.4) + C(55, 34.5, 3, 2.4) + C(61.5, 38, 2.6, 2.4) + C(65.5, 43, 2.2, 2.2),
    patinha: E(50, 60, 12, 10) + E(36, 45, 4.6, 6) + E(45, 36, 4.6, 6) + E(55, 36, 4.6, 6) + E(64, 45, 4.6, 6),
    arcoiris: L('M26 64A24 24 0 0 1 74 64M33 64A17 17 0 0 1 67 64M40 64A10 10 0 0 1 60 64'),
    cruz: L('M50 26V74M37 40H63'),
    capelo: L('M25 44 50 33 75 44 50 55ZM36 49V61Q50 68 64 61V49M75 44V59') + C(75, 61, 2.2, 2.2),
  };
  const LISTA = [['sol', 'Sol'], ['coracao', 'Coração'], ['estrela', 'Estrela'], ['bola', 'Bola'], ['coroa', 'Coroa'], ['flor', 'Flor'],
    ['balao', 'Balão'], ['bolo', 'Bolo'], ['lua', 'Lua'], ['aneis', 'Alianças'], ['musica', 'Música'], ['presente', 'Presente'],
    ['pezinho', 'Pezinho'], ['patinha', 'Patinha'], ['arcoiris', 'Arco-íris'], ['cruz', 'Cruz'], ['capelo', 'Formatura'], ['texto', 'Letras ou emoji']];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Até 3 caracteres visíveis (um emoji composto conta como um).
  function textoCurto(t) {
    const s = String(t || '').trim();
    if (!s) return '';
    const partes = typeof Intl !== 'undefined' && Intl.Segmenter ? [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : Array.from(s);
    return partes.slice(0, 3).join('');
  }
  function desenho(chave, texto, fonte) {
    if (chave === 'texto') {
      const t = textoCurto(texto);
      if (!t) return DESENHOS.sol;
      const n = Array.from(t).length > 2 ? 3 : Array.from(t).length;
      const tam = n >= 3 ? 21 : n === 2 ? 28 : 38;
      return `<text x="50" y="51" text-anchor="middle" dominant-baseline="central" fill="currentColor" font-size="${tam}" font-weight="600" letter-spacing="-.5" style="font-family: ${esc(fonte || 'Georgia, serif')}">${esc(t)}</text>`;
    }
    return DESENHOS[chave] || DESENHOS.sol;
  }
  window.GIOTTO_SELOS = { LISTA, desenho, textoCurto, existe: (k) => k === 'texto' || k in DESENHOS };
})();
