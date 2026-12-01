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
  const S = { aba: 'resumo', resumo: null, eventos: [], usuarios: [], pagamentos: [], busca: '' };

  let tt;
  function toast(m) { const t = $('#adm-toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => { t.style.display = 'none'; }, 3200); }
  async function api(caminho, opt = {}) {
    const r = await fetch(`${API}${caminho}`, { ...opt, cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Chave': CHAVE, ...(opt.headers || {}) } });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.erro || `erro ${r.status}`); e.status = r.status; throw e; }
    return j;
  }
  const put = (caminho, corpo) => api(caminho, { method: 'PUT', body: JSON.stringify(corpo) });
  const msg = (h) => { $('#adm').innerHTML = `<div class="adm-msg">${h}</div>`; };

  async function carregar() {
    if (!API) return msg('<p>A nuvem não está configurada neste site.</p>');
    if (!CHAVE) return msg('<p>Entre no site com uma conta de administrador para abrir o console.</p><p><a class="btn primario" href="./">Ir para o site</a></p>');
    try {
      const [conta, resumo, eventos, usuarios, pagamentos] = await Promise.all([
        api('/conta'), api('/admin/resumo'), api('/admin/eventos'), api('/admin/usuarios'), api('/admin/pagamentos'),
      ]);
      Object.assign(S, { resumo, eventos, usuarios, pagamentos });
      $('#adm-quem').textContent = conta.usuario.legado ? 'Chave de edição antiga' : `${conta.usuario.nome} · ${conta.usuario.email}`;
      render();
    } catch (e) {
      if (e.status === 401) return msg('<p>Sua sessão acabou. Entre de novo no site.</p><p><a class="btn primario" href="./">Ir para o site</a></p>');
      if (e.status === 403) return msg('<p>Esta conta não é de administrador.</p><p><a class="btn" href="./">Voltar ao site</a></p>');
      msg('<p>Não consegui falar com a nuvem. Confira a internet e recarregue.</p>');
    }
  }

  const ABAS = [['resumo', 'Resumo'], ['pendentes', 'PIX a conferir'], ['eventos', 'Eventos'], ['usuarios', 'Usuários'], ['pagamentos', 'Pagamentos']];
  const pendentes = () => S.pagamentos.filter((p) => p.status === 'pendente');
  const filtro = (txt) => { const q = S.busca.trim().toLowerCase(); return !q || txt.toLowerCase().includes(q); };
  const pillEv = (e) => (e.removido ? '<span class="pill nao">excluído</span>'
    : e.origem === 'legado' ? '<span class="pill ok">publicado · legado</span>'
      : e.ativo ? `<span class="pill ok">publicado${e.origem === 'admin' ? ' · liberado' : ''}</span>` : '<span class="pill pend">rascunho</span>');
  const PILL_PG = { pendente: 'pend', aprovado: 'ok', recusado: 'nao', cancelado: 'nao', reembolsado: 'nao' };

  function render() {
    const n = pendentes().length;
    const abas = `<nav class="adm-abas" role="tablist">${ABAS.map(([k, r]) => `<button type="button" role="tab" data-aba="${k}" aria-selected="${S.aba === k}">${r}${k === 'pendentes' && n ? ` (${n})` : ''}</button>`).join('')}</nav>`;
    const busca = ['eventos', 'usuarios', 'pagamentos'].includes(S.aba) ? `<input class="adm-busca" id="adm-busca" type="search" placeholder="Buscar por nome ou e-mail" value="${esc(S.busca)}">` : '';
    $('#adm').innerHTML = abas + busca + ({ resumo, pendentes: tabPendentes, eventos: tabEventos, usuarios: tabUsuarios, pagamentos: tabPagamentos }[S.aba])();
    const b = $('#adm-busca');
    if (b) { b.addEventListener('input', () => { S.busca = b.value; const p = b.selectionStart; render(); const nb = $('#adm-busca'); nb.focus(); nb.setSelectionRange(p, p); }); }
  }
  function resumo() {
    const r = S.resumo;
    const k = (v, t) => `<div class="adm-kpi"><strong>${v}</strong><span>${t}</span></div>`;
    return `<div class="adm-kpis">
      ${k(brl(r.pagamentos.receita_centavos), 'recebido em eventos publicados')}
      ${k(r.pagamentos.pendentes, 'PIX aguardando conferência')}
      ${k(r.eventos.ativos + r.eventos.legado, 'eventos publicados')}
      ${k(r.eventos.rascunhos, 'eventos em rascunho')}
      ${k(r.usuarios.total, 'contas')}
      ${k(brl(r.preco_evento_centavos), 'preço por evento')}
    </div>
    <p class="fraco" style="margin-top:14px">${r.pix ? `PIX para pagamento: <strong>${esc(r.pix.chave)}</strong>${r.pix.nome ? ` (${esc(r.pix.nome)})` : ''}.` : 'A chave PIX ainda não foi configurada (PIX_CHAVE no Worker): os organizadores não veem para onde pagar.'}
    O preço muda em PRECO_EVENTO_CENTAVOS.</p>`;
  }
  function tabPendentes() {
    const ls = pendentes();
    if (!ls.length) return '<p class="adm-msg">Nenhum aviso de PIX esperando conferência.</p>';
    return `<p class="fraco">Confira no extrato se o PIX chegou. <strong>Publicar</strong> libera o convite e marca o pagamento como recebido.</p>
      <div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Avisado em</th><th>Evento</th><th>Conta</th><th>Valor</th><th>Observação</th><th></th></tr></thead><tbody>
      ${ls.map((p) => `<tr><td>${esc(dataBR(p.atualizado_em))}</td><td>${esc(p.evento_nome || p.evento_id)}</td><td>${esc(p.email || '')}</td><td>${brl(p.valor_centavos)}</td><td>${esc(p.provedor_ref || '')}</td>
        <td class="adm-acoes"><button class="btn ouro" data-publicar="${esc(p.evento_id)}">Publicar</button><button class="btn" data-recusar="${esc(p.id)}">Não chegou</button></td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function tabEventos() {
    const ls = S.eventos.filter((e) => filtro(`${e.nome} ${e.dono ? `${e.dono.email} ${e.dono.nome}` : ''}`));
    return `<div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Evento</th><th>Data</th><th>Dono</th><th>Situação</th><th>Respostas</th><th></th></tr></thead><tbody>
      ${ls.map((e) => `<tr><td><strong>${esc(e.nome || '(sem nome)')}</strong><br><span class="fraco">${esc(e.tipo || '')} · ${esc(e.id)}</span></td>
        <td>${esc(diaBR(e.data))}</td>
        <td>${e.dono ? `${esc(e.dono.nome)}<br><span class="fraco">${esc(e.dono.email)}</span>` : '<span class="fraco">sem dono</span>'}</td>
        <td>${pillEv(e)}</td><td>${e.respostas}</td>
        <td class="adm-acoes">${e.removido ? '' : e.ativo
          ? `<button class="btn" data-recolher="${esc(e.id)}">Despublicar</button>`
          : `<button class="btn ouro" data-publicar="${esc(e.id)}">Publicar</button>`}
          <button class="btn" data-dono="${esc(e.id)}">Trocar dono</button>
          <a class="btn" href="convite.html?e=${encodeURIComponent(e.id)}" target="_blank" rel="noopener">Convite</a></td></tr>`).join('') || '<tr><td colspan="6">Nenhum evento.</td></tr>'}
      </tbody></table></div>`;
  }
  function tabUsuarios() {
    const ls = S.usuarios.filter((u) => filtro(`${u.nome} ${u.email}`));
    return `<div class="adm-rolar"><table class="adm-tabela"><thead><tr><th>Conta</th><th>Criada</th><th>Último acesso</th><th>Eventos</th><th>Pago</th><th>Papel</th><th></th></tr></thead><tbody>
      ${ls.map((u) => `<tr><td><strong>${esc(u.nome)}</strong><br><span class="fraco">${esc(u.email)}</span>${u.bloqueado ? ' <span class="pill nao">bloqueada</span>' : ''}</td>
        <td>${esc(dataBR(u.criado_em))}</td><td>${esc(dataBR(u.ultimo_acesso))}</td>
        <td>${u.eventos}${u.ativos ? ` <span class="fraco">(${u.ativos} publ.)</span>` : ''}</td><td>${brl(u.pago_centavos)}</td>
        <td>${u.papel === 'admin' ? '<span class="pill ok">admin</span>' : 'cliente'}</td>
        <td class="adm-acoes"><button class="btn" data-bloquear="${esc(u.id)}" data-v="${u.bloqueado ? '0' : '1'}">${u.bloqueado ? 'Desbloquear' : 'Bloquear'}</button>
          <button class="btn" data-papel="${esc(u.id)}" data-v="${u.papel === 'admin' ? 'cliente' : 'admin'}">${u.papel === 'admin' ? 'Tirar admin' : 'Tornar admin'}</button>
          <button class="btn" data-senha="${esc(u.id)}">Nova senha</button></td></tr>`).join('') || '<tr><td colspan="7">Nenhuma conta.</td></tr>'}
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
    if (d.aba) { S.aba = d.aba; S.busca = ''; render(); return; }
    if (d.publicar) acao(() => put(`/admin/eventos/${encodeURIComponent(d.publicar)}`, { ativo: true }), 'Evento publicado.');
    if (d.recolher && confirm('Despublicar este evento? O convite deixa de abrir para os convidados.')) acao(() => put(`/admin/eventos/${encodeURIComponent(d.recolher)}`, { ativo: false }), 'Evento voltou para rascunho.');
    if (d.recusar && confirm('Marcar este aviso de PIX como não recebido? O evento continua em rascunho.')) acao(() => put(`/admin/pagamentos/${encodeURIComponent(d.recusar)}`, { status: 'recusado' }), 'Aviso marcado como não recebido.');
    if (d.dono) {
      const email = prompt('E-mail da conta que passa a ser dona deste evento (vazio = sem dono):');
      if (email !== null) acao(() => put(`/admin/eventos/${encodeURIComponent(d.dono)}`, { dono_email: email }), 'Dono atualizado.');
    }
    if (d.bloquear) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.bloquear)}`, { bloqueado: d.v === '1' }), d.v === '1' ? 'Conta bloqueada.' : 'Conta desbloqueada.');
    if (d.papel) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.papel)}`, { papel: d.v }), 'Papel atualizado.');
    if (d.senha) {
      const s = prompt('Nova senha para esta conta (mínimo 8 caracteres). Passe para a pessoa por um canal seguro.');
      if (s) acao(() => put(`/admin/usuarios/${encodeURIComponent(d.senha)}`, { senha: s }), 'Senha trocada. As sessões abertas dessa conta foram encerradas.');
    }
  });
  carregar();
})();
