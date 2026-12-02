// API do Giotto Eventi: Cloudflare Worker + D1.
//
// Credencial: header X-Chave (ou Authorization: Bearer) com o token da sessão de uma conta, ou a chave de
// edição antiga (CHAVE_EDICAO), que vale como admin e enxerga tudo como antes das contas.
//
// Contas
//   GET  /config               -> preço por evento, chave PIX e, se configurados, WhatsApp de suporte e prazo de conferência (público)
//   POST /conta/cadastro       -> { nome, email, senha } cria a conta e já entra
//   POST /conta/entrar         -> { email, senha } devolve { token, usuario }
//   POST /conta/sair           -> encerra a sessão do token enviado
//   GET  /conta                -> quem está logado
//   PUT  /conta                -> { nome?, senha_atual?, senha_nova? }
//   GET  /conta/dados          -> cópia de tudo o que a conta guarda (LGPD: acesso aos dados)
//   POST /conta/excluir        -> { senha } apaga a própria conta, os eventos e as respostas (LGPD)
//   GET  /verificar            -> 204 se a credencial vale
//
// Catálogo e planejamento
//   GET  /visitas              -> avaliações de quem está logado (sem login, lista vazia)
//   PUT  /visitas/:local_id    -> grava a avaliação de quem está logado
//   GET  /dados/:colecao       -> locais e fornecedores são públicos; eventos só os da conta (?evento=id filtra confirmações)
//   PUT  /dados/:colecao/:id   -> locais e fornecedores pedem login (excluir é do admin); eventos só do dono;
//                                 confirmações do convidado sem login, só para evento publicado
//   GET  /convite/:evento      -> só o que o convidado vê; rascunho só abre para o dono (402 para os outros)
//
// Organizar junto (outras contas que também cuidam de um evento)
//   GET  /organizadores/:evento          -> quem organiza (dono e convidados a organizar); só para quem organiza
//   POST /organizadores/:evento          -> { email } o dono adiciona outra conta (até 5)
//   POST /organizadores/:evento/remover  -> { usuario_id } o dono tira alguém; quem foi adicionado pode sair
//   POST /organizadores/:evento/link     -> o dono cria um link de convite (vale 7 dias; guarda só o SHA-256 do código)
//   POST /organizadores/:evento/link/cancelar -> o dono invalida todos os links do evento
//   POST /organizar/aceitar              -> { token } quem abriu o link (com conta) passa a organizar junto
//
// Pagamento por evento (PIX manual: o organizador paga e avisa, o admin confere e libera)
//   POST /pagamentos/aviso     -> { evento, nota? } "já paguei" (fica pendente no console)
//   POST /pagamentos/situacao  -> { evento } se o evento está publicado e se já há aviso pendente
//   POST /pagamentos/cancelar  -> { evento } "avisei por engano": cancela o aviso pendente
//
// Console de admin (papel admin ou chave antiga)
// Sugestões de local novo ou correção (no lugar das issues do GitHub)
//   POST /sugestoes            -> { tipo: novo | correcao, nome, texto, local_id?, contato? } (conta)
//
//   GET  /admin/resumo | /admin/usuarios | /admin/eventos | /admin/pagamentos | /admin/sugestoes
//        (eventos trazem grupo: cliente | admin; o resumo conta os de clientes em eventos.clientes)
//   PUT  /admin/sugestoes/:id  -> { status: nova | resolvida | descartada }
//   PUT  /admin/usuarios/:id   -> { papel?, bloqueado?, senha? }
//   POST /admin/usuarios/:id/excluir -> { confirmar: e-mail da conta } apaga a conta, os eventos e as respostas (LGPD)
//   PUT  /admin/eventos/:id    -> { ativo?, dono_email?, preco_centavos? } (liberar com aviso pendente aprova o aviso;
//                                 preco_centavos: taxa só deste evento, null volta para a geral)
//   PUT  /admin/config         -> { preco_evento_centavos } taxa geral de publicar (null volta para a do wrangler.toml)
//   PUT  /admin/pagamentos/:id -> { status: recusado | cancelado | reembolsado }

const MAX_BYTES = 20_000;
const MAX_BYTES_DADOS = 300_000;
const MAX_HTML = 200_000; // campos *_html (modelo de convite feito pelo organizador)
const SESSAO_DIAS = 30;
const PRECO_PADRAO = 2990; // centavos
// Catálogo: público para ler, gravar pede login. Eventos e confirmações têm regras próprias abaixo.
const COLECOES = ['locais', 'fornecedores', 'eventos', 'confirmacoes'];
const RE_ID = /^[a-z0-9-]{1,80}$/;
const RE_EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const enc = new TextEncoder();
const agora = () => new Date().toISOString();

/* ============ utilidades ============ */
async function registro(env, col, id) {
  const r = await env.DB.prepare('SELECT dados FROM registros WHERE colecao = ?1 AND id = ?2').bind(col, id).first();
  return r ? JSON.parse(r.dados) : null;
}

// O que o convite mostra. Nada de contato, lista de convidados, orçamento, gastos ou escolhas.
function eventoPublico(ev, convId) {
  const conv = (Array.isArray(ev.convidados) ? ev.convidados : []).find((c) => c && c.id === convId);
  const convite = { ...(ev.convite && typeof ev.convite === 'object' ? ev.convite : {}) };
  if ((Array.isArray(ev.itens_festa) ? ev.itens_festa : []).some((i) => i && i.sexo)) convite.pedir_sexo = true;
  return {
    id: ev.id, nome: ev.nome || '', data: ev.data || '', hora_inicio: ev.hora_inicio || '', hora_fim: ev.hora_fim || '',
    tema: ev.tema || '', organiza: ev.organiza || '', convite,
    presentes: (Array.isArray(ev.presentes) ? ev.presentes : []).filter((g) => g && g.nome)
      .map((g) => ({ id: g.id, nome: g.nome, link: g.link || '' })),
    convidados: conv ? [{ id: conv.id, nome: conv.nome || '', lugares: conv.lugares ?? null }] : [],
  };
}
const CRITERIOS = ['preco', 'estrutura', 'localizacao', 'atendimento', 'ambiente', 'qualidade', 'confianca', 'flexibilidade'];

function cors(env, req) {
  const origem = req.headers.get('Origin') || '';
  const permitidas = (env.ORIGENS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = permitidas.includes(origem) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  return {
    'Access-Control-Allow-Origin': ok ? origem : permitidas[0] || '',
    'Access-Control-Allow-Methods': 'GET, PUT, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Chave, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(dados, status, headers) {
  return new Response(dados == null ? null : JSON.stringify(dados), {
    status, headers: { ...headers, ...(dados == null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }) },
  });
}

async function lerJson(req, max = MAX_BYTES) {
  const corpo = await req.text();
  if (corpo.length > max) return { erro: 'muito grande', status: 413 };
  try {
    const d = JSON.parse(corpo || '{}');
    if (!d || typeof d !== 'object' || Array.isArray(d)) return { erro: 'formato inválido', status: 400 };
    return { d };
  } catch { return { erro: 'json inválido', status: 400 }; }
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64url = (buf) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256(txt) { return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(txt))); }
const hex = (u8) => [...u8].map((x) => x.toString(16).padStart(2, '0')).join('');
async function iguais(a, b) {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(x, y);
}

