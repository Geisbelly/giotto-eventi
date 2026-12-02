// Funções comuns dos testes. Tudo roda contra a API local (banco temporário) e o site servido pelo rodar.mjs.
import { chromium } from 'playwright';

export const API = process.env.TESTE_API;
export const SITE = process.env.TESTE_SITE;
export const CHAVE_ADMIN = process.env.TESTE_CHAVE;
export const SENHA = 'senha-de-teste-123';

let navegador = null;
export async function browser() {
  if (!navegador) navegador = await chromium.launch();
  return navegador;
}
export async function fecharBrowser() { if (navegador) await navegador.close(); navegador = null; }

// Página nova num contexto limpo. `erros` junta erros de página e bloqueios da regra de segurança (CSP).
export async function pagina(opts = {}) {
  const ctx = await (await browser()).newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block', ...opts });
  const p = await ctx.newPage();
  p.erros = [];
  p.on('pageerror', (e) => p.erros.push(`erro: ${e.message}`));
  p.on('console', (m) => { if (/Content Security Policy|Refused to/i.test(m.text())) p.erros.push(`CSP: ${m.text().slice(0, 200)}`); });
  return p;
}

export async function api(caminho, { metodo = 'GET', corpo, chave, ip } = {}) {
  const r = await fetch(`${API}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', ...(chave ? { 'X-Chave': chave } : {}), ...(ip ? { 'CF-Connecting-IP': ip } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const j = await r.json().catch(() => null);
  return { status: r.status, j, headers: r.headers };
}
export const admin = (caminho, opts = {}) => api(caminho, { ...opts, chave: CHAVE_ADMIN });

let n = 0;
export async function novaConta(nome = 'Teste') {
  const email = `${nome.toLowerCase().replace(/\W/g, '')}.${Date.now()}.${n++}@teste.local`;
  // Cada conta de teste vem de um endereço diferente, para não esbarrar no limite de cadastros por endereço.
  const r = await api('/conta/cadastro', { metodo: 'POST', corpo: { nome, email, senha: SENHA }, ip: `10.9.${n % 250}.${Math.floor(Math.random() * 250)}` });
  if (r.status !== 201) throw new Error(`cadastro falhou: ${r.status} ${JSON.stringify(r.j)}`);
  return { ...r.j, email };
}
export async function novoEvento(conta, dados) {
  const id = `ev-teste-${Date.now()}-${n++}`;
  const r = await api(`/dados/eventos/${id}`, { metodo: 'PUT', chave: conta.token, corpo: { id, atualizado_em: new Date().toISOString(), ...dados } });
  if (r.status !== 200) throw new Error(`evento falhou: ${r.status} ${JSON.stringify(r.j)}`);
  return id;
}
export const publicar = (id) => admin(`/admin/eventos/${id}`, { metodo: 'PUT', corpo: { ativo: true } });

// Abre o site já logado com a conta (ou como visitante, sem conta).
export async function entrar(p, conta, rota = '#espacos') {
  await p.goto(SITE + 'termos.html'); // página sem o app: nada corre junto com a preparação do aparelho
  await p.evaluate((c) => {
    localStorage.clear();
    if (c) { localStorage.setItem('lep.chave', JSON.stringify(c.token)); localStorage.setItem('lep.usuario', JSON.stringify(c.usuario)); }
  }, conta ? { token: conta.token, usuario: conta.usuario } : null);
  await p.goto(SITE + rota);
  await p.reload();
  await p.waitForTimeout(1500);
}

// Registro de resultados de um caso.
export function caso(nome) {
  const r = { nome, ok: 0, falhas: [] };
  r.verificar = (cond, msg) => { if (cond) r.ok++; else r.falhas.push(msg); console.log(`   ${cond ? '✓' : '✗'} ${msg}`); };
  return r;
}

// Espera uma condição (assíncrona) ficar verdadeira, consultando a cada meio segundo. Evita esperas fixas,
// que passam numa máquina rápida e falham numa lenta (como a do GitHub).
export async function ate(cond, ms = 15000) {
  const fim = Date.now() + ms;
  for (;;) {
    if (await cond()) return true;
    if (Date.now() > fim) return false;
    await new Promise((r) => setTimeout(r, 500));
  }
}
