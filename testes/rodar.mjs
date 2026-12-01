// Executor dos testes: copia a API para uma pasta temporária (banco e segredos de teste, sem tocar no
// .dev.vars nem no banco local de quem desenvolve), sobe o `wrangler dev`, serve o site apontando para essa API
// e roda os casos em casos/. Uso:  cd testes && npm install && npm test   (ou: npm test -- vazamento)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, statSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..');
const PORTA_API = Number(process.env.PORTA_API || 8797);
const PORTA_SITE = Number(process.env.PORTA_SITE || 8098);
const WRANGLER = join(RAIZ, 'worker', 'node_modules', 'wrangler', 'bin', 'wrangler.js');

if (!existsSync(WRANGLER)) { console.error('Falta o wrangler: rode `npm install` na pasta worker.'); process.exit(1); }

// 1. API numa pasta temporária, com segredos de teste.
const tmp = mkdtempSync(join(tmpdir(), 'giotto-testes-'));
for (const f of ['src', 'wrangler.toml', 'schema.sql']) cpSync(join(RAIZ, 'worker', f), join(tmp, f), { recursive: true });
const CHAVE = randomBytes(18).toString('hex');
writeFileSync(join(tmp, '.dev.vars'), [
  `CHAVE_EDICAO=${CHAVE}`, 'ADMIN_EMAILS=admin@teste.local', 'PIX_CHAVE=00000000000', 'PIX_NOME=Conta de Teste', 'PIX_BANCO=Banco Teste',
  'PRAZO_CONFERENCIA=1 dia útil', 'PBKDF2_ITER=10000',
].join('\n'));
const wr = (args, opts = {}) => spawn(process.execPath, [WRANGLER, ...args], { cwd: tmp, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, ...opts });
const esperarFim = (proc) => new Promise((ok, falha) => proc.on('exit', (c) => (c === 0 ? ok() : falha(new Error(`saiu com ${c}`)))));

console.log('• Criando o banco de teste…');
await esperarFim(wr(['d1', 'execute', 'locais-eventos-palmas', '--local', '--file', 'schema.sql'], { stdio: 'ignore' }));
console.log('• Subindo a API…');
const apiProc = wr(['dev', '--port', String(PORTA_API), '--ip', '127.0.0.1'], { stdio: ['ignore', 'pipe', 'pipe'] });
let logApi = '';
apiProc.stdout.on('data', (d) => { logApi += d; }); apiProc.stderr.on('data', (d) => { logApi += d; });

// 2. Site: arquivos do repositório, com o config.js apontando para a API de teste.
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const site = createServer((req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (caminho === '/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    return res.end(`window.LEP_CONFIG = { apiUrl: 'http://127.0.0.1:${PORTA_API}' };`);
  }
  let arq = normalize(join(RAIZ, caminho === '/' ? 'index.html' : caminho));
  // Como o GitHub Pages: pasta serve o index.html dela (ex.: /locais/).
  if (existsSync(arq) && statSync(arq).isDirectory() && existsSync(join(arq, 'index.html'))) arq = join(arq, 'index.html');
  if (!arq.startsWith(RAIZ) || /[\\/](worker|testes|\.git)[\\/]/.test(arq.slice(RAIZ.length)) || !existsSync(arq) || statSync(arq).isDirectory()) {
    res.writeHead(404); return res.end('não encontrado');
  }
  res.writeHead(200, { 'Content-Type': TIPOS[extname(arq)] || 'application/octet-stream' });
  res.end(readFileSync(arq));
});
await new Promise((ok) => site.listen(PORTA_SITE, '127.0.0.1', ok));

// Espera a API responder.
const inicio = Date.now();
for (;;) {
  try { if ((await fetch(`http://127.0.0.1:${PORTA_API}/config`)).ok) break; } catch { /* ainda subindo */ }
  if (Date.now() - inicio > 60000) { console.error('A API não subiu em 60 s.\n' + logApi.slice(-2000)); encerrar(1); }
  await new Promise((r) => setTimeout(r, 500));
}

process.env.TESTE_API = `http://127.0.0.1:${PORTA_API}`;
process.env.TESTE_SITE = `http://127.0.0.1:${PORTA_SITE}/`;
process.env.TESTE_CHAVE = CHAVE;

// 3. Casos (todos, ou só os nomes passados na linha de comando).
const { fecharBrowser } = await import('./lib.mjs');
const filtro = process.argv.slice(2);
const casos = readdirSync(join(AQUI, 'casos')).filter((f) => f.endsWith('.mjs')).sort()
  .filter((f) => !filtro.length || filtro.some((x) => f.includes(x)));
const resultados = [];
for (const f of casos) {
  console.log(`\n▶ ${f.replace('.mjs', '')}`);
  const t0 = Date.now();
  try {
    const r = await (await import(join(AQUI, 'casos', f))).default();
    resultados.push({ ...r, ms: Date.now() - t0 });
  } catch (e) {
    console.log(`   ✗ quebrou: ${e.stack || e}`);
    resultados.push({ nome: f, ok: 0, falhas: [`quebrou: ${e.message}`], ms: Date.now() - t0 });
  }
}
await fecharBrowser();

console.log('\n──────── Resumo ────────');
let totalFalhas = 0;
for (const r of resultados) {
  totalFalhas += r.falhas.length;
  console.log(`${r.falhas.length ? '✗' : '✓'} ${r.nome}: ${r.ok} ok${r.falhas.length ? `, ${r.falhas.length} falha(s)` : ''} (${(r.ms / 1000).toFixed(1)} s)`);
}
console.log(totalFalhas ? `\n${totalFalhas} falha(s).` : '\nTudo certo.');
encerrar(totalFalhas ? 1 : 0);

function encerrar(codigo) {
  apiProc.kill('SIGTERM');
  site.close();
  try { rmSync(tmp, { recursive: true, force: true }); } catch { /* pasta temporária */ }
  setTimeout(() => process.exit(codigo), 300);
}