/* ============ senhas e sessões ============ */
// PBKDF2-SHA256. O Worker aceita até 100 mil iterações; o número fica gravado junto para poder mudar depois.
async function derivar(senha, sal, iter) {
  const k = await crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iter }, k, 256));
}
async function hashSenha(senha, env) {
  const iter = Math.min(100_000, Math.max(10_000, Number(env.PBKDF2_ITER) || 100_000));
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${iter}$${b64(sal)}$${b64(await derivar(senha, sal, iter))}`;
}
async function senhaConfere(senha, guardada) {
  const [alg, it, s, h] = String(guardada || '').split('$');
  if (alg !== 'pbkdf2' || !it || !s || !h) return false;
  const calc = await derivar(senha, deB64(s), Number(it));
  const esp = deB64(h);
  return calc.length === esp.length && crypto.subtle.timingSafeEqual(calc, esp);
}
// Limite de senhas erradas: por e-mail (8 em 15 min) e por endereço de internet (40 em 15 min).
// A tabela é criada aqui mesmo na primeira vez, para não depender de rodar o schema.sql de novo.
const TENTATIVAS = { e: 8, i: 40, r: 40, c: 10 };
// Contas novas: até 10 a cada 15 min por endereço de rede (cada cadastro custa o cálculo da senha).
// Convidados: até 40 respostas novas a cada 15 min por endereço de rede em cada evento, e até 3000 por evento.
const MAX_RESPOSTAS_EVENTO = 3000;
// Impressão digital da resposta no convite público: o convidado reconhece a própria reserva sem que o id
// (que autoriza mudar a resposta) apareça para quem abre o link geral.
const refResposta = async (id) => hex(await sha256(`resposta:${id}`)).slice(0, 20);
const JANELA_MIN = 15;
let tabelaTentativas = false;
async function garantirTentativas(DB) {
  if (tabelaTentativas) return;
  await DB.prepare('CREATE TABLE IF NOT EXISTS tentativas (chave TEXT PRIMARY KEY, n INTEGER NOT NULL, ate TEXT NOT NULL)').run();
  tabelaTentativas = true;
}
const chavesTentativa = (req, email) => [`e:${email}`, `i:${req.headers.get('CF-Connecting-IP') || 'local'}`];
// Minutos que faltam se alguma das chaves passou do limite; 0 se pode tentar.
async function esperaTentativas(env, chaves) {
  await garantirTentativas(env.DB);
  let falta = 0;
  for (const k of chaves) {
    const r = await env.DB.prepare('SELECT n, ate FROM tentativas WHERE chave = ?1').bind(k).first();
    if (r && r.ate > agora() && r.n >= TENTATIVAS[k[0]]) falta = Math.max(falta, Math.ceil((Date.parse(r.ate) - Date.now()) / 60000));
  }
  return falta;
}
async function errouSenha(env, chaves) {
  await garantirTentativas(env.DB);
  const ate = new Date(Date.now() + JANELA_MIN * 60000).toISOString();
  await env.DB.batch(chaves.map((k) => env.DB.prepare(
    `INSERT INTO tentativas (chave, n, ate) VALUES (?1, 1, ?2)
     ON CONFLICT(chave) DO UPDATE SET n = CASE WHEN ate < ?3 THEN 1 ELSE n + 1 END, ate = CASE WHEN ate < ?3 THEN ?2 ELSE ate END`,
  ).bind(k, ate, agora())));
}
async function acertouSenha(env, email) {
  await garantirTentativas(env.DB);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM tentativas WHERE chave = ?1').bind(`e:${email}`),
    env.DB.prepare('DELETE FROM tentativas WHERE ate < ?1').bind(agora()),
  ]);
}
const muitasTentativas = (min, h) => json({ erro: 'muitas tentativas', minutos: min }, 429, { ...h, 'Retry-After': String(min * 60) });

async function criarSessao(env, usuarioId) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const expira = new Date(Date.now() + SESSAO_DIAS * 864e5).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessoes WHERE expira_em < ?1').bind(agora()),
    env.DB.prepare('INSERT INTO sessoes (token, usuario_id, criado_em, expira_em) VALUES (?1, ?2, ?3, ?4)')
      .bind(hex(await sha256(token)), usuarioId, agora(), expira),
    env.DB.prepare('UPDATE usuarios SET ultimo_acesso = ?1 WHERE id = ?2').bind(agora(), usuarioId),
  ]);
  return token;
}
const credencial = (req) => req.headers.get('X-Chave') || (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');

// Quem fez o pedido: null, a chave antiga ({ tipo: 'legado', admin }) ou uma conta ({ tipo: 'usuario', ... }).
async function autenticar(req, env) {
  const c = credencial(req);
  if (!c || c.length > 300) return null;
  if (env.CHAVE_EDICAO && (await iguais(c, env.CHAVE_EDICAO))) return { tipo: 'legado', admin: true, id: null, nome: 'Chave de edição' };
  const r = await env.DB.prepare(
    `SELECT u.id, u.email, u.nome, u.papel, u.bloqueado, s.expira_em FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?1`,
  ).bind(hex(await sha256(c))).first();
  if (!r || r.bloqueado || r.expira_em < agora()) return null;
  return { tipo: 'usuario', id: r.id, email: r.email, nome: r.nome, papel: r.papel, admin: r.papel === 'admin' };
}
const adminEmails = (env) => (env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const usuarioPublico = (u) => ({ id: u.id, email: u.email, nome: u.nome, papel: u.papel, ...(u.tipo === 'legado' ? { legado: true } : {}) });
// Taxa de publicar um evento. O admin muda a geral no console (tabela ajustes) e pode dar uma taxa só para um
// evento (eventos_conta.preco_centavos). Sem ajuste, vale PRECO_EVENTO_CENTAVOS do wrangler.toml.
const PRECO_MIN = 100, PRECO_MAX = 1_000_000; // R$ 1,00 a R$ 10.000,00
const centavosValidos = (v) => Number.isInteger(v) && v >= PRECO_MIN && v <= PRECO_MAX;
const precoEnv = (env) => Math.max(PRECO_MIN, Math.round(Number(env.PRECO_EVENTO_CENTAVOS) || PRECO_PADRAO));
let tabelaAjustes = false;
async function garantirAjustes(DB) {
  if (tabelaAjustes) return;
  await DB.prepare('CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL, atualizado_em TEXT NOT NULL)').run();
  try { await DB.prepare('ALTER TABLE eventos_conta ADD COLUMN preco_centavos INTEGER').run(); } catch { /* a coluna já existe */ }
  tabelaAjustes = true;
}
async function precoGeral(env) {
  await garantirAjustes(env.DB);
  const r = await env.DB.prepare("SELECT valor FROM ajustes WHERE chave = 'preco_evento_centavos'").first();
  const v = r ? Number(r.valor) : NaN;
  return centavosValidos(v) ? v : precoEnv(env);
}
const precoDoEvento = async (env, conta) => (conta && centavosValidos(conta.preco_centavos) ? conta.preco_centavos : precoGeral(env));
// Plano grátis (evento em rascunho, ainda não pago): o que dá para usar antes de publicar.
// Vale aqui também, para não depender só da tela. 0 = só depois de publicar.
const LIMITE_GRATIS = { convidados: 3, presentes: 3, itens_festa: 2, tarefas: 0, cronograma: 0 };
const contaLista = (o, k) => (Array.isArray(o && o[k]) ? o[k].filter((x) => x && String(k === 'tarefas' ? x.texto : k === 'cronograma' ? x.oque : x.nome || '').trim()).length : 0);
// Devolve a lista que passou do limite (só barra quando cresce: o que já existia antes continua).
function passaLimite(novo, antes) {
  for (const [k, max] of Object.entries(LIMITE_GRATIS)) {
    const v = contaLista(novo, k);
    if (v > max && v > contaLista(antes, k)) return k;
  }
  return null;
}
const configPublica = async (env) => ({
  limites_gratis: LIMITE_GRATIS,
  preco_evento_centavos: await precoGeral(env),
  pix: env.PIX_CHAVE ? { chave: env.PIX_CHAVE, nome: env.PIX_NOME || '', banco: env.PIX_BANCO || '' } : null,
  whatsapp: String(env.SUPORTE_WHATSAPP || '').replace(/\D/g, '').slice(0, 15) || null,
  prazo: String(env.PRAZO_CONFERENCIA || '').trim().slice(0, 60) || null,
});

/* ============ dono e situação dos eventos ============ */
// Quem organiza junto fica em `organizadores` (criada aqui mesmo na primeira vez, sem precisar rodar o schema.sql).
let tabelaOrganizadores = false;
async function garantirOrganizadores(DB) {
  if (tabelaOrganizadores) return;
  await DB.prepare('CREATE TABLE IF NOT EXISTS organizadores (evento_id TEXT NOT NULL, usuario_id TEXT NOT NULL, criado_em TEXT NOT NULL, PRIMARY KEY (evento_id, usuario_id))').run();
  await DB.prepare('CREATE INDEX IF NOT EXISTS organizadores_usuario ON organizadores (usuario_id)').run();
  tabelaOrganizadores = true;
}
const MAX_ORGANIZADORES = 5;
const LINK_ORG_DIAS = 7;
let tabelaConvitesOrg = false;
async function garantirConvitesOrg(DB) {
  if (tabelaConvitesOrg) return;
  await DB.prepare('CREATE TABLE IF NOT EXISTS convites_org (token TEXT PRIMARY KEY, evento_id TEXT NOT NULL, criado_em TEXT NOT NULL, expira_em TEXT NOT NULL)').run();
  await DB.prepare('CREATE INDEX IF NOT EXISTS convites_org_evento ON convites_org (evento_id)').run();
  tabelaConvitesOrg = true;
}
async function contaEvento(env, id) {
  const c = await env.DB.prepare('SELECT * FROM eventos_conta WHERE evento_id = ?1').bind(id).first();
  if (c) {
    await garantirOrganizadores(env.DB);
    const { results } = await env.DB.prepare('SELECT usuario_id FROM organizadores WHERE evento_id = ?1').bind(id).all();
    c.colabs = results.map((r) => r.usuario_id);
  }
  return c;
}
// Sem linha em eventos_conta = evento do tempo da chave antiga: segue publicado e só o admin mexe.
const eventoAtivo = (conta) => !conta || conta.ativo === 1;
const situacao = (conta) => ({ ativo: eventoAtivo(conta), origem: conta ? conta.origem || (conta.ativo ? 'admin' : 'rascunho') : 'legado' });
function gereEvento(quem, conta) {
  if (!quem) return false;
  if (quem.admin) return true;
  return !!conta && (conta.usuario_id === quem.id || (conta.colabs || []).includes(quem.id));
}

// Data da gravação: aceita a do aparelho, mas nunca no futuro (senão travaria as edições seguintes).
function quando(v) {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  const n = Date.now();
  return new Date(isNaN(t) || t > n ? n : t).toISOString();
}

function limpar(d) {
  const txt = (v, n) => String(v ?? '').slice(0, n);
  const lista = (v) => (Array.isArray(v) ? v.slice(0, 50).map((x) => txt(x, 300)) : []);
  const nota = (v) => Math.max(0, Math.min(5, Math.round(Number(v) || 0)));
  const crit = {};
  for (const k of CRITERIOS) crit[k] = nota(d?.criterios?.[k]);
  return {
    status: ['', 'quero', 'visitado', 'descartado'].includes(d?.status) ? d.status : '',
    favorito: !!d?.favorito,
    data: /^\d{4}-\d{2}-\d{2}$/.test(d?.data || '') ? d.data : '',
    nota: nota(d?.nota),
    criterios: crit,
    pros: lista(d?.pros),
    contras: lista(d?.contras),
    anotacoes: txt(d?.anotacoes, 5000),
    orcamento_valor: txt(d?.orcamento_valor, 60),
    orcamento_condicao: txt(d?.orcamento_condicao, 300),
    album: /^https?:\/\//.test(d?.album || '') ? txt(d.album, 500) : '',
  };
}

// Catálogo e eventos: o site define os campos; aqui só limita tamanho e formato.
// Tudo é exibido escapado no site, e links passam por verificação de http(s) lá.
function limparGenerico(v, nivel = 0) {
  if (v == null) return null;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return v.slice(0, 5000);
  if (nivel >= 5) return null;
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => limparGenerico(x, nivel + 1));
  if (typeof v === 'object') {
    const o = {};
    let n = 0;
    for (const [k, x] of Object.entries(v)) {
      if (!/^[a-z0-9_]{1,40}$/i.test(k) || n++ >= 80) continue;
      o[k] = typeof x === 'string' && k.endsWith('_html') ? x.slice(0, MAX_HTML) : limparGenerico(x, nivel + 1);
    }
    return o;
  }
  return null;
}

async function gravarRegistro(env, col, id, dados) {
  const em = quando(dados.atualizado_em);
  const limpo = { ...limparGenerico(dados), id, removido: dados.removido === true };
  await env.DB.prepare(
    `INSERT INTO registros (colecao, id, dados, atualizado_em) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(colecao, id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em
     WHERE excluded.atualizado_em >= registros.atualizado_em`,
  ).bind(col, id, JSON.stringify(limpo), em).run();
  return { limpo, em };
}

/* ============ rotas ============ */
// Apaga a conta e o que é dela: eventos, respostas dos convidados, avaliações, sugestões e sessões.
// Os pagamentos ficam como registro, só com o id (sem nome nem e-mail). Usado pelo admin e pela própria pessoa.
async function apagarConta(DB, id) {
  const evs = 'SELECT evento_id FROM eventos_conta WHERE usuario_id = ?1';
  await garantirOrganizadores(DB);
  await garantirConvitesOrg(DB);
  const r = await DB.batch([
    DB.prepare(`DELETE FROM registros WHERE colecao = 'confirmacoes' AND json_extract(dados, '$.evento') IN (${evs})`).bind(id),
    DB.prepare(`DELETE FROM registros WHERE colecao = 'eventos' AND id IN (${evs})`).bind(id),
    DB.prepare(`DELETE FROM organizadores WHERE evento_id IN (${evs}) OR usuario_id = ?1`).bind(id),
    DB.prepare(`DELETE FROM convites_org WHERE evento_id IN (${evs})`).bind(id),
    DB.prepare('DELETE FROM eventos_conta WHERE usuario_id = ?1').bind(id),
    DB.prepare('DELETE FROM visitas_usuario WHERE usuario_id = ?1').bind(id),
    DB.prepare("DELETE FROM registros WHERE colecao = 'sugestoes' AND json_extract(dados, '$.usuario_id') = ?1").bind(id),
    DB.prepare('DELETE FROM sessoes WHERE usuario_id = ?1').bind(id),
    DB.prepare('DELETE FROM usuarios WHERE id = ?1').bind(id),
  ]);
  return { eventos: r[1].meta.changes || 0, respostas: r[0].meta.changes || 0 };
}

async function rotasConta(req, env, partes, h, quem) {
  if (req.method === 'POST' && partes[1] === 'cadastro') {
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    const email = String(d.email || '').trim().toLowerCase();
    const nome = String(d.nome || '').trim().slice(0, 120);
    const senha = String(d.senha || '');
    if (!RE_EMAIL.test(email)) return json({ erro: 'e-mail inválido' }, 400, h);
    if (!nome) return json({ erro: 'informe o nome' }, 400, h);
    if (senha.length < 8 || senha.length > 200) return json({ erro: 'a senha precisa ter pelo menos 8 caracteres' }, 400, h);
    const chaveCad = [`c:${req.headers.get('CF-Connecting-IP') || 'local'}`];
    const espera = await esperaTentativas(env, chaveCad);
    if (espera) return muitasTentativas(espera, h);
    await errouSenha(env, chaveCad); // conta mais um cadastro deste endereço
    if (await env.DB.prepare('SELECT 1 FROM usuarios WHERE email = ?1').bind(email).first()) return json({ erro: 'e-mail já cadastrado' }, 409, h);
    const u = { id: crypto.randomUUID(), email, nome, papel: adminEmails(env).includes(email) ? 'admin' : 'cliente' };
    await env.DB.prepare('INSERT INTO usuarios (id, email, nome, senha, papel, bloqueado, criado_em) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?6)')
      .bind(u.id, u.email, u.nome, await hashSenha(senha, env), u.papel, agora()).run();
    return json({ token: await criarSessao(env, u.id), usuario: usuarioPublico(u), ...(await configPublica(env)) }, 201, h);
  }
  if (req.method === 'POST' && partes[1] === 'entrar') {
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    const email = String(d.email || '').trim().toLowerCase();
    const chaves = chavesTentativa(req, email);
    const espera = await esperaTentativas(env, chaves);
    if (espera) return muitasTentativas(espera, h);
    const u = await env.DB.prepare('SELECT * FROM usuarios WHERE email = ?1').bind(email).first();
    if (!u || !(await senhaConfere(String(d.senha || ''), u.senha))) { await errouSenha(env, chaves); return json({ erro: 'e-mail ou senha incorretos' }, 401, h); }
    await acertouSenha(env, email);
    if (u.bloqueado) return json({ erro: 'conta bloqueada' }, 403, h);
    // E-mail que entrou depois em ADMIN_EMAILS vira admin no próximo login.
    if (u.papel !== 'admin' && adminEmails(env).includes(email)) {
      u.papel = 'admin';
      await env.DB.prepare("UPDATE usuarios SET papel = 'admin' WHERE id = ?1").bind(u.id).run();
    }
    return json({ token: await criarSessao(env, u.id), usuario: usuarioPublico(u), ...(await configPublica(env)) }, 200, h);
  }
  if (req.method === 'POST' && partes[1] === 'sair') {
    const c = credencial(req);
    if (c) await env.DB.prepare('DELETE FROM sessoes WHERE token = ?1').bind(hex(await sha256(c))).run();
    return json(null, 204, h);
  }
  if (!quem) return json({ erro: 'entre na sua conta' }, 401, h);
  if (req.method === 'GET' && partes.length === 1) return json({ usuario: usuarioPublico(quem), ...(await configPublica(env)) }, 200, { ...h, 'Cache-Control': 'no-store' });
  if (req.method === 'GET' && partes[1] === 'dados' && partes.length === 2) {
    if (quem.tipo !== 'usuario') return json({ erro: 'a chave antiga não tem conta' }, 400, h);
    const DB = env.DB, evs = 'SELECT evento_id FROM eventos_conta WHERE usuario_id = ?1';
    const lerDados = (rs) => rs.map((r) => { let d = {}; try { d = JSON.parse(r.dados); } catch { /* registro estragado */ } return { id: r.id, ...d, atualizado_em: r.atualizado_em }; });
    const [u, eventos, respostas, visitas, sugestoes, pagamentos] = await Promise.all([
      DB.prepare('SELECT nome, email, papel, criado_em, ultimo_acesso FROM usuarios WHERE id = ?1').bind(quem.id).first(),
      DB.prepare(`SELECT r.id, r.dados, r.atualizado_em FROM registros r WHERE r.colecao = 'eventos' AND r.id IN (${evs})`).bind(quem.id).all(),
      DB.prepare(`SELECT id, dados, atualizado_em FROM registros WHERE colecao = 'confirmacoes' AND json_extract(dados, '$.evento') IN (${evs})`).bind(quem.id).all(),
      DB.prepare('SELECT local_id id, dados, atualizado_em FROM visitas_usuario WHERE usuario_id = ?1').bind(quem.id).all(),
      DB.prepare("SELECT id, dados, atualizado_em FROM registros WHERE colecao = 'sugestoes' AND json_extract(dados, '$.usuario_id') = ?1").bind(quem.id).all(),
      DB.prepare('SELECT evento_id, valor_centavos, status, criado_em, atualizado_em FROM pagamentos WHERE usuario_id = ?1 ORDER BY criado_em').bind(quem.id).all(),
    ]);
    return json({
      gerado_em: agora(), conta: u,
      eventos: lerDados(eventos.results), respostas_dos_convidados: lerDados(respostas.results),
      avaliacoes: lerDados(visitas.results), sugestoes: lerDados(sugestoes.results), pagamentos: pagamentos.results,
    }, 200, { ...h, 'Cache-Control': 'no-store' });
  }
  if (req.method === 'POST' && partes[1] === 'excluir' && partes.length === 2) {
    if (quem.tipo !== 'usuario') return json({ erro: 'a chave antiga não tem conta' }, 400, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    const u = await env.DB.prepare('SELECT senha FROM usuarios WHERE id = ?1').bind(quem.id).first();
    const chaves = chavesTentativa(req, quem.email);
    const espera = await esperaTentativas(env, chaves);
    if (espera) return muitasTentativas(espera, h);
    if (!u || !(await senhaConfere(String(d.senha || ''), u.senha))) { await errouSenha(env, chaves); return json({ erro: 'senha incorreta' }, 401, h); }
    return json({ ok: true, ...(await apagarConta(env.DB, quem.id)) }, 200, h);
  }
  if (req.method === 'PUT' && partes.length === 1) {
    if (quem.tipo !== 'usuario') return json({ erro: 'a chave antiga não tem conta para editar' }, 400, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    if (typeof d.nome === 'string' && d.nome.trim()) {
      await env.DB.prepare('UPDATE usuarios SET nome = ?1 WHERE id = ?2').bind(d.nome.trim().slice(0, 120), quem.id).run();
    }
    if (d.senha_nova != null) {
      const nova = String(d.senha_nova);
      if (nova.length < 8 || nova.length > 200) return json({ erro: 'a senha precisa ter pelo menos 8 caracteres' }, 400, h);
      const u = await env.DB.prepare('SELECT senha FROM usuarios WHERE id = ?1').bind(quem.id).first();
      const chaves = chavesTentativa(req, quem.email);
      const espera = await esperaTentativas(env, chaves);
      if (espera) return muitasTentativas(espera, h);
      if (!(await senhaConfere(String(d.senha_atual || ''), u.senha))) { await errouSenha(env, chaves); return json({ erro: 'senha atual incorreta' }, 401, h); }
      await acertouSenha(env, quem.email);
      // Troca a senha e derruba as outras sessões.
      await env.DB.batch([
        env.DB.prepare('UPDATE usuarios SET senha = ?1 WHERE id = ?2').bind(await hashSenha(nova, env), quem.id),
        env.DB.prepare('DELETE FROM sessoes WHERE usuario_id = ?1 AND token != ?2').bind(quem.id, hex(await sha256(credencial(req)))),
      ]);
    }
    const u = await env.DB.prepare('SELECT id, email, nome, papel FROM usuarios WHERE id = ?1').bind(quem.id).first();
    return json({ usuario: usuarioPublico(u) }, 200, h);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

// Organizar junto: o dono do evento adiciona outras contas pelo e-mail; elas passam a ver e editar o evento.
async function rotasOrganizadores(req, env, partes, h, quem) {
  if (!quem || (quem.tipo !== 'usuario' && quem.tipo !== 'legado')) return json({ erro: 'entre na sua conta' }, 401, h);
  const evId = decodeURIComponent(partes[1] || '');
  if (!RE_ID.test(evId)) return json({ erro: 'id inválido' }, 400, h);
  const conta = await contaEvento(env, evId);
  if (!conta || !gereEvento(quem, conta)) return json({ erro: 'evento de outra conta' }, 403, h);
  const DB = env.DB;
  const dono = quem.admin || conta.usuario_id === quem.id;
  const lista = async () => {
    const ids = [conta.usuario_id, ...((await contaEvento(env, evId)).colabs || [])].filter(Boolean);
    const us = ids.length ? (await DB.prepare(`SELECT id, nome, email FROM usuarios WHERE id IN (${ids.map((_, i) => `?${i + 1}`).join(',')})`).bind(...ids).all()).results : [];
    return ids.map((id) => { const u = us.find((x) => x.id === id) || { id, nome: '', email: '' }; return { id, nome: u.nome, email: u.email, dono: id === conta.usuario_id, voce: id === quem.id }; });
  };
  if (req.method === 'GET' && partes.length === 2) return json({ organizadores: await lista(), voce_dono: dono }, 200, { ...h, 'Cache-Control': 'no-store' });
  const { d, erro, status } = await lerJson(req);
  if (erro) return json({ erro }, status, h);
  if (req.method === 'POST' && partes.length === 2) {
    if (!dono) return json({ erro: 'só quem criou o evento adiciona pessoas' }, 403, h);
    const email = String(d.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) return json({ erro: 'e-mail inválido' }, 400, h);
    const u = await DB.prepare('SELECT id FROM usuarios WHERE email = ?1 AND bloqueado = 0').bind(email).first();
    if (!u) return json({ erro: 'nenhuma conta com esse e-mail' }, 404, h);
    if (u.id === conta.usuario_id) return json({ erro: 'essa conta já é dona do evento' }, 409, h);
    if ((conta.colabs || []).includes(u.id)) return json({ erro: 'essa conta já organiza o evento' }, 409, h);
    if ((conta.colabs || []).length >= MAX_ORGANIZADORES) return json({ erro: 'limite de pessoas', max: MAX_ORGANIZADORES }, 409, h);
    await DB.prepare('INSERT OR IGNORE INTO organizadores (evento_id, usuario_id, criado_em) VALUES (?1, ?2, ?3)').bind(evId, u.id, agora()).run();
    return json({ ok: true, organizadores: await lista() }, 201, h);
  }
  if (req.method === 'POST' && partes.length === 3 && partes[2] === 'link') {
    if (!dono) return json({ erro: 'só quem criou o evento chama pessoas' }, 403, h);
    await garantirConvitesOrg(DB);
    const token = b64url(crypto.getRandomValues(new Uint8Array(18)));
    const expira = new Date(Date.now() + LINK_ORG_DIAS * 864e5).toISOString();
    await DB.batch([
      DB.prepare('DELETE FROM convites_org WHERE expira_em < ?1').bind(agora()),
      DB.prepare('INSERT INTO convites_org (token, evento_id, criado_em, expira_em) VALUES (?1, ?2, ?3, ?4)').bind(hex(await sha256(token)), evId, agora(), expira),
    ]);
    return json({ token, expira_em: expira, dias: LINK_ORG_DIAS }, 201, h);
  }
  if (req.method === 'POST' && partes.length === 4 && partes[2] === 'link' && partes[3] === 'cancelar') {
    if (!dono) return json({ erro: 'só quem criou o evento cancela os links' }, 403, h);
    await garantirConvitesOrg(DB);
    await DB.prepare('DELETE FROM convites_org WHERE evento_id = ?1').bind(evId).run();
    return json({ ok: true }, 200, h);
  }
  if (req.method === 'POST' && partes.length === 3 && partes[2] === 'remover') {
    const alvo = String(d.usuario_id || '');
    if (!dono && alvo !== quem.id) return json({ erro: 'só quem criou o evento tira outras pessoas' }, 403, h);
    if (alvo === conta.usuario_id) return json({ erro: 'quem criou o evento não sai dele' }, 400, h);
    await DB.prepare('DELETE FROM organizadores WHERE evento_id = ?1 AND usuario_id = ?2').bind(evId, alvo).run();
    return json({ ok: true, organizadores: alvo === quem.id ? [] : await lista() }, 200, h);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

// Aceitar o link de "organizar junto": quem abriu, já com conta, entra na organização do evento.
async function rotaAceitarOrg(req, env, h, quem) {
  if (!quem || quem.tipo !== 'usuario') return json({ erro: 'entre na sua conta' }, 401, h);
  const { d, erro, status } = await lerJson(req);
  if (erro) return json({ erro }, status, h);
  const token = String(d.token || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return json({ erro: 'link inválido' }, 400, h);
  await garantirConvitesOrg(env.DB);
  const c = await env.DB.prepare('SELECT evento_id, expira_em FROM convites_org WHERE token = ?1').bind(hex(await sha256(token))).first();
  if (!c || c.expira_em < agora()) return json({ erro: 'link expirado' }, 410, h);
  const conta = await contaEvento(env, c.evento_id);
  const ev = await registro(env, 'eventos', c.evento_id);
  if (!conta || !ev || ev.removido) return json({ erro: 'evento não encontrado' }, 404, h);
  const nome = String(ev.nome || 'Evento');
  if (conta.usuario_id === quem.id || (conta.colabs || []).includes(quem.id)) return json({ ok: true, evento: c.evento_id, nome, ja: true }, 200, h);
  if ((conta.colabs || []).length >= MAX_ORGANIZADORES) return json({ erro: 'limite de pessoas', max: MAX_ORGANIZADORES }, 409, h);
  await env.DB.prepare('INSERT OR IGNORE INTO organizadores (evento_id, usuario_id, criado_em) VALUES (?1, ?2, ?3)').bind(c.evento_id, quem.id, agora()).run();
  return json({ ok: true, evento: c.evento_id, nome }, 201, h);
}

// PIX manual: o organizador paga pela chave PIX e avisa; o admin confere no banco e libera no console.
async function rotasPagamento(req, env, partes, h, quem) {
  if (!quem || quem.tipo !== 'usuario') return json({ erro: 'entre na sua conta' }, 401, h);
  const { d, erro, status } = await lerJson(req);
  if (erro) return json({ erro }, status, h);
  const evId = String(d.evento || '');
  if (!RE_ID.test(evId)) return json({ erro: 'id inválido' }, 400, h);
  await garantirAjustes(env.DB);
  const conta = await contaEvento(env, evId);
  if (!conta || !gereEvento(quem, conta)) return json({ erro: 'evento de outra conta' }, 403, h);
  const precoEv = await precoDoEvento(env, conta);
  if (req.method === 'POST' && partes[1] === 'aviso') {
    if (conta.ativo) return json({ erro: 'evento já publicado', conta: situacao(conta), preco_centavos: precoEv }, 409, h);
    // Um aviso pendente por evento: avisar de novo só atualiza a data e o comprovante.
    const nota = String(d.nota || '').trim().slice(0, 300);
    const pend = await env.DB.prepare("SELECT id FROM pagamentos WHERE evento_id = ?1 AND status = 'pendente' LIMIT 1").bind(evId).first();
    if (pend) {
      await env.DB.prepare('UPDATE pagamentos SET provedor_ref = ?1, atualizado_em = ?2 WHERE id = ?3').bind(nota, agora(), pend.id).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO pagamentos (id, usuario_id, evento_id, valor_centavos, status, provedor, provedor_ref, criado_em, atualizado_em)
         VALUES (?1, ?2, ?3, ?4, 'pendente', 'pix', ?5, ?6, ?6)`,
      ).bind(crypto.randomUUID(), quem.id, evId, precoEv, nota, agora()).run();
    }
    return json({ ok: true, conta: situacao(conta), aviso: true, preco_centavos: precoEv }, 200, h);
  }
  if (req.method === 'POST' && partes[1] === 'cancelar') {
    await env.DB.prepare("UPDATE pagamentos SET status = 'cancelado', atualizado_em = ?1 WHERE evento_id = ?2 AND status = 'pendente'")
      .bind(agora(), evId).run();
    return json({ ok: true, conta: situacao(conta), aviso: false, preco_centavos: precoEv }, 200, h);
  }
  if (req.method === 'POST' && partes[1] === 'situacao') {
    const pend = await env.DB.prepare("SELECT atualizado_em FROM pagamentos WHERE evento_id = ?1 AND status = 'pendente' LIMIT 1").bind(evId).first();
    return json({ conta: situacao(conta), aviso: !!pend, aviso_em: pend ? pend.atualizado_em : null, preco_centavos: precoEv }, 200, h);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

// Sugestão de local novo ou de correção num cadastro: vai para o console de admin.
async function rotaSugestao(req, env, h, quem) {
  if (!quem) return json({ erro: 'entre na sua conta' }, 401, h);
  const { d, erro, status } = await lerJson(req);
  if (erro) return json({ erro }, status, h);
  const txt = (v, n) => String(v ?? '').trim().slice(0, n);
  const tipo = d.tipo === 'correcao' ? 'correcao' : 'novo';
  const nome = txt(d.nome, 120), texto = txt(d.texto, 2000), contato = txt(d.contato, 120);
  const local = RE_ID.test(String(d.local_id || '')) ? String(d.local_id) : '';
  if (texto.length < 3 && !nome) return json({ erro: 'conte o que é' }, 400, h);
  if (quem.id) {
    const n = await env.DB.prepare("SELECT count(*) n FROM registros WHERE colecao = 'sugestoes' AND json_extract(dados, '$.usuario_id') = ?1 AND json_extract(dados, '$.status') = 'nova'").bind(quem.id).first();
    if (n && n.n >= 20) return json({ erro: 'muitas sugestões esperando' }, 429, h);
  }
  const id = crypto.randomUUID();
  const dados = { tipo, nome, texto, local_id: local, contato, status: 'nova', criado_em: agora(),
    usuario_id: quem.id || null, email: quem.email || '', usuario_nome: quem.nome || '' };
  await env.DB.prepare("INSERT INTO registros (colecao, id, dados, atualizado_em) VALUES ('sugestoes', ?1, ?2, ?3)").bind(id, JSON.stringify(dados), agora()).run();
  return json({ ok: true, id }, 201, h);
}

async function rotasAdmin(req, env, partes, h, quem) {
  if (!quem || !quem.admin) return json({ erro: 'só para administradores' }, quem ? 403 : 401, h);
  const sem = { ...h, 'Cache-Control': 'no-store' };
  const DB = env.DB;
  await garantirAjustes(DB);
  if (req.method === 'PUT' && partes[1] === 'config' && partes.length === 2) {
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    if (d.preco_evento_centavos === null) await DB.prepare("DELETE FROM ajustes WHERE chave = 'preco_evento_centavos'").run();
    else if (centavosValidos(d.preco_evento_centavos)) {
      await DB.prepare(`INSERT INTO ajustes (chave, valor, atualizado_em) VALUES ('preco_evento_centavos', ?1, ?2)
        ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`).bind(String(d.preco_evento_centavos), agora()).run();
    } else return json({ erro: 'valor entre R$ 1,00 e R$ 10.000,00' }, 400, h);
    return json({ ok: true, preco_evento_centavos: await precoGeral(env), preco_padrao_centavos: precoEnv(env) }, 200, h);
  }
  if (req.method === 'GET' && partes[1] === 'resumo') {
    const [u, e, p] = await Promise.all([
      DB.prepare("SELECT count(*) n, sum(papel = 'admin') admins, sum(bloqueado) bloqueados FROM usuarios").first(),
      // Eventos de clientes (dono com papel cliente) contados à parte: os da administração não são vendas.
      DB.prepare(`SELECT count(*) total, sum(c.evento_id IS NULL) legado, sum(c.ativo = 1) ativos, sum(c.ativo = 0) rascunhos,
                    sum(u.papel = 'cliente') cli, sum(u.papel = 'cliente' AND c.ativo = 1) cli_ativos, sum(u.papel = 'cliente' AND c.ativo = 0) cli_rascunhos
                  FROM registros r LEFT JOIN eventos_conta c ON c.evento_id = r.id LEFT JOIN usuarios u ON u.id = c.usuario_id
                  WHERE r.colecao = 'eventos' AND coalesce(json_extract(r.dados, '$.removido'), 0) = 0`).first(),
      DB.prepare("SELECT sum(status = 'aprovado') aprovados, sum(status = 'pendente') pendentes, sum(CASE WHEN status = 'aprovado' THEN valor_centavos ELSE 0 END) receita FROM pagamentos").first(),
    ]);
    const sg = await DB.prepare("SELECT count(*) n FROM registros WHERE colecao = 'sugestoes' AND json_extract(dados, '$.status') = 'nova'").first();
    return json({
      usuarios: { total: u.n || 0, admins: u.admins || 0, bloqueados: u.bloqueados || 0 },
      eventos: { total: e.total || 0, ativos: e.ativos || 0, rascunhos: e.rascunhos || 0, legado: e.legado || 0,
        clientes: { total: e.cli || 0, ativos: e.cli_ativos || 0, rascunhos: e.cli_rascunhos || 0 } },
      pagamentos: { aprovados: p.aprovados || 0, pendentes: p.pendentes || 0, receita_centavos: p.receita || 0 },
      sugestoes: { novas: (sg && sg.n) || 0 },
      ...(await configPublica(env)),
      preco_padrao_centavos: precoEnv(env),
    }, 200, sem);
  }
  if (req.method === 'GET' && partes[1] === 'usuarios') {
    const { results } = await DB.prepare(
      `SELECT u.id, u.email, u.nome, u.papel, u.bloqueado, u.criado_em, u.ultimo_acesso,
        (SELECT count(*) FROM eventos_conta c WHERE c.usuario_id = u.id) eventos,
        (SELECT count(*) FROM eventos_conta c WHERE c.usuario_id = u.id AND c.ativo = 1) ativos,
        (SELECT coalesce(sum(valor_centavos), 0) FROM pagamentos p WHERE p.usuario_id = u.id AND p.status = 'aprovado') pago_centavos
       FROM usuarios u ORDER BY u.criado_em DESC`,
    ).all();
    return json(results.map((r) => ({ ...r, bloqueado: !!r.bloqueado })), 200, sem);
  }
  if (req.method === 'POST' && partes[1] === 'usuarios' && partes.length === 4 && partes[3] === 'excluir') {
    // Pedido de exclusão (LGPD): some a conta, os eventos dela, as respostas dos convidados, as avaliações,
    // as sessões e as sugestões. Os pagamentos ficam como registro, só com o id (sem nome nem e-mail).
    const id = decodeURIComponent(partes[2]);
    if (id === quem.id) return json({ erro: 'você não pode excluir a própria conta' }, 400, h);
    const u = await DB.prepare('SELECT id, email FROM usuarios WHERE id = ?1').bind(id).first();
    if (!u) return json({ erro: 'usuário não encontrado' }, 404, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    if (String(d.confirmar || '').trim().toLowerCase() !== u.email) return json({ erro: 'confirme digitando o e-mail da conta' }, 400, h);
    return json({ ok: true, ...(await apagarConta(DB, id)) }, 200, h);
  }
  if (req.method === 'PUT' && partes[1] === 'usuarios' && partes.length === 3) {
    const id = decodeURIComponent(partes[2]);
    const u = await DB.prepare('SELECT id FROM usuarios WHERE id = ?1').bind(id).first();
    if (!u) return json({ erro: 'usuário não encontrado' }, 404, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    const ops = [];
    if (id === quem.id && (d.papel === 'cliente' || d.bloqueado === true)) return json({ erro: 'você não pode tirar o próprio acesso' }, 400, h);
    if (d.papel === 'admin' || d.papel === 'cliente') ops.push(DB.prepare('UPDATE usuarios SET papel = ?1 WHERE id = ?2').bind(d.papel, id));
    if (typeof d.bloqueado === 'boolean') {
      ops.push(DB.prepare('UPDATE usuarios SET bloqueado = ?1 WHERE id = ?2').bind(d.bloqueado ? 1 : 0, id));
      if (d.bloqueado) ops.push(DB.prepare('DELETE FROM sessoes WHERE usuario_id = ?1').bind(id));
    }
    if (d.senha != null) {
      const s = String(d.senha);
      if (s.length < 8 || s.length > 200) return json({ erro: 'a senha precisa ter pelo menos 8 caracteres' }, 400, h);
      ops.push(DB.prepare('UPDATE usuarios SET senha = ?1 WHERE id = ?2').bind(await hashSenha(s, env), id));
      ops.push(DB.prepare('DELETE FROM sessoes WHERE usuario_id = ?1').bind(id));
    }
    if (ops.length) await DB.batch(ops);
    return json({ ok: true }, 200, h);
  }
  if (req.method === 'PUT' && partes[1] === 'pagamentos' && partes.length === 3) {
    // Recusar um aviso de PIX que não chegou (o evento segue em rascunho).
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    if (!['recusado', 'cancelado', 'reembolsado'].includes(d.status)) return json({ erro: 'status inválido' }, 400, h);
    await DB.prepare('UPDATE pagamentos SET status = ?1, atualizado_em = ?2 WHERE id = ?3').bind(d.status, agora(), decodeURIComponent(partes[2])).run();
    return json({ ok: true }, 200, h);
  }
  if (req.method === 'GET' && partes[1] === 'eventos') {
    const { results } = await DB.prepare(
      `SELECT r.id, json_extract(r.dados, '$.nome') nome, json_extract(r.dados, '$.data') data, json_extract(r.dados, '$.tipo') tipo,
        coalesce(json_extract(r.dados, '$.removido'), 0) removido, r.atualizado_em,
        c.evento_id conta_id, c.ativo, c.origem, c.ativado_em, c.criado_em, c.preco_centavos, u.id dono_id, u.email dono_email, u.nome dono_nome, u.papel dono_papel,
        (SELECT count(*) FROM registros x WHERE x.colecao = 'confirmacoes' AND json_extract(x.dados, '$.evento') = r.id
          AND coalesce(json_extract(x.dados, '$.removido'), 0) = 0) respostas
       FROM registros r LEFT JOIN eventos_conta c ON c.evento_id = r.id LEFT JOIN usuarios u ON u.id = c.usuario_id
       WHERE r.colecao = 'eventos' ORDER BY r.atualizado_em DESC`,
    ).all();
    return json(results.map((r) => {
      const conta = r.conta_id ? { ativo: r.ativo, origem: r.origem } : null;
      return {
        id: r.id, nome: r.nome || '', data: r.data || '', tipo: r.tipo || '', removido: !!r.removido, atualizado_em: r.atualizado_em,
        respostas: r.respostas, criado_em: r.criado_em || null, ativado_em: r.ativado_em || null, preco_centavos: r.preco_centavos ?? null,
        dono: r.dono_id ? { id: r.dono_id, email: r.dono_email, nome: r.dono_nome, papel: r.dono_papel } : null, ...situacao(conta),
        // De quem é: cliente (dono com conta de cliente) ou da administração (dono admin, ou antigo/sem dono).
        grupo: r.dono_id && r.dono_papel === 'cliente' ? 'cliente' : 'admin',
      };
    }), 200, sem);
  }
  if (req.method === 'PUT' && partes[1] === 'eventos' && partes.length === 3) {
    const id = decodeURIComponent(partes[2]);
    if (!RE_ID.test(id) || !(await registro(env, 'eventos', id))) return json({ erro: 'evento não encontrado' }, 404, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    let conta = await contaEvento(env, id);
    if (!conta) {
      // Evento legado ganha uma linha de controle e continua publicado.
      await DB.prepare("INSERT OR IGNORE INTO eventos_conta (evento_id, usuario_id, ativo, origem, ativado_em, criado_em) VALUES (?1, NULL, 1, 'legado', ?2, ?2)").bind(id, agora()).run();
      conta = await contaEvento(env, id);
    }
    if (typeof d.dono_email === 'string') {
      const email = d.dono_email.trim().toLowerCase();
      const u = email ? await DB.prepare('SELECT id FROM usuarios WHERE email = ?1').bind(email).first() : null;
      if (email && !u) return json({ erro: 'nenhuma conta com esse e-mail' }, 404, h);
      await DB.prepare('UPDATE eventos_conta SET usuario_id = ?1 WHERE evento_id = ?2').bind(u ? u.id : null, id).run();
    }
    if ('preco_centavos' in d) {
      if (d.preco_centavos !== null && !centavosValidos(d.preco_centavos)) return json({ erro: 'valor entre R$ 1,00 e R$ 10.000,00' }, 400, h);
      // Aviso de Pix ainda pendente passa a valer o preço novo.
      const novo = d.preco_centavos === null ? await precoGeral(env) : d.preco_centavos;
      await DB.batch([
        DB.prepare('UPDATE eventos_conta SET preco_centavos = ?1 WHERE evento_id = ?2').bind(d.preco_centavos, id),
        DB.prepare("UPDATE pagamentos SET valor_centavos = ?1 WHERE evento_id = ?2 AND status = 'pendente'").bind(novo, id),
      ]);
    }
    if (typeof d.ativo === 'boolean' && d.ativo !== (conta.ativo === 1)) {
      // Liberar com aviso de PIX pendente conta como pagamento recebido.
      const pend = d.ativo ? await DB.prepare("SELECT id FROM pagamentos WHERE evento_id = ?1 AND status = 'pendente' LIMIT 1").bind(id).first() : null;
      await DB.batch([
        d.ativo
          ? DB.prepare('UPDATE eventos_conta SET ativo = 1, origem = ?3, ativado_em = coalesce(ativado_em, ?1) WHERE evento_id = ?2').bind(agora(), id, pend ? 'pagamento' : 'admin')
          : DB.prepare('UPDATE eventos_conta SET ativo = 0, origem = NULL WHERE evento_id = ?1').bind(id),
        ...(pend ? [DB.prepare("UPDATE pagamentos SET status = 'aprovado', atualizado_em = ?1 WHERE id = ?2").bind(agora(), pend.id)] : []),
      ]);
    }
    const depois = await contaEvento(env, id);
    return json({ ok: true, conta: situacao(depois), preco_centavos: depois.preco_centavos ?? null }, 200, h);
  }
  if (req.method === 'GET' && partes[1] === 'sugestoes') {
    const { results } = await DB.prepare("SELECT id, dados, atualizado_em FROM registros WHERE colecao = 'sugestoes' ORDER BY atualizado_em DESC LIMIT 300").all();
    return json(results.map((r) => ({ id: r.id, ...JSON.parse(r.dados), atualizado_em: r.atualizado_em })), 200, sem);
  }
  if (req.method === 'PUT' && partes[1] === 'sugestoes' && partes.length === 3) {
    const id = decodeURIComponent(partes[2]);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    if (!['nova', 'resolvida', 'descartada'].includes(d.status)) return json({ erro: 'status inválido' }, 400, h);
    const r = await DB.prepare("SELECT dados FROM registros WHERE colecao = 'sugestoes' AND id = ?1").bind(id).first();
    if (!r) return json({ erro: 'sugestão não encontrada' }, 404, h);
    const dados = { ...JSON.parse(r.dados), status: d.status, decidido_em: agora() };
    await DB.prepare("UPDATE registros SET dados = ?1, atualizado_em = ?2 WHERE colecao = 'sugestoes' AND id = ?3").bind(JSON.stringify(dados), agora(), id).run();
    return json({ ok: true }, 200, h);
  }
  if (req.method === 'GET' && partes[1] === 'pagamentos') {
    const { results } = await DB.prepare(
      `SELECT p.*, u.email, json_extract(r.dados, '$.nome') evento_nome FROM pagamentos p
       LEFT JOIN usuarios u ON u.id = p.usuario_id LEFT JOIN registros r ON r.colecao = 'eventos' AND r.id = p.evento_id
       ORDER BY p.criado_em DESC LIMIT 500`,
    ).all();
    return json(results, 200, sem);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

async function rotasVisitas(req, env, partes, h, quem) {
  if (req.method === 'GET' && partes.length === 1) {
    let linhas = [];
    if (quem && quem.tipo === 'legado') {
      linhas = (await env.DB.prepare('SELECT local_id, dados, atualizado_em FROM visitas').all()).results;
    } else if (quem) {
      linhas = (await env.DB.prepare('SELECT local_id, dados, atualizado_em FROM visitas_usuario WHERE usuario_id = ?1').bind(quem.id).all()).results;
      // O admin herda as avaliações do tempo da chave antiga que ainda não regravou na própria conta.
      if (quem.admin) {
        const tem = new Set(linhas.map((l) => l.local_id));
        const antigas = (await env.DB.prepare('SELECT local_id, dados, atualizado_em FROM visitas').all()).results;
        linhas = linhas.concat(antigas.filter((l) => !tem.has(l.local_id)));
      }
    }
    return json(linhas.map((r) => ({ ...r, dados: JSON.parse(r.dados) })), 200, { ...h, 'Cache-Control': 'no-store' });
  }
  if (req.method === 'PUT' && partes.length === 2) {
    if (!quem) return json({ erro: 'entre na sua conta' }, 401, h);
    const id = decodeURIComponent(partes[1]);
    if (!RE_ID.test(id)) return json({ erro: 'id inválido' }, 400, h);
    const { d, erro, status } = await lerJson(req);
    if (erro) return json({ erro }, status, h);
    const em = quando(d.atualizado_em);
    const dados = JSON.stringify(limpar(d));
    if (quem.tipo === 'legado') {
      await env.DB.prepare(
        `INSERT INTO visitas (local_id, dados, atualizado_em) VALUES (?1, ?2, ?3)
         ON CONFLICT(local_id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em
         WHERE excluded.atualizado_em >= visitas.atualizado_em`,
      ).bind(id, dados, em).run();
    } else {
      await env.DB.prepare(
        `INSERT INTO visitas_usuario (usuario_id, local_id, dados, atualizado_em) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(usuario_id, local_id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em
         WHERE excluded.atualizado_em >= visitas_usuario.atualizado_em`,
      ).bind(quem.id, id, dados, em).run();
    }
    return json({ ok: true }, 200, h);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

async function rotaConvite(env, id, url, h, quem) {
  if (!RE_ID.test(id)) return json({ erro: 'id inválido' }, 400, h);
  const ev = await registro(env, 'eventos', id);
  if (!ev || ev.removido) return json({ erro: 'não encontrado' }, 404, h);
  const conta = await contaEvento(env, id);
  // Rascunho (ainda não pago): só o dono vê, para conferir como fica.
  const rascunho = !eventoAtivo(conta);
  if (rascunho && !gereEvento(quem, conta)) return json({ erro: 'convite não publicado' }, 402, h);
  // Presentes já reservados: só qual presente e a impressão digital da resposta (nunca o id nem o nome).
  const { results } = await env.DB.prepare(
    "SELECT id, dados FROM registros WHERE colecao = 'confirmacoes' AND json_extract(dados, '$.evento') = ?1",
  ).bind(id).all();
  const reservas = await Promise.all(results.map((r) => ({ id: r.id, d: JSON.parse(r.dados) }))
    .filter((r) => r.d.presente && r.d.resposta !== 'nao' && !r.d.removido)
    .map(async (r) => ({ ref: await refResposta(r.id), presente: r.d.presente })));
  return json({ evento: eventoPublico({ ...ev, id }, url.searchParams.get('c') || ''), reservas, rascunho }, 200, { ...h, 'Cache-Control': 'no-store' });
}

async function rotasDados(req, env, partes, h, quem, url) {
  const col = partes[1];
  const sem = { ...h, 'Cache-Control': 'no-store' };
  const linhas = (results) => results.map((r) => ({ id: r.id, dados: JSON.parse(r.dados), atualizado_em: r.atualizado_em }));

  if (req.method === 'GET' && partes.length === 2) {
    if (col === 'locais' || col === 'fornecedores') {
      return json(linhas((await env.DB.prepare('SELECT id, dados, atualizado_em FROM registros WHERE colecao = ?1').bind(col).all()).results), 200, sem);
    }
    if (!quem) return json({ erro: 'entre na sua conta' }, 401, h);
    if (col === 'eventos') {
      // Conta comum: só os seus. Admin: os seus e os legados. Chave antiga: todos.
      await garantirOrganizadores(env.DB);
      const junto = 'r.id IN (SELECT evento_id FROM organizadores WHERE usuario_id = ?1)';
      const filtro = quem.tipo === 'legado' ? '1 = 1' : quem.admin ? `(c.usuario_id = ?1 OR c.evento_id IS NULL OR ${junto})` : `(c.usuario_id = ?1 OR ${junto})`;
      const st = env.DB.prepare(
        `SELECT r.id, r.dados, r.atualizado_em, c.evento_id conta_id, c.ativo, c.origem, ${quem.tipo === 'legado' ? "'dono'" : "CASE WHEN c.usuario_id = ?1 OR c.evento_id IS NULL THEN 'dono' ELSE 'organizador' END"} papel
         FROM registros r LEFT JOIN eventos_conta c ON c.evento_id = r.id WHERE r.colecao = 'eventos' AND ${filtro}`,
      );
      const { results } = await (quem.tipo === 'legado' ? st : st.bind(quem.id)).all();
      return json(results.map((r) => ({
        id: r.id, dados: JSON.parse(r.dados), atualizado_em: r.atualizado_em,
        conta: { ...situacao(r.conta_id ? { ativo: r.ativo, origem: r.origem } : null), papel: r.papel || 'dono' },
      })), 200, sem);
    }
    // confirmacoes
    const ev = url.searchParams.get('evento');
    if (ev && RE_ID.test(ev)) {
      if (!gereEvento(quem, await contaEvento(env, ev))) return json({ erro: 'evento de outra conta' }, 403, h);
      const { results } = await env.DB.prepare("SELECT id, dados, atualizado_em FROM registros WHERE colecao = 'confirmacoes' AND json_extract(dados, '$.evento') = ?1").bind(ev).all();
      return json(linhas(results), 200, sem);
    }
    if (!quem.admin) return json({ erro: 'informe o evento' }, 400, h);
    return json(linhas((await env.DB.prepare("SELECT id, dados, atualizado_em FROM registros WHERE colecao = 'confirmacoes'").all()).results), 200, sem);
  }

  if (req.method === 'PUT' && partes.length === 3) {
    const id = decodeURIComponent(partes[2]);
    if (!RE_ID.test(id)) return json({ erro: 'id inválido' }, 400, h);
    const { d: dados, erro, status } = await lerJson(req, MAX_BYTES_DADOS);
    if (erro) return json({ erro }, status, h);

    if (col === 'locais' || col === 'fornecedores') {
      if (!quem) return json({ erro: 'entre na sua conta para cadastrar ou editar' }, 401, h);
      if (dados.removido === true && !quem.admin) return json({ erro: 'só o admin exclui do catálogo' }, 403, h);
      dados.editado_por = quem.id || 'chave';
      const { limpo, em } = await gravarRegistro(env, col, id, dados);
      return json({ ok: true, item: limpo, atualizado_em: em }, 200, h);
    }

    if (col === 'eventos') {
      if (!quem) return json({ erro: 'entre na sua conta' }, 401, h);
      let conta = await contaEvento(env, id);
      if (quem.tipo === 'usuario') {
        if (conta) {
          if (!gereEvento(quem, conta)) return json({ erro: 'evento de outra conta' }, 403, h);
        } else if (await registro(env, 'eventos', id)) {
          if (!quem.admin) return json({ erro: 'evento de outra conta' }, 403, h);
        } else {
          // Evento novo: nasce rascunho da conta (o admin já nasce publicado).
          await env.DB.prepare('INSERT OR IGNORE INTO eventos_conta (evento_id, usuario_id, ativo, origem, ativado_em, criado_em) VALUES (?1, ?2, ?3, ?4, ?5, ?5)')
            .bind(id, quem.id, quem.admin ? 1 : 0, quem.admin ? 'admin' : null, agora()).run();
          conta = await contaEvento(env, id);
          if (conta.usuario_id !== quem.id) return json({ erro: 'evento de outra conta' }, 403, h);
        }
      }
      if (quem.tipo === 'usuario' && !quem.admin && conta && !eventoAtivo(conta) && dados.removido !== true) {
        const k = passaLimite(dados, await registro(env, 'eventos', id));
        if (k) return json({ erro: 'limite do plano grátis', limite: k, max: LIMITE_GRATIS[k] }, 402, h);
      }
      const { limpo, em } = await gravarRegistro(env, col, id, dados);
      return json({ ok: true, item: limpo, atualizado_em: em, conta: situacao(conta) }, 200, h);
    }

    // confirmacoes
    const evId = String(dados.evento || '');
    const ev = RE_ID.test(evId) ? await registro(env, 'eventos', evId) : null;
    if (!ev || ev.removido) return json({ erro: 'evento não encontrado' }, 404, h);
    const conta = await contaEvento(env, evId);
    const antes = await registro(env, 'confirmacoes', id);
    if (antes && antes.evento !== evId && !(quem && quem.tipo === 'legado')) return json({ erro: 'resposta de outro evento' }, 409, h);
    // Quem organiza só lança ou muda respostas depois de publicar (excluir pode sempre).
    if (gereEvento(quem, conta) && quem.tipo === 'usuario' && !quem.admin && !eventoAtivo(conta) && dados.removido !== true) {
      return json({ erro: 'respostas só depois de publicar', limite: 'respostas' }, 402, h);
    }
    if (!gereEvento(quem, conta)) {
      // Convidado: só em evento publicado, sem excluir e sem mexer em resposta já excluída.
      if (dados.removido === true) return json({ erro: 'entre na sua conta' }, 401, h);
      if (!eventoAtivo(conta)) return json({ erro: 'convite não publicado' }, 402, h);
      if (antes && antes.removido) return json({ erro: 'resposta de outro evento' }, 409, h);
      if (!antes) {
        const chaveIp = [`r:${req.headers.get('CF-Connecting-IP') || 'local'}:${evId}`];
        const falta = await esperaTentativas(env, chaveIp);
        if (falta) return muitasTentativas(falta, h);
        const tot = await env.DB.prepare(
          "SELECT count(*) n FROM registros WHERE colecao = 'confirmacoes' AND json_extract(dados, '$.evento') = ?1",
        ).bind(evId).first();
        if (tot && tot.n >= MAX_RESPOSTAS_EVENTO) return json({ erro: 'limite de respostas do evento' }, 429, h);
        await errouSenha(env, chaveIp); // conta mais uma resposta nova deste endereço
      }
      // O mesmo presente não pode ficar com duas pessoas.
      const pres = typeof dados.presente === 'string' ? dados.presente : '';
      if (pres && dados.resposta !== 'nao') {
        const outro = await env.DB.prepare(
          `SELECT id FROM registros WHERE colecao = 'confirmacoes' AND id != ?1 AND json_extract(dados, '$.evento') = ?2
           AND json_extract(dados, '$.presente') = ?3 AND coalesce(json_extract(dados, '$.resposta'), '') != 'nao'
           AND coalesce(json_extract(dados, '$.removido'), 0) = 0 LIMIT 1`,
        ).bind(id, evId, pres).first();
        if (outro) return json({ erro: 'presente já reservado' }, 409, h);
      }
    }
    const { limpo, em } = await gravarRegistro(env, col, id, dados);
    return json({ ok: true, item: limpo, atualizado_em: em }, 200, h);
  }
  return json({ erro: 'não encontrado' }, 404, h);
}

export default {
  async fetch(req, env) {
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const partes = url.pathname.split('/').filter(Boolean);
    try {
      const quem = await autenticar(req, env);
      if (req.method === 'GET' && partes[0] === 'config') return json(await configPublica(env), 200, h);
      if (req.method === 'GET' && partes[0] === 'verificar') return json(null, quem ? 204 : 401, h);
      if (partes[0] === 'conta') return await rotasConta(req, env, partes, h, quem);
      if (partes[0] === 'pagamentos') return await rotasPagamento(req, env, partes, h, quem);
      if (partes[0] === 'organizadores') return await rotasOrganizadores(req, env, partes, h, quem);
      if (req.method === 'POST' && partes[0] === 'organizar' && partes[1] === 'aceitar' && partes.length === 2) return await rotaAceitarOrg(req, env, h, quem);
      if (partes[0] === 'admin') return await rotasAdmin(req, env, partes, h, quem);
      if (req.method === 'POST' && partes[0] === 'sugestoes' && partes.length === 1) return await rotaSugestao(req, env, h, quem);
      if (partes[0] === 'visitas') return await rotasVisitas(req, env, partes, h, quem);
      if (req.method === 'GET' && partes[0] === 'convite' && partes.length === 2) return await rotaConvite(env, decodeURIComponent(partes[1]), url, h, quem);
      if (partes[0] === 'dados' && COLECOES.includes(partes[1])) return await rotasDados(req, env, partes, h, quem, url);
      return json({ erro: 'não encontrado' }, 404, h);
    } catch (e) {
      console.error(e);
      return json({ erro: 'erro interno' }, 500, h);
    }
  },
};
