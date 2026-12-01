(() => {
  'use strict';
  // Console de admin: usa a mesma sessão do site (lep.chave). Só contas com papel admin (ou a chave antiga) passam.
  const API = ((window.LEP_CONFIG || {}).apiUrl || '').replace(/\/+$/, '');
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
  const CHAVE = lsGet('lep.chave', '');
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (c) => (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const dataBR = (iso) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');
  const diaBR = (d) => { if (!d) return ''; const [a, m, x] = String(d).slice(0, 10).split('-'); return `${x}/${m}/${a}`; };
  const S = { eu: null, aba: 'hoje', resumo: null, eventos: [], usuarios: [], pagamentos: [], sugestoes: [], busca: '' };

  let tt;
  function toast(m) { const t = $('#adm-toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => { t.style.display = 'none'; }, 3200); }
  async function api(caminho, opt = {}) {
    const r = await fetch(`${API}${caminho}`, { ...opt, cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Chave': CHAVE, ...(opt.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.erro || `erro ${r.status}`); e.status = r.status; throw e; }
    return j;
  }
  // Mesmo código que vai no Pix copia e cola do evento (codigoPix em app.js): aparece no extrato do banco.
  const codigoPix = (evId) => 'GIOTTO' + [...String(evId)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36).toUpperCase().padStart(6, '0').slice(-6);
  const put = (caminho, corpo) => api(caminho, { method: 'PUT', body: JSON.stringify(corpo) });
  const post = (caminho, corpo) => api(caminho, { method: 'POST', body: JSON.stringify(corpo) });
  // "29,90", "R$ 1.200,50" ou "30" em centavos; null se não for um valor.
  const centavosDe = (txt) => {
    let t = String(txt || '').replace(/R\$|\s/g, '');
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    const v = Number(t);
    return t && Number.isFinite(v) ? Math.round(v * 100) : null;
  };
  const reais = (c) => (Number(c || 0) / 100).toFixed(2).replace('.', ',');
  const msg = (h) => { $('#adm').innerHTML = `<div class="adm-msg">${h}</div>`; };

  async function carregar() {
    if (!API) return msg('<p>A nuvem não está configurada neste site.</p>');
    if (!CHAVE) return msg('<p>Entre no site com uma conta de administrador para abrir o console.</p><p><a class="btn primario" href="./">Ir para o site</a></p>');
    try {
      const [conta, resumo, eventos, usuarios, pagamentos, sugestoes] = await Promise.all([
        api('/conta'), api('/admin/resumo'), api('/admin/eventos'), api('/admin/usuarios'), api('/admin/pagamentos'),
        api('/admin/sugestoes').catch(() => []), // API antiga ainda sem sugestões: segue sem elas
      ]);
      Object.assign(S, { resumo, eventos, usuarios, pagamentos, sugestoes, eu: conta.usuario.id || null });
      $('#adm-quem').textContent = conta.usuario.legado ? 'Chave de edição antiga' : `${conta.usuario.nome} · ${conta.usuario.email}`;
      render();
    } catch (e) {
      if (e.status === 401) return msg('<p>Sua sessão acabou. Entre de novo no site.</p><p><a class="btn primario" href="./">Ir para o site</a></p>');
      if (e.status === 403) return msg('<p>Esta conta não é de administrador.</p><p><a class="btn" href="./">Voltar ao site</a></p>');
      msg('<p>Não consegui falar com a nuvem. Confira a internet e recarregue.</p>');
    }
  }

  const ABAS = [['hoje', 'Hoje'], ['eventos', 'Eventos'], ['usuarios', 'Contas'], ['pagamentos', 'Pagamentos'], ['sugestoes', 'Sugestões']];
  const sugNovas = () => S.sugestoes.filter((x) => x.status === 'nova');
  // Uma sugestão: local novo ou correção de um cadastro, com quem mandou e os botões de decidir.
  function cartaoSug(x) {
    const site = x.local_id ? `./#local/${encodeURIComponent(x.local_id)}` : '';
    return `<li class="adm-cartao"><div class="adm-info">
        <strong>${x.tipo === 'correcao' ? 'Correção' : 'Local novo'}: ${esc(x.nome || '(sem nome)')}</strong>
        ${x.texto ? `<span class="adm-sug-txt">${esc(x.texto)}</span>` : ''}
        <span>${esc(x.usuario_nome || '')}${x.email ? ` · ${esc(x.email)}` : ''}${x.contato ? ` · contato: ${esc(x.contato)}` : ''} · ${esc(dataBR(x.criado_em))}${x.status !== 'nova' ? ` · <span class="pill ${x.status === 'resolvida' ? 'ok' : 'nao'}">${esc(x.status)}</span>` : ''}</span></div>
      <div class="adm-acoes">${site ? `<a class="btn" href="${site}" target="_blank" rel="noopener">Abrir cadastro</a>` : ''}
        ${x.status === 'nova' ? `<button class="btn verde" data-sug="${esc(x.id)}" data-v="resolvida">Resolvida</button><button class="btn" data-sug="${esc(x.id)}" data-v="descartada">Descartar</button>`
          : `<button class="btn" data-sug="${esc(x.id)}" data-v="nova">Reabrir</button>`}</div></li>`;
  }
  function tabSugestoes() {
    const ls = S.sugestoes.filter((x) => filtro(`${x.nome} ${x.texto} ${x.email} ${x.usuario_nome}`));
    if (!ls.length) return '<p class="adm-vazio">Nenhuma sugestão ainda. Elas chegam pelo link "Sugerir um local ou corrigir um dado" e pelo botão de cada cadastro no site.</p>';
    return `<ul class="adm-cartoes">${ls.map(cartaoSug).join('')}</ul>`;
  }
  // "há 5 h": quanto tempo um aviso de PIX está esperando.
  const ha = (iso) => {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} ${Math.round(m / 1440) === 1 ? 'dia' : 'dias'}`;
  };
  const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
  const pendentes = () => S.pagamentos.filter((p) => p.status === 'pendente');
  const filtro = (txt) => { const q = S.busca.trim().toLowerCase(); return !q || txt.toLowerCase().includes(q); };
  const pillEv = (e) => (e.removido ? '<span class="pill nao">excluído</span>'
    : e.origem === 'legado' ? '<span class="pill ok">publicado · legado</span>'
      : e.ativo ? `<span class="pill ok">publicado${e.origem === 'admin' ? ' · liberado' : ''}</span>` : '<span class="pill pend">rascunho</span>');
  // De quem é o evento: clientes de um lado, administração (contas admin e os antigos, sem dono) do outro.
  // API antiga sem "grupo": decide pelo papel do dono.
  const daAdmin = (e) => (e.grupo ? e.grupo === 'admin' : !e.dono || e.dono.papel === 'admin');
  const evClientes = () => S.eventos.filter((e) => !daAdmin(e));
  const PILL_PG = { pendente: 'pend', aprovado: 'ok', recusado: 'nao', cancelado: 'nao', reembolsado: 'nao' };

  function render() {
    const n = pendentes().length;
    const ns = sugNovas().length;
    const abas = `<nav class="adm-abas" role="tablist">${ABAS.map(([k, r]) => `<button type="button" role="tab" data-aba="${k}" aria-selected="${S.aba === k}">${r}${k === 'hoje' && n ? ` <span class="adm-n">${n}</span>` : k === 'sugestoes' && ns ? ` <span class="adm-n">${ns}</span>` : ''}</button>`).join('')}</nav>`;
    const busca = ['eventos', 'usuarios', 'pagamentos', 'sugestoes'].includes(S.aba) ? `<input class="adm-busca" id="adm-busca" type="search" placeholder="Buscar por nome ou e-mail" value="${esc(S.busca)}">` : '';
    $('#adm').innerHTML = abas + busca + ({ hoje, eventos: tabEventos, usuarios: tabUsuarios, pagamentos: tabPagamentos, sugestoes: tabSugestoes }[S.aba])();
    rotularTabelas();
    const b = $('#adm-busca');
    if (b) { b.addEventListener('input', () => { S.busca = b.value; const p = b.selectionStart; render(); const nb = $('#adm-busca'); nb.focus(); nb.setSelectionRange(p, p); }); }
  }
  // No celular, cada linha das tabelas vira um cartão: cada célula leva o nome da coluna (data-rot), que o CSS
  // mostra antes do valor. A coluna de botões (sem título) fica sem rótulo.
  function rotularTabelas() {
    document.querySelectorAll('#adm .adm-tabela').forEach((t) => {
      const cab = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      t.querySelectorAll('tbody tr').forEach((tr) => {
        [...tr.children].forEach((td, i) => { if (!td.hasAttribute('colspan')) td.dataset.rot = cab[i] || ''; });
      });
    });
  }
  // Hoje: o que precisa de você primeiro (PIX a conferir), depois os números e os últimos eventos.
  function hoje() {
    const r = S.resumo;
    const ls = pendentes().slice().sort((a, b) => String(a.atualizado_em).localeCompare(String(b.atualizado_em)));
    const evPor = Object.fromEntries(S.eventos.map((e) => [e.id, e]));
    const h = new Date().getHours();
    const ola = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
    const k = (v, t, sub, cls = '') => `<div class="adm-kpi ${cls}"><span>${t}</span><strong>${v}</strong>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const ultimos = evClientes().filter((e) => !e.removido).slice(0, 5);
    const cli = r.eventos.clientes || { rascunhos: r.eventos.rascunhos };
    return `<div class="adm-hoje">
      <div><h2 class="adm-ola">${ola}</h2>
        <p class="fraco adm-lead">${ls.length ? `${ls.length} ${ls.length === 1 ? 'Pix esperando' : 'Pix esperando'} você. Cada um é um convite parado.` : 'Nenhum Pix esperando conferência agora.'}</p></div>
      <div class="adm-kpis">
        ${k(brl(r.pagamentos.receita_centavos), 'Recebido', `${r.pagamentos.aprovados} ${r.pagamentos.aprovados === 1 ? 'evento pago' : 'eventos pagos'} · ${brl(r.preco_evento_centavos)} cada`)}
        ${k(r.pagamentos.pendentes, 'Pix a conferir', ls.length ? `mais antigo ${ha(ls[0].atualizado_em)}` : 'tudo em dia', r.pagamentos.pendentes ? 'alerta' : '')}
        ${k(cli.rascunhos, 'Rascunhos de clientes', 'possíveis vendas')}
        ${k(Math.max(0, r.usuarios.total - (r.usuarios.admins || 0)), 'Contas de clientes', `cadastro grátis${r.usuarios.admins ? ` · ${r.usuarios.admins} ${r.usuarios.admins === 1 ? 'admin' : 'admins'} à parte` : ''}`)}
      </div>
      <section aria-labelledby="pix-tit"><div class="adm-sec-cab"><h2 id="pix-tit">Pix a conferir</h2>
        <p class="fraco">Abra o extrato${r.pix && r.pix.banco ? ` do ${esc(r.pix.banco)}` : ''} e procure o valor e o código do evento (GIOTTO…), que vai na descrição do Pix pago pelo QR ou copia e cola. Achou? Publique.</p></div>
        ${ls.length ? `<ul class="adm-cartoes">${ls.map((p) => { const e = evPor[p.evento_id] || {}; return `<li class="adm-cartao">
          <div class="adm-valor"><strong>${brl(p.valor_centavos)}</strong><small class="${(Date.now() - new Date(p.atualizado_em)) > 3 * 3600000 ? 'velho' : ''}">${ha(p.atualizado_em)}</small></div>
          <div class="adm-info"><strong>${esc(p.evento_nome || p.evento_id)}</strong> <code class="adm-cod" title="Código no Pix">${esc(codigoPix(p.evento_id))}</code>
            <span>${esc(p.email || '')} · avisou “Já paguei” às ${esc(hora(p.atualizado_em))}${p.provedor_ref ? ` · “${esc(p.provedor_ref)}”` : ''}</span>
            <span>${e.data ? `Festa em ${esc(diaBR(e.data))}` : 'Festa sem data'}${e.respostas ? ` · ${e.respostas} respostas` : ''}</span></div>
          <div class="adm-acoes"><button class="btn verde" data-publicar="${esc(p.evento_id)}">Pix chegou: publicar</button><button class="btn" data-recusar="${esc(p.id)}">Não chegou</button></div></li>`; }).join('')}</ul>`
          : '<p class="adm-vazio">Tudo conferido. Quando alguém tocar em “Já paguei”, o aviso aparece aqui.</p>'}
      </section>
      ${sugNovas().length ? `<section aria-labelledby="sug-tit"><div class="adm-sec-cab"><h2 id="sug-tit">Sugestões novas</h2>${sugNovas().length > 3 ? '<button type="button" class="link-btn" data-aba="sugestoes">Ver todas</button>' : ''}</div>
        <ul class="adm-cartoes">${sugNovas().slice(0, 3).map(cartaoSug).join('')}</ul></section>` : ''}
      <section aria-labelledby="ult-tit"><div class="adm-sec-cab"><h2 id="ult-tit">Últimos eventos de clientes</h2><button type="button" class="link-btn" data-aba="eventos">Ver todos</button></div>
        <div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Evento</th><th>Dono</th><th>Festa</th><th>Situação</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
        ${ultimos.map((e) => `<tr><td><strong>${esc(e.nome || '(sem nome)')}</strong></td><td>${e.dono ? esc(e.dono.nome) : '<span class="fraco">sem dono</span>'}</td>
          <td>${esc(diaBR(e.data))}</td><td>${pillEv(e)}</td><td><a href="convite.html?e=${encodeURIComponent(e.id)}" target="_blank" rel="noopener">Abrir convite</a></td></tr>`).join('') || '<tr><td colspan="5">Nenhum evento de cliente ainda.</td></tr>'}
        </tbody></table></div></section>
      <section aria-labelledby="taxa-tit"><div class="adm-sec-cab"><h2 id="taxa-tit">Taxa para publicar</h2>
        <p class="fraco">Vale para os eventos que ainda vão ser pagos. Para um evento só, mude na aba Eventos.</p></div>
        <form id="adm-taxa" class="adm-taxa" novalidate>
          <label for="adm-taxa-v">Valor por evento (R$)</label>
          <input id="adm-taxa-v" name="valor" inputmode="decimal" autocomplete="off" value="${esc(reais(r.preco_evento_centavos))}">
          <button class="btn verde" type="submit">Salvar taxa</button>
          ${r.preco_padrao_centavos && r.preco_padrao_centavos !== r.preco_evento_centavos ? `<button class="btn" type="button" data-taxa-padrao>Voltar para ${esc(brl(r.preco_padrao_centavos))}</button>` : ''}
        </form></section>
      <p class="fraco">${r.pix ? `Pix para pagamento: <strong>${esc(r.pix.chave)}</strong>${r.pix.nome ? ` (${esc(r.pix.nome)})` : ''}.` : 'A chave Pix ainda não foi configurada (PIX_CHAVE no Worker): os organizadores não veem para onde pagar.'}</p>
    </div>`;
  }
  function tabEventos() {
    const ls = S.eventos.filter((e) => filtro(`${e.nome} ${e.dono ? `${e.dono.email} ${e.dono.nome}` : ''}`));
    const cli = ls.filter((e) => !daAdmin(e)), adm = ls.filter(daAdmin);
    const sec = (id, titulo, sub, lista, vazio) => `<section class="adm-grupo" aria-labelledby="${id}"><div class="adm-sec-cab">
        <h2 id="${id}">${titulo} <span class="adm-n adm-n-neutro">${lista.length}</span></h2><p class="fraco">${sub}</p></div>
      ${tabelaEventos(lista, vazio)}</section>`;
    return sec('ev-cli', 'Eventos dos clientes', 'Contas de clientes: rascunhos são possíveis vendas.', cli, S.busca ? 'Nenhum evento de cliente com essa busca.' : 'Nenhum evento de cliente ainda.')
      + sec('ev-adm', 'Eventos da administração', 'Das contas de admin e os antigos, sem dono. Não entram como vendas.', adm, S.busca ? 'Nenhum evento da administração com essa busca.' : 'Nenhum evento da administração.');
  }
  function tabelaEventos(ls, vazio) {
    return `<div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Evento</th><th>Data</th><th>Dono</th><th>Situação</th><th>Taxa</th><th>Respostas</th><th></th></tr></thead><tbody>
      ${ls.map((e) => `<tr><td><strong>${esc(e.nome || '(sem nome)')}</strong><br><span class="fraco">${esc(e.tipo || '')} · ${esc(e.id)}</span></td>
        <td>${esc(diaBR(e.data))}</td>
        <td>${e.dono ? `${esc(e.dono.nome)}${e.dono.papel === 'admin' ? ' <span class="pill ok">admin</span>' : ''}<br><span class="fraco">${esc(e.dono.email)}</span>` : `<span class="fraco">${e.origem === 'legado' ? 'antigo, sem dono' : 'sem dono'}</span>`}</td>
        <td>${pillEv(e)}</td>
        <td>${e.preco_centavos != null ? `<strong>${brl(e.preco_centavos)}</strong><br><span class="fraco">só deste evento</span>` : `${brl(S.resumo.preco_evento_centavos)}<br><span class="fraco">geral</span>`}</td><td>${e.respostas}</td>
        <td class="adm-acoes">${e.removido ? '' : e.ativo
          ? `<button class="btn" data-recolher="${esc(e.id)}">Despublicar</button>`
          : `<button class="btn ouro" data-publicar="${esc(e.id)}">Publicar</button>`}
          ${e.removido || e.origem === 'legado' ? '' : `<button class="btn" data-taxa-ev="${esc(e.id)}">Taxa</button>`}
          <button class="btn" data-dono="${esc(e.id)}">Trocar dono</button>
          <a class="btn" href="convite.html?e=${encodeURIComponent(e.id)}" target="_blank" rel="noopener">Convite</a></td></tr>`).join('') || `<tr><td colspan="7">${esc(vazio)}</td></tr>`}
      </tbody></table></div>`;
  }
  // Contas: clientes de um lado, administradores do outro (como na aba Eventos).
  function tabUsuarios() {
    const ls = S.usuarios.filter((u) => filtro(`${u.nome} ${u.email}`));
    const cli = ls.filter((u) => u.papel !== 'admin'), adm = ls.filter((u) => u.papel === 'admin');
    const sec = (id, titulo, sub, lista, vazio) => `<section class="adm-grupo" aria-labelledby="${id}"><div class="adm-sec-cab">
        <h2 id="${id}">${titulo} <span class="adm-n adm-n-neutro">${lista.length}</span></h2><p class="fraco">${sub}</p></div>
      ${tabelaUsuarios(lista, vazio)}</section>`;
    return sec('us-cli', 'Contas de clientes', 'Quem usa o site para planejar e publicar eventos.', cli, S.busca ? 'Nenhuma conta de cliente com essa busca.' : 'Nenhuma conta de cliente ainda.')
      + sec('us-adm', 'Administradores', 'Entram neste console. "Tirar admin" passa a conta para os clientes.', adm, S.busca ? 'Nenhum administrador com essa busca.' : 'Nenhum administrador com conta (só a chave antiga).');
  }
  function tabelaUsuarios(ls, vazio) {
    return `<div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Conta</th><th>Criada</th><th>Último acesso</th><th>Eventos</th><th>Pago</th><th>Papel</th><th></th></tr></thead><tbody>
      ${ls.map((u) => `<tr><td><strong>${esc(u.nome)}</strong>${u.id === S.eu ? ' <span class="fraco">(você)</span>' : ''}<br><span class="fraco">${esc(u.email)}</span>${u.bloqueado ? ' <span class="pill nao">bloqueada</span>' : ''}</td>
        <td>${esc(dataBR(u.criado_em))}</td><td>${esc(dataBR(u.ultimo_acesso))}</td>
        <td>${u.eventos}${u.ativos ? ` <span class="fraco">(${u.ativos} publ.)</span>` : ''}</td><td>${brl(u.pago_centavos)}</td>
        <td>${u.papel === 'admin' ? '<span class="pill ok">admin</span>' : 'cliente'}</td>
        <td class="adm-acoes"><button class="btn" data-bloquear="${esc(u.id)}" data-v="${u.bloqueado ? '0' : '1'}">${u.bloqueado ? 'Desbloquear' : 'Bloquear'}</button>
          <button class="btn" data-papel="${esc(u.id)}" data-v="${u.papel === 'admin' ? 'cliente' : 'admin'}">${u.papel === 'admin' ? 'Tirar admin' : 'Tornar admin'}</button>
          <button class="btn" data-senha="${esc(u.id)}">Nova senha</button>
          ${u.id === S.eu ? '' : `<button class="btn perigo" data-excluir="${esc(u.id)}" data-email="${esc(u.email)}">Excluir conta</button>`}</td></tr>`).join('') || `<tr><td colspan="7">${esc(vazio)}</td></tr>`}
      </tbody></table></div>`;
  }
  function tabPagamentos() {
    const ls = S.pagamentos.filter((p) => filtro(`${p.email || ''} ${p.evento_nome || ''}`));
    return `<div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Data</th><th>Evento</th><th>Conta</th><th>Valor</th><th>Situação</th><th>Observação</th></tr></thead><tbody>
      ${ls.map((p) => `<tr><td>${esc(dataBR(p.criado_em))}</td><td>${esc(p.evento_nome || p.evento_id)}</td><td>${esc(p.email || '')}</td><td>${brl(p.valor_centavos)}</td>
        <td><span class="pill ${PILL_PG[p.status] || ''}">${esc(p.status)}</span></td><td>${esc(p.provedor_ref || '')}</td></tr>`).join('') || '<tr><td colspan="6">Nenhum pagamento.</td></tr>'}
      </tbody></table></div>`;
  }

  async function acao(fn, ok) {
    try { await fn(); toast(ok); await carregar(); } catch (e) { toast(`Não deu certo: ${e.message}`); }
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.aba) { S.aba = d.aba; S.busca = ''; render(); window.scrollTo(0, 0); return; }
    if (d.publicar) acao(() => put(`/admin/eventos/${encodeURIComponent(d.publicar)}`, { ativo: true }), 'Evento publicado.');
    if (d.recolher && confirm('Despublicar este evento? O convite deixa de abrir para os convidados.')) acao(() => put(`/admin/eventos/${encodeURIComponent(d.recolher)}`, { ativo: false }), 'Evento voltou para rascunho.');
    if (d.recusar && confirm('Marcar este aviso de PIX como não recebido? O evento continua em rascunho.')) acao(() => put(`/admin/pagamentos/${encodeURIComponent(d.recusar)}`, { status: 'recusado' }), 'Aviso marcado como não recebido.');
    if (d.dono) {
      const email = prompt('E-mail da conta que passa a ser dona deste evento (vazio = sem dono):');
      if (email !== null) acao(() => put(`/admin/eventos/${encodeURIComponent(d.dono)}`, { dono_email: email }), 'Dono atualizado.');
    }
    if ('taxaPadrao' in d) acao(() => put('/admin/config', { preco_evento_centavos: null }), 'A taxa voltou para o valor padrão.');
    if (d.taxaEv) {
      const e = S.eventos.find((x) => x.id === d.taxaEv) || {};
      const t = prompt(`Taxa só para "${e.nome || 'este evento'}", em reais. Deixe vazio para usar a taxa geral (${brl(S.resumo.preco_evento_centavos)}).\nPara liberar de graça, use Publicar.`, e.preco_centavos != null ? reais(e.preco_centavos) : '');
      if (t !== null) {
        const c = t.trim() ? centavosDe(t) : null;
        if (t.trim() && c == null) toast('Não entendi o valor. Use, por exemplo, 19,90.');
        else acao(() => put(`/admin/eventos/${encodeURIComponent(d.taxaEv)}`, { preco_centavos: c }), c == null ? 'O evento voltou para a taxa geral.' : `Taxa deste evento: ${brl(c)}.`);
      }
    }
    if (d.sug) acao(() => put(`/admin/sugestoes/${encodeURIComponent(d.sug)}`, { status: d.v }), d.v === 'resolvida' ? 'Sugestão marcada como resolvida.' : d.v === 'descartada' ? 'Sugestão descartada.' : 'Sugestão reaberta.');
    if (d.bloquear) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.bloquear)}`, { bloqueado: d.v === '1' }), d.v === '1' ? 'Conta bloqueada.' : 'Conta desbloqueada.');
    if (d.papel) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.papel)}`, { papel: d.v }), 'Papel atualizado.');
    if (d.excluir) {
      const e = prompt(`Excluir a conta ${d.email} para sempre? Somem a conta, os eventos, as respostas dos convidados e as avaliações. Os pagamentos ficam só como registro.\n\nPara confirmar, digite o e-mail da conta:`);
      if (e !== null) {
        if (e.trim().toLowerCase() !== d.email.toLowerCase()) toast('O e-mail não confere. Nada foi excluído.');
        else acao(() => post(`/admin/usuarios/${encodeURIComponent(d.excluir)}/excluir`, { confirmar: e }), 'Conta excluída.');
      }
    }
    if (d.senha) {
      const s = prompt('Nova senha para esta conta (mínimo 8 caracteres). Passe para a pessoa por um canal seguro.');
      if (s) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.senha)}`, { senha: s }), 'Senha trocada. As sessões abertas dessa conta foram encerradas.');
    }
  });
  document.addEventListener('submit', (ev) => {
    if (ev.target.id !== 'adm-taxa') return;
    ev.preventDefault();
    const c = centavosDe(ev.target.elements.valor.value);
    if (c == null || c < 100 || c > 1000000) { toast('Use um valor entre R$ 1,00 e R$ 10.000,00.'); return; }
    acao(() => put('/admin/config', { preco_evento_centavos: c }), `Taxa para publicar: ${brl(c)}.`);
  });
  carregar();
})();
