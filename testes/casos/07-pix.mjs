// Pix copia e cola e QR Code na tela de publicar: formato do Banco Central (BR Code), valor, código do evento e CRC.
import { caso, pagina, entrar, novaConta, novoEvento } from '../lib.mjs';

// CRC16-CCITT (0x1021, início 0xFFFF), escrito de novo aqui para não depender do código do site.
function crc(t) {
  let c = 0xffff;
  for (const ch of t) { c ^= ch.charCodeAt(0) << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const campos = (s) => { const o = {}; let i = 0; while (i < s.length) { const id = s.slice(i, i + 2), n = Number(s.slice(i + 2, i + 4)); o[id] = s.slice(i + 4, i + 4 + n); i += 4 + n; } return o; };

export default async function () {
  const c = caso('Pix copia e cola');
  c.verificar(crc('00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304') === '1D3D',
    'CRC confere com o exemplo do manual do Banco Central');
  const a = await novaConta('Pix');
  const ev = await novoEvento(a, { nome: 'Rascunho Pix', data: '2030-11-01' });
  const p = await pagina();
  await entrar(p, a, `#evento/${ev}`);
  await p.waitForSelector('#pix-qr svg', { timeout: 10000 }).catch(() => {});
  const cc = await p.$eval('#pix-qr', (x) => x.dataset.cc).catch(() => '');
  const cod = await p.$eval('.pix-cc-txt strong', (x) => x.textContent.trim()).catch(() => '');
  const f = campos(cc);
  c.verificar(cc.startsWith('000201') && f['26'] && f['26'].includes('br.gov.bcb.pix'), 'código no formato BR Code, com a chave Pix');
  c.verificar(f['54'] === '29.90' && f['53'] === '986', 'valor de R$ 29,90 em reais já preenchido');
  c.verificar(/^GIOTTO[0-9A-Z]{6}$/.test(cod) && f['62'] === `05${String(cod.length).padStart(2, '0')}${cod}`, `código do evento (${cod}) vai no Pix`);
  c.verificar(cc.length > 8 && crc(cc.slice(0, -4)) === cc.slice(-4), 'CRC do código confere');
  c.verificar(!!(await p.$('#pix-qr svg')), 'QR Code desenhado (biblioteca servida pelo próprio site)');
  c.verificar(!p.erros.length, `sem erro nem bloqueio de segurança${p.erros.length ? `: ${p.erros[0]}` : ''}`);
  await p.context().close();
  return c;
}
