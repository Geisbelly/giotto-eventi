-- Avaliações do tempo de um usuário só (chave de edição antiga). Contas novas usam visitas_usuario.
CREATE TABLE IF NOT EXISTS visitas (
  local_id TEXT PRIMARY KEY,
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

-- Locais, fornecedores (buffet, brinquedos, serviços, aluguéis), eventos e confirmações.
CREATE TABLE IF NOT EXISTS registros (
  colecao TEXT NOT NULL,
  id TEXT NOT NULL,
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  PRIMARY KEY (colecao, id)
);

-- Contas. senha = "pbkdf2$<iterações>$<sal base64>$<hash base64>". papel: cliente | admin.
CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL DEFAULT '',
  senha TEXT NOT NULL,
  papel TEXT NOT NULL DEFAULT 'cliente',
  bloqueado INTEGER NOT NULL DEFAULT 0,
  criado_em TEXT NOT NULL,
  ultimo_acesso TEXT
);

-- Sessões: guarda só o SHA-256 do token que fica no navegador.
CREATE TABLE IF NOT EXISTS sessoes (
  token TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessoes_usuario ON sessoes (usuario_id);

-- Dono e situação de cada evento. Evento sem linha aqui é do tempo da chave antiga (legado, segue publicado).
-- ativo = 1: convite publicado (pago ou liberado pelo admin). origem: pagamento | admin | legado.
CREATE TABLE IF NOT EXISTS eventos_conta (
  evento_id TEXT PRIMARY KEY,
  usuario_id TEXT,
  ativo INTEGER NOT NULL DEFAULT 0,
  origem TEXT,
  ativado_em TEXT,
  criado_em TEXT NOT NULL,
  preco_centavos INTEGER -- taxa só deste evento, dada pelo admin (vazio = a taxa geral)
);
CREATE INDEX IF NOT EXISTS eventos_conta_usuario ON eventos_conta (usuario_id);

-- Um pagamento por tentativa de ativar um evento. status: pendente | aprovado | recusado | cancelado | reembolsado.
CREATE TABLE IF NOT EXISTS pagamentos (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL,
  evento_id TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  status TEXT NOT NULL,
  provedor TEXT NOT NULL,
  provedor_ref TEXT,
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS pagamentos_evento ON pagamentos (evento_id);

-- Avaliações (visitas, prós, contras, anotações, orçamento recebido) de cada usuário.
CREATE TABLE IF NOT EXISTS visitas_usuario (
  usuario_id TEXT NOT NULL,
  local_id TEXT NOT NULL,
  dados TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  PRIMARY KEY (usuario_id, local_id)
);

-- Senhas erradas por e-mail ('e:...') e por endereço de internet ('i:...'), numa janela de 15 minutos.
-- A API também cria esta tabela sozinha na primeira vez que precisa.
CREATE TABLE IF NOT EXISTS tentativas (
  chave TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  ate TEXT NOT NULL
);

-- Outras contas que organizam o evento junto com o dono (ver e editar). A API também cria esta tabela sozinha.
CREATE TABLE IF NOT EXISTS organizadores (
  evento_id TEXT NOT NULL,
  usuario_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  PRIMARY KEY (evento_id, usuario_id)
);
CREATE INDEX IF NOT EXISTS organizadores_usuario ON organizadores (usuario_id);

-- Links de "organizar junto" (só o SHA-256 do código, vale 7 dias). A API também cria esta tabela sozinha.
CREATE TABLE IF NOT EXISTS convites_org (
  token TEXT PRIMARY KEY,
  evento_id TEXT NOT NULL,
  criado_em TEXT NOT NULL,
  expira_em TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS convites_org_evento ON convites_org (evento_id);

-- Ajustes que o admin muda no console. preco_evento_centavos: taxa geral de publicar (sem linha = a do wrangler.toml).
CREATE TABLE IF NOT EXISTS ajustes (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
