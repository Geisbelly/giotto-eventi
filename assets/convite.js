// Página do convite (convite.html). Fica num arquivo à parte para a regra de segurança (CSP) proibir código embutido.
(() => {
  const API = ((window.LEP_CONFIG || {}).apiUrl || '').replace(/\/+$/, '');
  // Quem organiza (logado no site) vê o próprio convite mesmo em rascunho; o convidado não manda nada.
  const DONO = (() => { try { return JSON.parse(localStorage.getItem('lep.chave') || '""') || ''; } catch { return ''; } })();
  const qs = new URLSearchParams(location.search);
  const evId = (qs.get('e') || '').trim();
  const convId = (qs.get('c') || '').trim();
  const nomeUrl = (qs.get('p') || '').trim().slice(0, 80);
  const app = document.getElementById('app');
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const ESTILOS = ['ouro', 'rosa', 'azul', 'verde', 'lilas', 'sol', 'personalizada'];
  /* Cor livre do convite (convite.estilo = 'personalizada', convite.cor = '#rrggbb'): a partir de uma cor só, monta
     os tons do convite. O tom escuro (títulos) e o do botão (texto branco) escurecem até ter contraste de leitura. */
  function paletaCor(hex) {
    let h = String(hex || '').trim().replace(/^#/, '').toLowerCase();
    if (/^[0-9a-f]{3}$/.test(h)) h = h.replace(/./g, '$&$&');
    if (!/^[0-9a-f]{6}$/.test(h)) return null;
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    const mix = (c, alvo, t) => c.map((x) => Math.round(x + (alvo - x) * t));
    const hx = (c) => '#' + c.map((x) => x.toString(16).padStart(2, '0')).join('');
    const lum = (c) => { const l = c.map((x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]; };
    const contraste = (c) => 1.05 / (lum(c) + .05);
    const escurecer = (c, min, t0) => { let t = t0; while (t < .92 && contraste(mix(c, 0, t)) < min) t += .04; return mix(c, 0, t); };
    return { '--cor': hx(rgb), '--cor-escura': hx(escurecer(rgb, 5.5, .22)), '--cor-botao': hx(escurecer(rgb, 4.6, .06)),
      '--cor-fundo': hx(mix(rgb, 255, .86)), '--bg': hx(mix(rgb, 255, .92)) };
  }
  function aplicarCor(cv) {
    const p = cv.estilo === 'personalizada' ? paletaCor(cv.cor) : null;
    ['--cor', '--cor-escura', '--cor-botao', '--cor-fundo', '--bg'].forEach((k) => (p ? document.body.style.setProperty(k, p[k]) : document.body.style.removeProperty(k)));
  }
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const urlOk = (u) => /^https?:\/\//i.test(String(u || ''));
  const dataLocal = (iso) => { const [a, m, d] = String(iso).split('-').map(Number); return new Date(a, m - 1, d); };
  const hora = (h) => (h ? String(h).replace(':', 'h').replace(/h00$/, 'h') : '');
  const lsKey = `lep.rsvp.${evId}`;
  const lsGet = () => { try { return JSON.parse(localStorage.getItem(lsKey) || 'null'); } catch { return null; } };
  const lsSet = (v) => { try { localStorage.setItem(lsKey, JSON.stringify(v)); } catch { /* sem armazenamento */ } };
  // O id da resposta é o que permite mudá-la depois: sorteio criptográfico, 12 letras/números (~62 bits).
  const idAleatorio = () => {
    const a = new Uint8Array(12);
    try { crypto.getRandomValues(a); } catch { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
    return [...a].map((x) => (x % 36).toString(36)).join('');
  };
  const estrela = '<svg class="enfeite" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path d="M32 8l6.5 14.2 15.5 1.6-11.6 10.4 3.3 15.3L32 41.7l-13.7 7.8 3.3-15.3L10 23.8l15.5-1.6z"/><circle cx="52" cy="10" r="2.2" fill="currentColor" stroke="none"/><circle cx="10" cy="50" r="1.8" fill="currentColor" stroke="none"/><circle cx="56" cy="46" r="1.4" fill="currentColor" stroke="none"/></svg>';

  let reservas = [];
  // O convite público não traz os ids das respostas, só uma impressão digital de cada uma (ref). Aqui o
  // aparelho reconhece a própria reserva calculando a ref dos ids que ele conhece; as dos outros ficam com
  // um id de mentira que nunca bate com um id de verdade.
  const refsConhecidas = {};
  async function refDe(id) {
    if (!id) return null;
    if (refsConhecidas[id]) return refsConhecidas[id];
    try {
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`resposta:${id}`)));
      refsConhecidas[id] = [...h].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
    } catch { return null; }
    return refsConhecidas[id];
  }
  async function lerReservas(lista, idsMeus) {
    const meus = {};
    for (const id of idsMeus.filter(Boolean)) { const r = await refDe(id); if (r) meus[r] = id; }
    return (Array.isArray(lista) ? lista : []).filter((x) => x && x.presente)
      .map((x) => ({ id: x.id || meus[x.ref] || `outro:${x.ref || ''}`, presente: x.presente }));
  }
  const idsMeus = () => [(lsGet() || {}).id, convId ? `${evId}-${convId}` : null];
  // Partes do convite podem morar dentro de shadow roots (modelo HTML próprio): procura em todas.
  const RAIZES = [document];
  const $id = (id) => { for (const r of RAIZES) { const e = r.getElementById(id); if (e) return e; } return null; };
  const ARAGUAINA = 3; // Palmas: UTC-3, sem horário de verão
  function quandoUtc(ev) {
    if (!ev.data) return null;
    const [a, m, d] = ev.data.split('-').map(Number);
    const hm = (h) => { const x = /^(\d{1,2}):(\d{2})/.exec(h || ''); return x ? [Number(x[1]), Number(x[2])] : null; };
    const ini = hm(ev.hora_inicio), fim = hm(ev.hora_fim);
    if (!ini) return { diaInteiro: true, ini: `${ev.data.replace(/-/g, '')}`, fim: (() => { const t = new Date(Date.UTC(a, m - 1, d + 1)); return t.toISOString().slice(0, 10).replace(/-/g, ''); })() };
    const t0 = new Date(Date.UTC(a, m - 1, d, ini[0] + ARAGUAINA, ini[1]));
    let t1 = fim ? new Date(Date.UTC(a, m - 1, d, fim[0] + ARAGUAINA, fim[1])) : new Date(t0.getTime() + 4 * 3600e3);
    if (t1 <= t0) t1 = new Date(t1.getTime() + 24 * 3600e3);
    const f = (t) => t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    return { ini: f(t0), fim: f(t1) };
  }
  function agendaHtml(ev, titulo, local) {
    const q = quandoUtc(ev);
    if (!q) return '';
    const det = `Convite: ${location.href}`;
    const g = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(titulo)}&dates=${q.ini}/${q.fim}&details=${encodeURIComponent(det)}&location=${encodeURIComponent(local)}`;
    return `<div class="agenda"><a href="${esc(g)}" target="_blank" rel="noopener">Salvar no Google Agenda</a><button type="button" id="ics">Salvar na agenda do celular</button></div>`;
  }
  function baixarIcs(ev, titulo, local) {
    const q = quandoUtc(ev);
    const e = (t) => String(t).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
    const dt = q.diaInteiro ? [`DTSTART;VALUE=DATE:${q.ini}`, `DTEND;VALUE=DATE:${q.fim}`] : [`DTSTART:${q.ini}`, `DTEND:${q.fim}`];
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Giotto Eventi//Convite//PT', 'BEGIN:VEVENT', `UID:${evId}@eventos-palmas`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`, ...dt, `SUMMARY:${e(titulo)}`, local ? `LOCATION:${e(local)}` : null,
      `DESCRIPTION:${e('Convite: ' + location.href)}`, 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${e(titulo)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = 'convite.ics'; document.body.appendChild(a); a.click(); a.remove();
  }
  // Dica de presente: um item por linha (ou separados por " - "); linha que termina em ":" vira subtítulo.
  function dicaHtml(t) {
    const partes = String(t || '').split('\n').flatMap((l) => l.split(/\s+[-–•]\s+/))
      .map((x) => x.replace(/^\s*[-–•*]\s*/, '').trim()).filter(Boolean);
    if (!partes.length) return '';
    let html = '', itens = [];
    const fecha = () => { if (itens.length) html += `<ul class="dica">${itens.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`; itens = []; };
    for (const x of partes) {
      if (/:$/.test(x)) { fecha(); html += `<p class="dica-tit">${esc(x.replace(/:$/, ''))}</p>`; } else itens.push(x);
    }
    fecha();
    return html;
  }
  // Conteúdo da página de presentes: dica (uma por linha, com subtítulos) e a lista para reservar.
  function presentesHtml(ev, minha) {
    const cv = ev.convite || {};
    const lista = (ev.presentes || []).filter((g) => g && g.nome);
    if (!String(cv.presente_dica || '').trim() && !lista.length) return '';
    const dica = String(cv.presente_dica || '').trim() ? conteudoPagina({ formato: 'lista', texto: String(cv.presente_dica).split('\n').flatMap((l) => l.split(/\s+[-–•]\s+/)).join('\n') }) : '';
    const reg = lsGet();
    const ja = respondeu();
    const naoVai = ja && reg.resposta === 'nao';
    const pode = !(CTX && CTX.encerrado) && !naoVai;
    const tenho = lista.some((g) => reservas.some((x) => x.presente === g.id && x.id === minha));
    return `${dica}
      ${lista.length ? `<h2 class="pg-sub">${dica ? 'Lista para reservar' : 'Escolha um presente'}</h2>
      <ul class="pg-presentes">${lista.map((g) => {
        const r = reservas.find((x) => x.presente === g.id);
        const meu = minha && r && r.id === minha;
        const escolhido = !ja && !r && reg && reg.presente === g.id;
        const acao = escolhido && pode ? `<span class="pr-acoes"><small class="pr-meu">Escolhido</small><button type="button" class="pr-btn sec" data-desmarcar="${esc(g.id)}" aria-label="Desmarcar ${esc(g.nome)}">Desmarcar</button></span>`
          : !pode ? `<small>${meu ? 'Você reservou' : r ? 'Já reservado' : 'Disponível'}</small>`
          : meu ? `<span class="pr-acoes"><small class="pr-meu">Você reservou</small><button type="button" class="pr-btn sec" data-desistir="${esc(g.id)}" aria-label="Desmarcar ${esc(g.nome)}">Desmarcar</button></span>`
            : r ? '<small>Já reservado</small>'
              : `<button type="button" class="pr-btn" data-reservar="${esc(g.id)}">${tenho ? 'Trocar por este' : 'Reservar'}</button>`;
        return `<li class="${r && !meu ? 'reservado' : ''} ${meu || escolhido ? 'meu' : ''}"><span class="pr-nome">${urlOk(g.link) ? `<a href="${esc(g.link)}" target="_blank" rel="noopener">${esc(g.nome)}</a>` : esc(g.nome)}</span>${acao}</li>`;
      }).join('')}</ul>
      <p class="pg-nota" data-pr-msg role="status">${naoVai ? 'Para reservar um presente, mude sua resposta para “Vou sim” ou “Talvez”.'
        : CTX && CTX.encerrado ? '' : ja ? 'Toque em Reservar para separar um presente para você. Cada presente fica com uma pessoa só.'
          : (() => { const e = reg && reg.presente && lista.find((g) => g.id === reg.presente && !reservas.some((x) => x.presente === g.id)); return e ? `Você escolheu “${esc(e.nome)}”. Falta confirmar sua presença para garantir o presente.` : 'Toque em Reservar: depois é só confirmar sua presença para garantir o presente.'; })()}</p>
      ${ja ? '' : '<a class="volta-fim pg-cta" href="#rsvp" data-ir-confirmar>Confirmar presença</a>'}` : ''}`;
  }

  // Link do Google Maps que passa pela rota desenhada: parte de onde a pessoa está, vai até o início da rota
  // e segue por alguns pontos dela até o local (o Google aceita até 9 paradas no link).
  function linkRota(dest, rota) {
    const ll = (p) => `${p[0]},${p[1]}`;
    let via = [];
    if (rota.length) {
      const n = Math.min(9, rota.length);
      via = Array.from({ length: n }, (_, i) => rota[Math.round((i * (rota.length - 1)) / Math.max(1, n - 1))]);
      const ult = via[via.length - 1];
      if (Math.abs(ult[0] - dest.lat) < 3e-4 && Math.abs(ult[1] - dest.lng) < 3e-4) via.pop();
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving${via.length ? `&waypoints=${encodeURIComponent(via.map(ll).join('|'))}` : ''}`;
  }
  function rotaHtml(cv, dest, rota) {
    const temRota = rota.length > 1;
    const waze = `https://waze.com/ul?ll=${dest.lat},${dest.lng}&navigate=yes`;
    const gm = `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving`;
    return `<div class="rota">
      <div id="mapa" class="mapa" role="img" aria-label="Mapa com o local da festa${temRota ? ' e o caminho indicado' : ''}"></div>
      ${temRota ? `<p class="rota-leg"><span class="tr"></span>Caminho indicado por quem convida${cv.rota_partida ? `, a partir de: ${esc(cv.rota_partida)}` : ''}</p>` : ''}
      ${cv.rota_instrucoes ? `<p class="rota-txt">${esc(cv.rota_instrucoes)}</p>` : ''}
      <div class="gps">
        ${temRota ? `<a class="gps-principal" href="${esc(linkRota(dest, rota))}" target="_blank" rel="noopener">Ir pelo caminho indicado (Google Maps)</a>` : ''}
        <a class="${temRota ? '' : 'gps-principal'}" href="${esc(gm)}" target="_blank" rel="noopener">${temRota ? 'Rota do GPS' : 'Abrir no Google Maps'}</a>
        <a href="${esc(waze)}" target="_blank" rel="noopener">Abrir no Waze</a>
      </div>
      ${temRota ? '<p class="nota">“Ir pelo caminho indicado” faz o GPS passar pelos pontos da rota desenhada. “Rota do GPS” deixa o aplicativo escolher o caminho.</p>' : ''}
    </div>`;
  }
  function mapaConvite(dest, rota) {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
    js.onerror = () => { const m = $id('mapa'); if (m) m.remove(); };
    const raizMapa = $id('mapa') && $id('mapa').getRootNode();
    if (raizMapa && raizMapa !== document) raizMapa.appendChild(css.cloneNode());
    js.onload = () => {
      const el = $id('mapa'); if (!el) return;
      const cor = getComputedStyle(el).getPropertyValue('--cor').trim() || '#b4781f';
      const map = L.map(el, { scrollWheelZoom: false, dragging: !L.Browser.mobile, tap: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
      if (rota.length > 1) {
        L.polyline(rota, { color: cor, weight: 5, opacity: .9, dashArray: '8 8' }).addTo(map);
        L.circleMarker(rota[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#2f6fd6', fillOpacity: 1 }).bindTooltip('Início do caminho').addTo(map);
      }
      L.circleMarker([dest.lat, dest.lng], { radius: 10, color: '#fff', weight: 3, fillColor: '#c62828', fillOpacity: 1 }).bindTooltip('Local da festa', { permanent: true, direction: 'top', offset: [0, -8] }).addTo(map);
      const todos = [...rota, [dest.lat, dest.lng]];
      if (todos.length > 1) map.fitBounds(todos, { padding: [24, 24], maxZoom: 16 }); else map.setView([dest.lat, dest.lng], 15);
    };
    document.head.appendChild(js);
  }


  /* ---- Modelo HTML feito pelo organizador ----
     Os campos {{titulo}}, {{data}}... viram texto; {{confirmacao}}, {{mapa}} e {{agenda}}; {{presentes}}, {{avisos}} e {{paginas}} viram botões das páginas
     viram blocos prontos. Scripts e eventos são removidos: o HTML só define a aparência. */
  function limparModelo(doc) {
    doc.querySelectorAll('script,iframe,frame,frameset,object,embed,applet,base,meta,form,portal,noscript,template').forEach((e) => e.remove());
    doc.querySelectorAll('link').forEach((l) => {
      if (!(String(l.rel).toLowerCase() === 'stylesheet' && /^https:\/\/fonts\.googleapis\.com\//.test(l.getAttribute('href') || ''))) l.remove();
    });
    doc.querySelectorAll('set,animate').forEach((e) => { if (/href/i.test(e.getAttribute('attributeName') || '')) e.remove(); });
    const URLS = ['href', 'src', 'xlink:href', 'action', 'formaction', 'srcset', 'poster', 'background', 'data', 'ping'];
    doc.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((a) => {
        const n = a.name.toLowerCase();
        if (n.startsWith('on')) { el.removeAttribute(a.name); return; }
        if (URLS.includes(n)) {
          const v = a.value.replace(/[\s\u0000-\u001f]+/g, '').toLowerCase();
          const imagem = n === 'src' && el.tagName.toLowerCase() === 'img' && v.startsWith('data:image/');
          if (/^(javascript|vbscript):/.test(v) || (v.startsWith('data:') && !imagem)) el.removeAttribute(a.name);
        }
      });
      if (el.tagName.toLowerCase() === 'a' && el.getAttribute('target') === '_blank') el.setAttribute('rel', 'noopener');
    });
  }
  let CSS_BLOCO = '';
  function cssDosBlocos() {
    if (CSS_BLOCO) return CSS_BLOCO;
    const base = $id('base-css') ? $id('base-css').textContent : '';
    const raiz = (base.match(/:root\s*\{([^}]*)\}/) || [])[1] || '';
    const pad = {};
    raiz.replace(/(--[a-z-]+)\s*:\s*([^;]+);/g, (_, k, v) => { pad[k] = v.trim(); return ''; });
    // Cor do texto e fontes ficam sem padrão de propósito: herdam do modelo.
    ['--tinta', '--texto', '--titulo', '--bg', '--papel'].forEach((k) => delete pad[k]);
    CSS_BLOCO = ':host { display: block; } * { box-sizing: border-box; }\n'
      + base.replace(/:root\s*\{[^}]*\}/, '').replace(/body\[data-estilo[^}]*\}/g, '')
        .replace(/var\((--[a-z-]+)\)/g, (m, k) => (pad[k] ? `var(${k}, ${pad[k]})` : m))
      // No modelo próprio, quem desenha divisórias e margens é o modelo.
      + '\n.rsvp { border-top: 0; padding: 8px 0 0; } .presentes { border-top: 0; margin-top: 28px; } .agenda { margin-top: 22px; } .rota { margin-top: 18px; } .btn-avisos { margin: 18px 0 8px; } .contagem { margin: 14px auto 0; }';
    return CSS_BLOCO;
  }
  // Some com a linha cujos campos ficaram todos vazios ("Confirme até {{prazo}}" sem prazo) e com o que ficar oco.
  function tirarVazios(doc) {
    const BLOCO = 'p,li,h1,h2,h3,h4,h5,h6,small,figcaption,dt,dd,td,th,blockquote,a,button,strong,b,em,i,span,label';
    const textos = []; const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) if (/[\uE000\uE001]/.test(w.currentNode.nodeValue)) textos.push(w.currentNode);
    const remover = new Set();
    textos.forEach((t) => {
      if (!t.nodeValue.includes('\uE000')) return;
      let el = t.parentElement;
      // Sobe enquanto o elemento só tem campos vazios; para no primeiro que tem campo preenchido.
      while (el && el !== doc.body && el.matches(BLOCO) && !el.textContent.includes('\uE001')) {
        const pai = el.parentElement;
        if (!pai || pai === doc.body || !pai.matches(BLOCO) || pai.textContent.includes('\uE001')) break;
        el = pai;
      }
      if (el && el !== doc.body && !el.textContent.includes('\uE001') && !el.querySelector('img,svg,video,iframe,[data-convite]')) remover.add(el);
    });
    remover.forEach((el) => {
      let pai = el.parentElement; el.remove();
      while (pai && pai !== doc.body && !pai.textContent.replace(/[\uE000\uE001\s]/g, '') && !pai.querySelector('img,svg,video,iframe,[data-convite]') && !pai.className.match(/sol|faixa|deco/)) {
        const p2 = pai.parentElement; pai.remove(); pai = p2;
      }
    });
    const tw = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    while (tw.nextNode()) tw.currentNode.nodeValue = tw.currentNode.nodeValue.replace(/[\uE000\uE001]/g, '');
    doc.querySelectorAll('*').forEach((el) => [...el.attributes].forEach((a) => { if (/[\uE000\uE001]/.test(a.value)) el.setAttribute(a.name, a.value.replace(/[\uE000\uE001]/g, '')); }));
    doc.querySelectorAll('title').forEach((t) => { t.textContent = t.textContent.replace(/[\uE000\uE001]/g, ''); });
  }
  function renderProprio(ev, vals, x) {
    let html = String(ev.convite.modelo_html);
    const blocos = { confirmacao: 'rsvp', mapa: 'mapa', agenda: 'agenda', presentes: 'presentes', avisos: 'avisos', paginas: 'paginas', botao_confirmar: 'cta' };
    html = html.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
      k = k.toLowerCase();
      if (blocos[k]) return `<div data-convite="${blocos[k]}"></div>`;
      // A contagem pode estar dentro de um <p>: vai num <span> para o navegador não quebrar o parágrafo.
      if (k === 'faltam' || k === 'contagem') return vals.faltam ? '<span data-convite="contagem"></span>' : '\uE000';
      if (!(k in vals)) return m;
      // Marcadores invisíveis: \uE000 = campo vazio, \uE001 = campo preenchido. Saem antes de mostrar.
      return String(vals[k]).trim() ? '\uE001' + esc(vals[k]) : '\uE000';
    });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    limparModelo(doc);
    tirarVazios(doc);
    if (!doc.querySelector('[data-convite="rsvp"]')) { const r = doc.createElement('div'); r.dataset.convite = 'rsvp'; doc.body.appendChild(r); }
    // Sem lugar marcado no modelo, o botão de confirmar e os avisos entram logo depois da contagem (ou do título).
    const depois = (el, novo) => el.parentNode.insertBefore(novo, el.nextSibling);
    const bloco = (k) => { const d = doc.createElement('div'); d.dataset.convite = k; return d; };
    const ancora = () => { const c = doc.querySelector('[data-convite="contagem"]'); return (c && (c.closest('p,div:not([data-convite])') || c)) || doc.querySelector('h1'); };
    let ultimo = ancora();
    if (!doc.querySelector('[data-convite="cta"]') && x.ctaOk) {
      const c = bloco('cta');
      if (ultimo && ultimo.parentNode) { depois(ultimo, c); ultimo = c; } else { const r = doc.querySelector('[data-convite="rsvp"]'); r.parentNode.insertBefore(c, r); }
    }
    const antesRsvp = (el) => { const r = doc.querySelector('[data-convite="rsvp"]'); r.parentNode.insertBefore(el, r); };
    const pgs = paginasDe(ev);
    const presNoModelo = !!doc.querySelector('[data-convite="presentes"]');
    const avisoNoModelo = doc.querySelector('[data-convite="avisos"]');
    if (avisoNoModelo) ultimo = avisoNoModelo;
    else if (pgs.some((p) => p.aviso)) { const a = bloco('avisos'); if (ultimo && ultimo.parentNode) { depois(ultimo, a); ultimo = a; } else antesRsvp(a); }
    if (!doc.querySelector('[data-convite="paginas"]') && pgs.some((p) => !p.aviso && !(presNoModelo && p.presentes))) {
      const a = bloco('paginas'); if (ultimo && ultimo.parentNode) depois(ultimo, a); else antesRsvp(a);
    }
    cssDosBlocos();
    document.getElementById('base-css').remove();
    doc.head.querySelectorAll('style,link').forEach((e) => document.head.appendChild(e));
    document.body.removeAttribute('data-estilo');
    ['class', 'style'].forEach((a) => { if (doc.body.hasAttribute(a)) document.body.setAttribute(a, doc.body.getAttribute(a)); });
    document.body.replaceChildren(...doc.body.childNodes);
    const conteudo = {
      rsvp: () => '<section class="rsvp" id="rsvp" aria-labelledby="rsvp-tit"></section>',
      mapa: () => (x.dest ? rotaHtml(x.cv, x.dest, x.rota) : ''),
      agenda: () => agendaHtml(ev, vals.titulo, x.ondeTxt),
      presentes: () => presentesBotao(ev),
      avisos: () => avisosBotao(ev),
      paginas: () => paginasBotoes(ev, false, presNoModelo),
      cta: () => ctaHtml(x.prazoTxt, !x.ctaOk),
      contagem: () => contagemHtml(),
    };
    document.querySelectorAll('[data-convite]').forEach((el) => {
      const f = conteudo[el.dataset.convite];
      if (!f || el.shadowRoot) return;
      const sr = el.attachShadow({ mode: 'open' });
      sr.innerHTML = `<style>${CSS_BLOCO}</style>${f()}`;
      RAIZES.push(sr);
    });
  }
  function faixaRascunho() {
    const f = document.createElement('div');
    f.setAttribute('role', 'status');
    f.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:8px 16px;text-align:center;font:600 14px/1.4 system-ui,sans-serif;background:#8a5a12;color:#fff';
    f.textContent = 'Rascunho: só você vê este convite. Ele é publicado para os convidados depois do pagamento.';
    document.body.appendChild(f);
  }
  function erro(msg) { app.innerHTML = `<p class="erro-total">${esc(msg)}</p>`; }
  // Convite ainda em rascunho: um envelope lacrado e uma explicação, em vez de uma mensagem de erro.
  function fechado() {
    app.innerHTML = `<div class="fechado" role="status">
      <div class="fech-env" aria-hidden="true">
        <svg viewBox="0 0 220 150" fill="none" stroke="#d9bf8c" stroke-width="1.5"><path d="M1 1l109 78L219 1"/><path d="M1 149l82-62M219 149l-82-62"/></svg>
        <span class="fech-selo"><svg viewBox="0 0 24 24" fill="none" stroke="#fbf1de" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg></span>
      </div>
      <h1>Este convite ainda está sendo preparado</h1>
      <p>Quem te convidou ainda não terminou. Guarde este link: quando o convite for publicado, ele abre aqui mesmo, com data, local e confirmação de presença.</p>
      <button type="button" class="fech-btn">Tentar de novo</button>
      <p class="fech-rodape">Convites feitos com <a href="./#inicio">Giotto Eventi</a></p>
    </div>`;
    app.querySelector('.fech-btn').addEventListener('click', () => location.reload());
  }

  // Contagem regressiva: conta até o começo da festa e se atualiza sozinha (não fica parada no número do dia em que abriu).
  let ALVO = null;
  function alvoFesta(ev) {
    if (!ev.data) return null;
    const d = dataLocal(ev.data);
    const [h, m] = String(ev.hora_inicio || '').split(':').map(Number);
    if (isFinite(h)) d.setHours(h, isFinite(m) ? m : 0, 0, 0);
    return { quando: d, temHora: isFinite(h) };
  }
  const contagemHtml = () => '<div class="contagem" data-contagem role="timer" aria-live="off"></div>';
  const todos = (sel) => RAIZES.flatMap((r) => [...r.querySelectorAll(sel)]);
  function pintarContagem() {
    const els = todos('[data-contagem]');
    if (!els.length || !ALVO) return;
    const agora = new Date();
    const hoje = new Date(agora); hoje.setHours(0, 0, 0, 0);
    const dia = new Date(ALVO.quando); dia.setHours(0, 0, 0, 0);
    const ms = ALVO.quando - agora;
    let html = '';
    if (dia < hoje) html = '';
    else if (dia.getTime() === hoje.getTime()) {
      html = ms > 0 && ALVO.temHora
        ? `<p class="ct-tit">É hoje!</p><div class="ct-caixas">${caixa(Math.floor(ms / 36e5), 'horas', 'hora')}${caixa(Math.floor(ms / 6e4) % 60, 'min', 'min')}</div>`
        : '<span class="ct-hoje">É hoje! A festa já está acontecendo.</span>';
    } else {
      const dias = Math.floor(ms / 864e5);
      html = `<p class="ct-tit">Faltam</p><div class="ct-caixas">${caixa(Math.max(0, dias), 'dias', 'dia')}${caixa(Math.floor(ms / 36e5) % 24, 'horas', 'hora')}${caixa(Math.floor(ms / 6e4) % 60, 'min', 'min')}</div>`;
    }
    els.forEach((el) => { if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; el.hidden = !html; } });
  }
  const caixa = (n, varios, um) => `<span class="cx"><b>${n}</b><small>${n === 1 ? um : varios}</small></span>`;
  function ligarContagem(ev) {
    ALVO = alvoFesta(ev);
    pintarContagem();
    setInterval(pintarContagem, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) pintarContagem(); });
  }

  // Botão "Confirmar presença" no começo do convite e barra fixa embaixo enquanto a confirmação não aparece na tela.
  const respondeu = () => { const r = lsGet(); return !!(r && r.enviado); };
  function ctaHtml(prazoTxt, encerrado) {
    if (encerrado) return '';
    return `<div class="cta"><a class="btn-confirmar" href="#rsvp" data-ir-rsvp>Confirmar presença</a>
      ${prazoTxt ? `<p class="cta-nota">Responda até ${esc(prazoTxt)}. Leva menos de 1 minuto.</p>` : '<p class="cta-nota">Leva menos de 1 minuto.</p>'}</div>`;
  }
  function irRsvp(e) {
    e.preventDefault();
    const alvo = $id('rsvp');
    const host = alvo && alvo.getRootNode() !== document ? alvo.getRootNode().host : alvo;
    if (!host) return;
    host.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    setTimeout(() => { const b = todos('[data-resp]')[0] || todos('#mudar')[0]; if (b) b.focus({ preventScroll: true }); }, 500);
  }
  function atualizarCta() {
    const ja = respondeu();
    todos('[data-ir-rsvp]').forEach((a) => {
      a.onclick = irRsvp;
      if (a.closest('.barra-rsvp')) return;
      a.textContent = ja ? 'Ver minha resposta' : 'Confirmar presença';
      a.classList.toggle('feito-ja', ja);
    });
    todos('.cta-nota').forEach((p) => { p.hidden = ja; });
    mostrarBarra();
  }
  let visRsvp = false, visCta = true, barra = null;
  function mostrarBarra() {
    if (!barra) return;
    const on = !respondeu() && !visRsvp && !visCta && window.scrollY > 200;
    barra.classList.toggle('on', on);
    barra.setAttribute('aria-hidden', String(!on));
    barra.querySelector('a').tabIndex = on ? 0 : -1;
  }
  function ligarBarra(encerrado, prazoTxt) {
    if (encerrado || !$id('rsvp')) return;
    barra = document.createElement('div');
    barra.className = 'barra-rsvp';
    barra.innerHTML = `<a href="#rsvp" data-ir-rsvp>Confirmar presença</a>${prazoTxt ? `<small>Responda até ${esc(prazoTxt)}</small>` : ''}`;
    document.body.appendChild(barra);
    document.body.classList.add('com-barra');
    const host = (el) => (el.getRootNode() !== document ? el.getRootNode().host : el);
    if ('IntersectionObserver' in window) {
      const rs = $id('rsvp');
      new IntersectionObserver(([en]) => { visRsvp = en.isIntersecting; mostrarBarra(); }).observe(host(rs));
      const cta = todos('.cta [data-ir-rsvp]')[0];
      if (cta) new IntersectionObserver(([en]) => { visCta = en.isIntersecting; mostrarBarra(); }).observe(host(cta));
      else visCta = false;
    } else visCta = false;
    window.addEventListener('scroll', mostrarBarra, { passive: true });
    atualizarCta();
  }

  // Páginas do convite: avisos e as páginas que quem convida criar (programação, cardápio, traje…).
  // Cada uma tem endereço próprio (#rota), herda a aparência do convite e pode ter HTML próprio.
  const linhasDe = (t) => String(t || '').split('\n').map((x) => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
  const avisosDe = (cv) => linhasDe(cv && cv.avisos);
  const avisosTit = (cv) => String((cv && cv.avisos_titulo) || '').trim() || 'Avisos importantes';
  const slugDe = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  const RESERVADAS = new Set(['rsvp', 'presentes', 'mapa', 'app']);
  let EV = null, CTX = null;
  const FORMATOS = ['numerada', 'lista', 'texto'];
  function paginasDe(ev) {
    const cv = (ev && ev.convite) || {};
    const usadas = new Set();
    const rotaUnica = (base) => { let r = base, n = 2; while (usadas.has(r) || RESERVADAS.has(r)) r = `${base}-${n++}`; usadas.add(r); return r; };
    const ls = [];
    const av = avisosDe(cv).filter((x) => !(/:$/.test(x) && x.length <= 80));
    if (avisosDe(cv).length) {
      ls.push({ id: 'avisos', rota: rotaUnica('avisos'), titulo: avisosTit(cv), texto: cv.avisos, formato: 'numerada', aviso: true,
        modelo: cv.avisos_modelo_html || '', resumo: `${av.length === 1 ? '1 aviso' : `${av.length} avisos`} de quem convida. Toque para ler.` });
    }
    const lista = ((ev && ev.presentes) || []).filter((g) => g && g.nome);
    if (String(cv.presente_dica || '').trim() || lista.length) {
      ls.push({ id: 'presentes', rota: 'presentes', titulo: String(cv.presente_titulo || '').trim() || 'Sugestão de presente', presentes: true,
        modelo: cv.presentes_modelo_html || '', resumo: lista.length ? 'Ideias e lista de presentes para reservar.' : 'Ideias de presente. Toque para ver.' });
    }
    for (const p of Array.isArray(cv.paginas) ? cv.paginas : []) {
      if (!p || !String(p.titulo || '').trim() || !String(p.texto || '').trim()) continue;
      ls.push({ id: p.id, rota: rotaUnica(slugDe(p.titulo) || `pagina-${p.id}`), titulo: String(p.titulo).trim(), texto: p.texto,
        formato: FORMATOS.includes(p.formato) ? p.formato : 'lista', modelo: p.modelo_html || '', resumo: String(p.resumo || '').trim() || 'Toque para abrir.' });
    }
    return ls;
  }
  const icAviso = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9.5 17h-19z"/><path d="M12 10v4M12 17.5v.01"/></svg>';
  const icPagina = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>';
  const icPresente = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h18v4H3zM5 13v8h14v-8M12 9v12"/><path d="M12 9c-1.5-4-6-4.5-6-1.5C6 9 12 9 12 9zM12 9c1.5-4 6-4.5 6-1.5C18 9 12 9 12 9z"/></svg>';
  const paginaBotao = (pg) => `<a class="btn-avisos ${pg.aviso ? '' : 'btn-pagina'}" href="#${pg.rota}" data-pg-abrir="${pg.rota}">${pg.aviso ? icAviso : pg.presentes ? icPresente : icPagina}<span>${esc(pg.titulo)}<small>${esc(pg.resumo)}</small></span><span class="seta" aria-hidden="true">›</span></a>`;
  function avisosBotao(ev) { const pg = paginasDe(ev).find((p) => p.aviso); return pg ? paginaBotao(pg) : ''; }
  function presentesBotao(ev) { const pg = paginasDe(ev).find((p) => p.presentes); return pg ? paginaBotao(pg) : ''; }
  // comAvisos: inclui o botão de avisos; semPresentes: o modelo já tem {{presentes}} em outro lugar.
  function paginasBotoes(ev, comAvisos, semPresentes) {
    const ls = paginasDe(ev).filter((p) => (comAvisos || !p.aviso) && !(semPresentes && p.presentes));
    return ls.length ? `<div class="paginas-botoes">${ls.map(paginaBotao).join('')}</div>` : '';
  }
  // Conteúdo: uma linha por item; linha terminada em ":" vira subtítulo. No formato texto, linha em branco separa parágrafos.
  function conteudoPagina(pg) {
    if (pg.presentes) return `<div class="pg-conteudo lista" data-presentes-corpo>${presentesHtml(EV, (lsGet() || {}).id)}</div>`;
    if (pg.formato === 'texto') {
      return `<div class="pg-texto">${String(pg.texto).split(/\n\s*\n/).map((par) => par.trim()).filter(Boolean)
        .map((par) => `<p>${esc(par).replace(/\n/g, '<br>')}</p>`).join('')}</div>`;
    }
    const tag = pg.formato === 'numerada' ? 'ol' : 'ul';
    let html = '', itens = [];
    const fecha = () => { if (itens.length) html += `<${tag} class="pg-itens">${itens.map((x) => `<li>${esc(x)}</li>`).join('')}</${tag}>`; itens = []; };
    for (const x of linhasDe(pg.texto)) {
      if (/:$/.test(x) && x.length <= 80) { fecha(); html += `<h2 class="pg-sub">${esc(x.replace(/:$/, ''))}</h2>`; } else itens.push(x);
    }
    fecha();
    return `<div class="pg-conteudo ${pg.formato}">${html}</div>`;
  }
  const CSS_PAGINA = `
    :host { position: fixed; inset: 0; z-index: 1000; display: block; }
    :host([hidden]) { display: none; }
    * { box-sizing: border-box; }
    .pg { height: 100%; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; color: inherit; font-family: inherit; }
    .pg-wrap { max-width: 560px; margin: 0 auto; padding: 14px 12px calc(36px + env(safe-area-inset-bottom)); }
    .pg-topo { display: flex; padding: 2px 0 12px; }
    .voltar { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 16px 0 12px; border-radius: 999px; border: 1px solid var(--linha, #e6ddd0);
      background: var(--pg-cartao, #fff); color: var(--cor-escura, #8a5a12); font: 600 .95rem/1 inherit; font-family: inherit; text-decoration: none; }
    .voltar:focus-visible, .volta-fim:focus-visible { outline: 3px solid var(--cor, #b4781f); outline-offset: 2px; }
    .pg-cartao { background: var(--pg-cartao, #fff); border-radius: 24px; padding: 34px 20px 26px; text-align: center; box-shadow: 0 18px 44px -22px rgba(40, 30, 15, .3); border: 1px solid var(--linha, #e6ddd0); }
    .sob { margin: 0 0 8px; font-size: .78rem; letter-spacing: .1em; text-transform: uppercase; color: var(--suave, #6f665b); }
    h1 { font-family: var(--pg-titulo, inherit); color: var(--cor-escura, #8a5a12); font-size: clamp(1.65rem, 7vw, 2.2rem); line-height: 1.15; margin: 0; font-weight: 600; outline: none; overflow-wrap: anywhere; }
    .traco { width: 44px; height: 2px; border-radius: 2px; background: var(--cor, #b4781f); margin: 16px auto 24px; }
    .pg-conteudo { text-align: left; counter-reset: it; }
    .pg-sub { font-family: var(--pg-titulo, inherit); font-size: 1.15rem; font-weight: 600; color: var(--cor-escura, #8a5a12); margin: 22px 0 10px; text-align: center; }
    .pg-sub:first-child { margin-top: 0; }
    .pg-itens { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .pg-itens li { display: grid; grid-template-columns: 30px 1fr; gap: 12px; align-items: start; padding: 14px 16px; border-radius: 16px; background: var(--cor-fundo, #f7ecd9); line-height: 1.55; overflow-wrap: anywhere; }
    .numerada .pg-itens li::before { counter-increment: it; content: counter(it); width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--cor, #b4781f); color: #fff; font-weight: 700; font-size: .88rem; line-height: 1; }
    .lista .pg-itens li { grid-template-columns: 10px 1fr; }
    .lista .pg-itens li::before { content: ''; width: 10px; height: 10px; border-radius: 50%; background: var(--cor, #b4781f); margin-top: .5em; }
    .pg-presentes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .pg-presentes li { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 12px 16px; border-radius: 14px; border: 1px solid var(--linha, #e6ddd0); overflow-wrap: anywhere; }
    .pg-presentes li small { flex: none; font-size: .8rem; color: var(--suave, #6f665b); }
    .pg-presentes li.meu { border-color: var(--cor, #b4781f); background: var(--cor-fundo, #f7ecd9); }
    .pr-nome { min-width: 0; }
    .pr-acoes { display: flex; align-items: center; gap: 8px; flex: none; }
    .pr-meu { color: var(--cor-escura, #8a5a12) !important; font-weight: 700; }
    .pr-btn { flex: none; min-height: 40px; padding: 0 14px; border-radius: 999px; border: 0; background: var(--cor, #b4781f); color: #fff; font-size: .88rem; font-weight: 600; line-height: 1; font-family: inherit; cursor: pointer; }
    .pr-btn.sec { background: transparent; color: var(--cor-escura, #8a5a12); border: 1.5px solid var(--linha, #e6ddd0); }
    .pr-btn:disabled { opacity: .6; cursor: wait; }
    .pr-btn:focus-visible { outline: 3px solid var(--cor, #b4781f); outline-offset: 2px; }
    .pg-presentes li.reservado span { opacity: .55; text-decoration: line-through; }
    .pg-presentes a { color: var(--cor-escura, #8a5a12); font-weight: 600; }
    .pg-nota { margin: 12px 0 0; text-align: center; font-size: .86rem; color: var(--suave, #6f665b); }
    .pg-texto { text-align: left; line-height: 1.7; }
    .pg-conteudo:has(.pg-cta) ~ .volta-fim { background: transparent; color: var(--cor-escura, #8a5a12); border: 1.5px solid var(--linha, #e6ddd0); margin-top: 10px; }
    .pg-texto p { margin: 0 0 14px; }
    .volta-fim { display: flex; justify-content: center; align-items: center; min-height: 52px; margin-top: 26px; border-radius: 14px; background: var(--cor, #b4781f); color: #fff; font-weight: 700; text-decoration: none; }
    @media (min-width: 600px) { .pg-wrap { padding-top: 28px; } .pg-cartao { padding: 40px 36px 32px; } }
    @media print { :host { position: static; } .voltar, .volta-fim { display: none; } }`;
  // Aparência herdada do convite: fundo da página, cor do cartão e fonte do título.
  function aparenciaConvite() {
    const b = getComputedStyle(document.body);
    const h1 = document.querySelector('h1');
    let cartao = '';
    for (let el = h1 && h1.parentElement; el && el !== document.body; el = el.parentElement) {
      const c = getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) { cartao = c; break; }
    }
    return { cor: b.backgroundColor, imagem: b.backgroundImage, tamanho: b.backgroundSize, cartao: cartao || '#fff', titulo: h1 ? getComputedStyle(h1).fontFamily : '' };
  }
  // HTML próprio da página: mesmos campos do convite, mais {{titulo}} (da página), {{evento}}, {{conteudo}} e {{voltar}}.
  function paginaPropria(sr, pg, vals) {
    const html = String(pg.modelo || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
      k = k.toLowerCase();
      if (k === 'conteudo' || k === 'itens') return '<div data-convite="pg-conteudo"></div>';
      if (k === 'voltar') return '<div data-convite="pg-voltar"></div>';
      if (!(k in vals)) return m;
      return String(vals[k]).trim() ? '' + esc(vals[k]) : '';
    });
    const doc = new DOMParser().parseFromString(html, 'text/html');
    limparModelo(doc);
    tirarVazios(doc);
    doc.head.querySelectorAll('link').forEach((l) => {
      if (![...document.head.querySelectorAll('link')].some((x) => x.href === l.href)) document.head.appendChild(l);
    });
    // No HTML da página, "body" e "html" passam a valer para a caixa da página.
    const css = [...doc.querySelectorAll('style')].map((s) => { const t = s.textContent; s.remove(); return t; }).join('\n')
      .replace(/(^|[\s,}>~+(])(html|body)(?=[\s,{.:#[>~+)]|$)/g, '$1.pg-body');
    const cls = ['pg-body', doc.body.getAttribute('class') || ''].join(' ').trim();
    const est = doc.body.getAttribute('style') || '';
    // Segurança: nada do organizador volta a ser lido como HTML. O esqueleto é nosso; o CSS entra como texto
    // (textContent) e o conteúdo já limpo é movido nó a nó. Colar o CSS ou o HTML numa string deixaria passar,
    // por exemplo, "</style><img onerror=…>" escondido num <style> dentro de <svg>.
    sr.innerHTML = `<style></style><div class="pg" role="dialog" aria-modal="true"><div></div></div>`;
    sr.querySelector('style').textContent = `:host { position: fixed; inset: 0; z-index: 1000; display: block; } :host([hidden]) { display: none; }
      .pg { height: 100%; overflow-y: auto; -webkit-overflow-scrolling: touch; overscroll-behavior: contain; } .pg-body { min-height: 100%; }
      ${CSS_PAGINA.replace(/:host[^}]*}/g, '').replace(/\.pg \{[^}]*}/, '')}
      ${css}`;
    sr.querySelector('.pg').setAttribute('aria-label', String(pg.titulo || ''));
    const corpo = sr.querySelector('.pg > div');
    corpo.className = cls;
    if (est) corpo.setAttribute('style', est);
    corpo.append(...doc.body.childNodes);
    corpo.querySelectorAll('[data-convite="pg-conteudo"]').forEach((el) => { el.outerHTML = conteudoPagina(pg); });
    const voltas = corpo.querySelectorAll('[data-convite="pg-voltar"]');
    voltas.forEach((el) => { el.outerHTML = '<a class="voltar" href="#" data-volta>‹ Voltar ao convite</a>'; });
    if (!voltas.length) corpo.insertAdjacentHTML('afterbegin', '<div class="pg-topo" style="max-width:560px;margin:0 auto;padding:14px 12px 0"><a class="voltar" href="#" data-volta>‹ Voltar ao convite</a></div>');
    const h = corpo.querySelector('h1'); if (h) h.tabIndex = -1;
  }
  function paginaPadrao(sr, pg, vals, ap) {
    sr.innerHTML = `<style>${CSS_PAGINA}</style>
      <div class="pg" role="dialog" aria-modal="true" aria-labelledby="pg-tit">
        <div class="pg-wrap">
          <div class="pg-topo"><a class="voltar" href="#" data-volta>‹ Voltar ao convite</a></div>
          <article class="pg-cartao">
            <p class="sob">${esc([vals.titulo, vals.quando].filter(Boolean).join(' · '))}</p>
            <h1 id="pg-tit" tabindex="-1">${esc(pg.titulo)}</h1>
            <div class="traco" aria-hidden="true"></div>
            ${conteudoPagina(pg)}
            <a class="volta-fim" href="#" data-volta>Voltar ao convite</a>
          </article>
        </div>
      </div>`;
    const fundo = sr.querySelector('.pg');
    fundo.style.backgroundColor = ap.cor;
    if (ap.imagem && ap.imagem !== 'none') { fundo.style.backgroundImage = ap.imagem; fundo.style.backgroundSize = ap.tamanho; }
  }
  // Reserva direto na página de presentes. Quem já respondeu grava na hora; quem ainda não respondeu
  // leva o presente escolhido para o formulário de confirmação.
  const msgPresentes = (t, erro) => todos('[data-pr-msg]').forEach((p) => { p.textContent = t; p.style.color = erro ? '#b3261e' : ''; });
  const redesenharPresentes = () => { const id = (lsGet() || {}).id; todos('[data-presentes-corpo]').forEach((el) => { el.innerHTML = presentesHtml(EV, id); }); };
  async function recarregarReservas() {
    try {
      const x = await fetch(`${API}/convite/${encodeURIComponent(evId)}${convId ? `?c=${encodeURIComponent(convId)}` : ''}`, { cache: 'no-store' }).then((y) => y.json());
      if (Array.isArray(x.reservas)) reservas = await lerReservas(x.reservas, idsMeus());
    } catch { /* fica a lista que tinha */ }
  }
  // Escolha feita antes de confirmar presença (ainda só neste aparelho): desmarca sem falar com a nuvem.
  function desmarcarEscolha() {
    const reg = lsGet();
    if (!reg || reg.enviado) return;
    lsSet({ ...reg, presente: '' });
    formRsvp(EV, CTX); atualizarCta(); redesenharPresentes();
    msgPresentes('Presente desmarcado. Se quiser, escolha outro.');
  }
  async function reservarPresente(gid, btn, irConfirmar) {
    const reg = lsGet();
    const g = (EV.presentes || []).find((x) => x && x.id === gid);
    if (!reg || !reg.enviado || !reg.id) {
      lsSet({ ...(reg || {}), presente: gid, convidado: CTX && CTX.convidado ? CTX.convidado.id : (reg && reg.convidado) || null, enviado: false });
      formRsvp(EV, CTX); atualizarCta(); redesenharPresentes();
      irConfirmar();
      return;
    }
    const atual = reg.presente && (EV.presentes || []).find((x) => x && x.id === reg.presente);
    if (gid && atual && atual.id !== gid && !confirm(`Trocar "${atual.nome}" por "${g ? g.nome : 'este presente'}"?`)) return;
    if (!gid && !confirm(`Desmarcar "${atual ? atual.nome : 'o presente'}"? Ele volta a ficar disponível para os outros convidados.`)) return;
    btn.disabled = true;
    msgPresentes('Salvando…');
    const { id, enviado, ...dados } = reg;
    dados.presente = gid || null;
    dados.atualizado_em = new Date().toISOString();
    try {
      const r = await fetch(`${API}/dados/confirmacoes/${encodeURIComponent(id)}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
      });
      if (r.status === 409 && (await r.json().catch(() => ({}))).erro === 'presente já reservado') {
        // Alguém reservou antes: atualiza a lista para mostrar.
        await recarregarReservas();
        redesenharPresentes();
        msgPresentes('Esse presente acabou de ser reservado por outra pessoa. Escolha outro.', true);
        return;
      }
      if (!r.ok) throw new Error(r.status);
      const novo = { ...dados, id, enviado: true };
      lsSet(novo);
      reservas = reservas.filter((x) => x.id !== id);
      if (novo.presente) reservas.push({ id, presente: novo.presente });
      redesenharPresentes();
      msgPresentes(gid ? `Pronto! "${g ? g.nome : 'O presente'}" ficou reservado para você.` : 'Pronto, presente desmarcado. Ele voltou a ficar disponível.');
      if ($id('rsvp')) obrigado(EV, CTX, novo);
    } catch {
      btn.disabled = false;
      msgPresentes('Não consegui salvar. Verifique a internet e tente de novo.', true);
    }
  }
  function montarPaginas(ev, vals) {
    const cv = ev.convite || {};
    EV = ev;
    const pgs = paginasDe(ev);
    if (!pgs.length) return;
    const ap = aparenciaConvite();
    const hosts = {};
    for (const pg of pgs) {
      const host = document.createElement('div');
      host.className = 'pagina-convite';
      host.hidden = true;
      host.style.setProperty('--pg-cartao', ap.cartao);
      if (ap.titulo) host.style.setProperty('--pg-titulo', ap.titulo);
      const sr = host.attachShadow({ mode: 'open' });
      const modelo = pg.modelo || cv.modelo_paginas || '';
      if (String(modelo).trim()) paginaPropria(sr, { ...pg, modelo }, { ...vals, evento: vals.titulo, titulo: pg.titulo });
      else paginaPadrao(sr, pg, vals, ap);
      document.body.appendChild(host);
      RAIZES.push(sr);
      hosts[pg.rota] = { host, sr };
    }
    let y = 0, aberta = null;
    const mostrar = () => {
      let r = ''; try { r = decodeURIComponent(location.hash.slice(1)); } catch { /* hash estranho */ }
      const alvo = hosts[r] ? r : null;
      if (alvo === aberta) return;
      if (aberta) hosts[aberta].host.hidden = true;
      if (alvo) {
        if (!aberta) y = window.scrollY;
        const { host, sr } = hosts[alvo];
        host.hidden = false;
        document.documentElement.style.overflow = 'hidden';
        sr.querySelector('.pg').scrollTop = 0;
        const h = sr.querySelector('h1') || sr.querySelector('[data-volta]');
        if (h) h.focus({ preventScroll: true });
        document.title = `${pgs.find((p) => p.rota === alvo).titulo} · ${vals.titulo}`;
      } else {
        document.documentElement.style.overflow = '';
        window.scrollTo(0, y);
        document.title = `Convite: ${vals.titulo}`;
      }
      aberta = alvo;
    };
    const voltar = (e) => {
      e.preventDefault();
      if (history.state && history.state.pg) history.back();
      else { history.replaceState(null, '', location.pathname + location.search); mostrar(); }
    };
    Object.values(hosts).forEach(({ sr }) => {
      sr.querySelectorAll('[data-volta]').forEach((a) => a.addEventListener('click', voltar));
      // Da página de presentes direto para a confirmação.
      sr.addEventListener('click', (e) => {
        if (e.target.closest('[data-desmarcar]')) { desmarcarEscolha(); return; }
        const res = e.target.closest('[data-reservar]'), des = e.target.closest('[data-desistir]');
        if (res || des) { reservarPresente(res ? res.dataset.reservar : '', res || des, () => { voltar(e); setTimeout(() => irRsvp({ preventDefault() {} }), 350); }); return; }
        const a = e.target.closest('[data-ir-confirmar]');
        if (!a) return;
        voltar(e);
        setTimeout(() => irRsvp({ preventDefault() {} }), 350);
      });
    });
    todos('[data-pg-abrir]').forEach((a) => a.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      history.pushState({ pg: a.dataset.pgAbrir }, '', '#' + a.dataset.pgAbrir);
      mostrar();
    }));
    window.addEventListener('hashchange', mostrar);
    window.addEventListener('popstate', mostrar);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && aberta) voltar(e); });
    mostrar();
  }

  async function iniciar() {
    if (!evId || !/^[a-z0-9-]{1,80}$/.test(evId)) return erro('Este link de convite está incompleto. Peça um novo link a quem convidou.');
    if (!API) return erro('O convite não está disponível agora.');
    // A API devolve só o que o convite mostra: nada de contatos, lista de convidados ou orçamento.
    let ev = null;
    try {
      const u = `${API}/convite/${encodeURIComponent(evId)}${convId ? `?c=${encodeURIComponent(convId)}` : ''}`;
      const r = await fetch(u, { cache: 'no-store', headers: DONO ? { 'X-Chave': DONO } : {} });
      if (r.status === 404) return erro('Este convite não existe mais.');
      if (r.status === 402) return fechado();
      if (!r.ok) throw new Error(r.status);
      const res = await r.json();
      ev = res.evento;
      reservas = await lerReservas(res.reservas, idsMeus());
      if (res.rascunho) faixaRascunho();
    } catch { return erro('Não consegui abrir o convite. Verifique a internet e tente de novo.'); }
    if (!ev) return erro('Este convite não existe mais.');
    render(ev);
  }

  // Abertura: o convite chega num envelope lacrado com um selo de sol. O convidado toca no selo,
  // o lacre parte, a aba abre e o cartão sai do envelope. Usa as cores e a fonte do próprio convite.
  /* Carimbo (selo de cera) do Envelope e da abertura Gol: cera na cor do convite com o símbolo escolhido em relevo.
     convite.abertura.selo = chave de assets/selos.js ('sol', 'coracao'… ou 'texto' com convite.abertura.selo_texto). */
  function simboloSelo(ab, padrao, fonte) {
    const S = window.GIOTTO_SELOS;
    const k = ab && S && S.existe(ab.selo) ? ab.selo : padrao;
    if (!k) return null;
    if (!S) return { chave: k, svg: '' };
    return { chave: k, svg: S.desenho(k, ab && ab.selo_texto, fonte) };
  }
  /* sobreCor: o selo fica sobre um fundo da mesma cor (cortina, caixa, capa, envelope da Gol). A cera vai num tom
     mais escuro, como cera de verdade, para se destacar sem precisar de contorno. */
  function seloCera(cor, escura, simbolo, sobreCor) {
    const [c0, c1, c2] = sobreCor
      ? [`color-mix(in srgb, ${cor} 80%, white)`, escura, `color-mix(in srgb, ${escura} 60%, black)`]
      : [`color-mix(in srgb, ${cor} 70%, white)`, cor, escura];
    return `<svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><radialGradient id="cera" cx="38%" cy="32%" r="75%"><stop offset="0" style="stop-color: ${c0}"/>
          <stop offset=".55" style="stop-color: ${c1}"/><stop offset="1" style="stop-color: ${c2}"/></radialGradient></defs>
        <path fill="url(#cera)" d="M50 3c6 0 8 4 13 5s10-2 14 2 1 9 4 13 9 5 10 11-4 8-4 13 6 9 3 15-9 4-12 8-1 11-7 14-9-2-14-1-8 6-14 4-5-8-10-11-11-1-14-6 3-9 1-14-8-7-6-13 8-6 9-11-3-11 2-15 10 0 14-3S44 3 50 3z"/>
        <circle cx="50" cy="50" r="33" fill="none" stroke="${escura}" stroke-opacity=".45" stroke-width="2"/>
        <circle cx="50" cy="50" r="30" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="1"/>
        <g stroke="${escura}" style="color: ${escura}" opacity=".6" transform="translate(0.8 1.2)">${simbolo}</g>
        <g stroke="#fff" style="color: #fff" opacity=".55">${simbolo}</g>
        <ellipse cx="34" cy="24" rx="12" ry="6" fill="#fff" opacity=".22" transform="rotate(-25 34 24)"/>
      </svg>`;
  }
  function abrirEnvelope(ev, vals) {
    const cv = ev.convite || {};
    const chave = `giotto.envelope.${evId}`;
    let visto = false;
    try { visto = sessionStorage.getItem(chave) === '1'; } catch { /* sem armazenamento */ }
    if (visto && !qs.has('abertura')) return;
    const b = getComputedStyle(document.body);
    const v = (n, p) => (b.getPropertyValue(n) || '').trim() || p;
    const ap = aparenciaConvite();
    const cor = v('--cor', '#b4781f'), escura = v('--cor-escura', '#8a5a12'), fundo = v('--cor-fundo', '#f7ecd9');
    const tit = ap.titulo || "'Fraunces', Georgia, serif";
    const host = document.createElement('div');
    host.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;');
    const sr = host.attachShadow({ mode: 'open' });
    const raio = (i, n, r1, r2, w) => { const a = (i / n) * Math.PI * 2; return `<line x1="${(50 + Math.cos(a) * r1).toFixed(2)}" y1="${(50 + Math.sin(a) * r1).toFixed(2)}" x2="${(50 + Math.cos(a) * r2).toFixed(2)}" y2="${(50 + Math.sin(a) * r2).toFixed(2)}" stroke-width="${w}"/>`; };
    const sol = `<g fill="none" stroke-linecap="round">
        <circle cx="50" cy="50" r="11"/>${Array.from({ length: 16 }, (_, i) => raio(i, 16, 16, i % 2 ? 22 : 27, i % 2 ? 2.2 : 2.8)).join('')}
      </g>`;
    // Cera com borda irregular, brilho e o sol em relevo (luz em cima, sombra embaixo).
    const selo = seloCera(cor, escura, simboloSelo(configAbertura(cv), 'sol', tit).svg || sol);
    const para = `Para <b>${vals.convidado ? esc(vals.convidado) : 'você'}</b>`;
    sr.innerHTML = `<style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      .cena { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 28px;
        padding: 24px 16px calc(24px + env(safe-area-inset-bottom)); font: 16px/1.4 ${b.fontFamily || 'system-ui, sans-serif'}; color: ${escura};
        background-color: ${ap.cor && !/rgba\(.*,\s*0\)$/.test(ap.cor) ? ap.cor : fundo}; background-image: ${ap.imagem || 'none'}; background-size: ${ap.tamanho || 'auto'};
        transition: opacity .7s ease; overflow: hidden; -webkit-tap-highlight-color: transparent; }
      .cena::before { content: ''; position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 45%, transparent 40%, color-mix(in srgb, ${escura} 10%, transparent)); pointer-events: none; }
      .env { --w: min(86vw, 380px); position: relative; width: var(--w); height: calc(var(--w) * .66); perspective: 1200px; cursor: pointer;
        animation: chega .8s cubic-bezier(.2,.8,.2,1) both; filter: drop-shadow(0 22px 28px color-mix(in srgb, ${escura} 22%, transparent)); transition: transform .8s cubic-bezier(.5,0,.2,1), opacity .7s ease; }
      .env:focus-visible { outline: none; }
      /* O envelope recebe o foco ao abrir; o anel de foco só aparece para quem usa o teclado. */
      .teclado .env:focus-visible .selo { outline: 3px solid ${cor}; outline-offset: 4px; }
      @keyframes chega { from { opacity: 0; transform: translateY(40px) rotate(-3deg); } to { opacity: 1; transform: none; } }
      .costas { position: absolute; inset: 0; border-radius: 8px; background: color-mix(in srgb, ${fundo} 62%, ${cor} 38%); }
      .carta { position: absolute; left: 6%; right: 6%; top: 5%; height: 92%; border-radius: 6px; background: linear-gradient(#fffefc, color-mix(in srgb, ${fundo} 75%, white));
        box-shadow: 0 1px 2px color-mix(in srgb, ${escura} 12%, transparent), 0 -8px 24px -12px color-mix(in srgb, ${escura} 25%, transparent); display: flex; flex-direction: column; align-items: center;
        justify-content: flex-start; text-align: center; padding: 9% 8% 0; gap: 4px; transition: transform .95s cubic-bezier(.2,.8,.2,1); }
      .carta::before { content: ''; position: absolute; inset: 7px; border: 1px solid color-mix(in srgb, ${cor} 45%, transparent); border-radius: 3px; pointer-events: none; }
      .carta svg { width: 30px; height: 30px; stroke: ${cor}; }
      .carta small { font-size: .7rem; letter-spacing: .14em; text-transform: uppercase; color: color-mix(in srgb, ${escura} 75%, transparent); }
      .carta strong { font-family: ${tit}; font-weight: 600; font-size: clamp(1.05rem, 5.2vw, 1.45rem); line-height: 1.15; color: ${escura}; max-width: 100%; overflow-wrap: anywhere; }
      .carta span { font-size: .8rem; color: color-mix(in srgb, ${escura} 80%, transparent); }
      .bolso { position: absolute; inset: 0; width: 100%; height: 100%; }
      .bolso .lado { fill: color-mix(in srgb, ${fundo} 88%, white); }
      .bolso .baixo { fill: color-mix(in srgb, ${fundo} 90%, ${cor} 10%); }
      .bolso .vinco { fill: none; stroke: color-mix(in srgb, ${cor} 40%, transparent); stroke-width: .3; }
      .bolso .borda { fill: none; stroke: color-mix(in srgb, ${cor} 45%, transparent); stroke-width: .25; stroke-dasharray: 1.2 .9; }
      .bolso .sombra { fill: color-mix(in srgb, ${escura} 18%, transparent); filter: blur(1.2px); transition: opacity .3s; }
      .aberta .bolso .sombra { opacity: 0; }
      .para { position: absolute; left: 0; right: 0; bottom: 7%; margin: 0; text-align: center; font-family: ${tit}; font-style: italic; font-size: clamp(.95rem, 4.4vw, 1.15rem);
        color: ${escura}; padding: 0 18%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; transition: opacity .4s; }
      .para b { font-weight: 600; font-style: normal; }
      .aba { position: absolute; left: 0; right: 0; top: 0; height: 60%; transform-origin: 50% 0; transform-style: preserve-3d;
        transition: transform .75s cubic-bezier(.45,0,.2,1); z-index: 4; }
      .aba i { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; }
      .aba i svg { width: 100%; height: 100%; display: block; overflow: visible; }
      .aba i + i { transform: rotateX(180deg); }
      .selo { position: absolute; left: 50%; top: 56%; width: calc(var(--w) * .24); aspect-ratio: 1; transform: translate(-50%, -50%); z-index: 6;
        border: 0; padding: 0; background: none; cursor: pointer; border-radius: 50%; }
      .selo .metade { position: absolute; inset: 0; transition: transform .6s cubic-bezier(.3,.6,.4,1), opacity .5s ease .1s; filter: drop-shadow(0 3px 4px color-mix(in srgb, ${escura} 35%, transparent)); }
      .selo .metade:nth-child(1) { clip-path: polygon(0 0, 55% 0, 45% 40%, 56% 62%, 47% 100%, 0 100%); }
      .selo .metade:nth-child(2) { clip-path: polygon(55% 0, 100% 0, 100% 100%, 47% 100%, 56% 62%, 45% 40%); }
      .selo svg { width: 100%; height: 100%; display: block; }
      /* Chama o toque com um leve pulso do próprio selo, sem anel em volta. */
      .selo .inteiro { animation: pulso 2.2s ease-in-out 1s infinite; }
      @keyframes pulso { 50% { scale: 1.06; } }
      .dica { margin: 0; font-size: .95rem; letter-spacing: .02em; color: ${escura}; opacity: 0; animation: aparece .6s ease 1.2s forwards; text-align: center; }
      @keyframes aparece { to { opacity: .85; } }
      .pular { position: absolute; top: calc(14px + env(safe-area-inset-top)); right: 14px; border: 1.5px solid color-mix(in srgb, ${cor} 45%, white); background: color-mix(in srgb, ${fundo} 88%, transparent); color: ${escura};
        box-shadow: 0 3px 10px color-mix(in srgb, ${escura} 22%, transparent); font-size: .85rem; font-weight: 600; line-height: 1; font-family: inherit; padding: 10px 14px; border-radius: 999px; cursor: pointer; backdrop-filter: blur(4px); }
      /* Abrindo */
      .abrindo .selo { pointer-events: none; outline: none !important; }
      .costas { z-index: 0; } .carta { z-index: 2; } .bolso, .para { z-index: 3; }
      .abrindo .selo .inteiro { animation: none; }
      /* Fechado, aparece o selo inteiro (sem a emenda das metades); ao abrir, ele some e as metades caem. */
      .selo .inteiro { position: absolute; inset: 0; filter: drop-shadow(0 3px 4px color-mix(in srgb, ${escura} 35%, transparent)); }
      .selo .metade { visibility: hidden; }
      .abrindo .selo .metade { visibility: visible; }
      .abrindo .selo .inteiro { visibility: hidden; }
      .abrindo .selo .metade:nth-child(1) { transform: translate(-38%, 120%) rotate(-38deg); opacity: 0; }
      .abrindo .selo .metade:nth-child(2) { transform: translate(38%, 130%) rotate(34deg); opacity: 0; }
      .abrindo .dica, .abrindo .pular { opacity: 0 !important; transition: opacity .3s; animation: none; }
      .aberta .aba { transform: rotateX(180deg); }
      .atras .aba { z-index: 1; }
      .sai .carta { transform: translateY(-62%); }
      .sai .para { opacity: 0; }
      .revela .env { transform: translateY(18vh) scale(1.08); opacity: 0; }
      .revela { opacity: 0; pointer-events: none; }
      @media (max-height: 520px) { .env { --w: min(70vw, 300px); } .cena { gap: 14px; } }
    </style>
    <div class="cena" role="dialog" aria-modal="true" aria-label="Convite fechado no envelope">
      <button type="button" class="pular">Pular</button>
      <div class="env" tabindex="0" role="button" aria-label="Abrir o convite">
        <div class="costas"></div>
        <div class="carta" aria-hidden="true">${estrela}<small>Você está convidado</small><strong>${esc(vals.titulo)}</strong>${vals.quando ? `<span>${esc(vals.quando)}</span>` : ''}</div>
        <svg class="bolso" viewBox="0 0 100 66" preserveAspectRatio="none" aria-hidden="true">
          <path class="lado" d="M0 0 L50 39 L0 66 Z"/><path class="lado" d="M100 0 L50 39 L100 66 Z"/>
          <path class="baixo" d="M0 66 L50 33 L100 66 Z"/><path class="vinco" d="M0 66 L50 33 L100 66"/>
          <path class="sombra" d="M1 0 L50 41.5 L99 0 Z"/>
          <path class="borda" d="M2 3 V62.5 Q2 64 3.5 64 H96.5 Q98 64 98 62.5 V3"/>
        </svg>
        <p class="para">${para}</p>
        <div class="aba" aria-hidden="true">
          <i><svg viewBox="0 0 100 40" preserveAspectRatio="none"><defs><linearGradient id="g-aba" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style="stop-color: color-mix(in srgb, ${fundo} 80%, white)"/><stop offset="1" style="stop-color: color-mix(in srgb, ${fundo} 92%, ${cor} 8%)"/></linearGradient></defs>
            <path d="M0 0 H100 L53 38.6 Q50 40.6 47 38.6 Z" fill="url(#g-aba)" stroke-width=".3" style="stroke: color-mix(in srgb, ${cor} 35%, transparent)"/>
            <path d="M4 1.6 H96 L51.6 37.4 Q50 38.6 48.4 37.4 Z" fill="none" style="stroke: color-mix(in srgb, ${cor} 45%, transparent)" stroke-width=".25" stroke-dasharray="1.2 .9"/></svg></i>
          <i><svg viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M0 40 H100 L53 1.4 Q50 -0.6 47 1.4 Z" style="fill: color-mix(in srgb, ${fundo} 70%, ${cor} 30%)"/></svg></i>
        </div>
        <span class="selo"><span class="metade">${selo}</span><span class="metade">${selo}</span><span class="inteiro">${selo}</span></span>
      </div>
      <p class="dica">Toque no selo para abrir</p>
    </div>`;
    const cena = sr.querySelector('.cena'), env = sr.querySelector('.env');
    const ovf = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.appendChild(host);
    setTimeout(() => env.focus({ preventScroll: true }), 50);
    sr.addEventListener('keydown', () => cena.classList.add('teclado'));
    const marcar = () => { try { sessionStorage.setItem(chave, '1'); } catch { /* sem armazenamento */ } };
    let feito = false;
    const fim = () => {
      if (!host.isConnected) return;
      host.remove();
      document.documentElement.style.overflow = ovf;
      removeEventListener('keydown', tecla);
    };
    const passo = (cls, ms) => setTimeout(() => cena.classList.add(cls), ms);
    const abrir = () => {
      if (feito) return;
      feito = true; marcar();
      scrollTo(0, 0);
      cena.classList.add('abrindo');
      passo('aberta', 300); passo('atras', 680); passo('sai', 900); passo('revela', 2050);
      setTimeout(fim, 2800);
    };
    const pular = () => { feito = true; marcar(); cena.classList.add('revela'); setTimeout(fim, 700); };
    const tecla = (e) => { if (e.key === 'Escape') pular(); else if ((e.key === 'Enter' || e.key === ' ') && !feito) { e.preventDefault(); abrir(); } };
    env.addEventListener('click', abrir);
    sr.querySelector('.pular').addEventListener('click', (e) => { e.stopPropagation(); pular(); });
    addEventListener('keydown', tecla);
  }

  /* ---- Abertura do convite: envelope (padrão), outras prontas em CSS, HTML próprio, imagem/GIF ou vídeo ----
     convite.abertura = { tipo, dica, html, duracao, midia }. Convites antigos: envelope === false vale "nenhuma".
     ?abertura=1 na URL mostra de novo (botão "Ver a abertura" de quem organiza). */
  const TIPOS_ABERTURA = ['envelope', 'cortina', 'presente', 'livro', 'confete', 'gol', 'nenhuma', 'html', 'imagem', 'video'];
  function configAbertura(cv) {
    const ab = cv.abertura && typeof cv.abertura === 'object' ? cv.abertura : {};
    const tipo = TIPOS_ABERTURA.includes(ab.tipo) ? ab.tipo : cv.envelope === false ? 'nenhuma' : 'envelope';
    return { ...ab, tipo };
  }
  function abrirAbertura(ev, vals) {
    const cv = ev.convite || {};
    const ab = configAbertura(cv);
    const forcar = qs.has('abertura');
    if (ab.tipo === 'nenhuma') return;
    if (!forcar && (location.hash.length > 1 || matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    let visto = false;
    try { visto = sessionStorage.getItem(`giotto.envelope.${evId}`) === '1'; } catch { /* sem armazenamento */ }
    if (visto && !forcar) return;
    if (ab.tipo === 'envelope') { abrirEnvelope(ev, vals); return; }
    if ((ab.tipo === 'imagem' || ab.tipo === 'video') && !urlMidia(ab.midia, ab.tipo)) return;
    if (ab.tipo === 'html' && !String(ab.html || '').trim()) return;
    abrirCena(ev, vals, ab);
  }
  // Imagem: https ou data:image (GIF, WebP e SVG animados funcionam). Vídeo: só https.
  function urlMidia(u, tipo) {
    const v = String(u || '').trim();
    if (/^https:\/\//i.test(v)) return v;
    if (tipo === 'imagem' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(v)) return v;
    return '';
  }
  // Bola de futebol da abertura "Gol" (desenho próprio, sem imagem externa).
  const BOLA = '<svg viewBox="-50 -50 100 100" aria-hidden="true"><defs><radialGradient id="golLuz" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#fff"/><stop offset=".65" stop-color="#f1f1ee"/><stop offset="1" stop-color="#c9cbc4"/></radialGradient></defs><circle r="48" fill="url(#golLuz)"/><path fill="#1d1f1c" d="M0.0 -15.0 L14.3 -4.6 L8.8 12.1 L-8.8 12.1 L-14.3 -4.6ZM0.0 -28.0 L-12.4 -37.0 L-7.6 -51.5 L7.6 -51.5 L12.4 -37.0ZM26.6 -8.7 L31.4 -23.2 L46.6 -23.2 L51.4 -8.7 L39.0 0.3ZM16.5 22.7 L31.7 22.7 L36.5 37.2 L24.1 46.2 L11.7 37.2ZM-16.5 22.7 L-11.7 37.2 L-24.1 46.2 L-36.5 37.2 L-31.7 22.7ZM-26.6 -8.7 L-39.0 0.3 L-51.4 -8.7 L-46.6 -23.2 L-31.4 -23.2Z"/><path fill="none" stroke="#3a3c38" stroke-width="1.6" stroke-linecap="round" d="M0.0 -15.0L0.0 -28.0M14.3 -4.6L26.6 -8.7M8.8 12.1L16.5 22.7M-8.8 12.1L-16.5 22.7M-14.3 -4.6L-26.6 -8.7M12.4 -37.0L20.3 -28.0L31.4 -23.2M20.3 -28.0L30.6 -42.1M39.0 0.3L32.9 10.7L31.7 22.7M32.9 10.7L49.5 16.1M11.7 37.2L0.0 34.6L-11.7 37.2M0.0 34.6L0.0 52.0M-31.7 22.7L-32.9 10.7L-39.0 0.3M-32.9 10.7L-49.5 16.1M-31.4 -23.2L-20.3 -28.0L-12.4 -37.0M-20.3 -28.0L-30.6 -42.1"/><circle r="47.5" fill="none" stroke="#2a2c28" stroke-width="2.5"/></svg>';
  function abrirCena(ev, vals, ab) {
    const tipo = ab.tipo;
    const b = getComputedStyle(document.body);
    const v = (n, p) => (b.getPropertyValue(n) || '').trim() || p;
    const ap = aparenciaConvite();
    const cor = v('--cor', '#b4781f'), escura = v('--cor-escura', '#8a5a12'), fundo = v('--cor-fundo', '#f7ecd9');
    const tit = ap.titulo || "'Fraunces', Georgia, serif";
    const fundoCena = ap.cor && !/rgba\(.*,\s*0\)$/.test(ap.cor) ? ap.cor : fundo;
    const para = `Para <b>${vals.convidado ? esc(vals.convidado) : 'você'}</b>`;
    const cartao = `<div class="placa">${estrela}<small>Você está convidado</small><strong>${esc(vals.titulo)}</strong>${vals.quando ? `<span>${esc(vals.quando)}</span>` : ''}</div>`;
    const DICA = { cortina: 'Toque para abrir a cortina', presente: 'Toque para abrir o presente', livro: 'Toque para abrir o cartão', confete: 'Toque para comemorar', gol: 'Toque para abrir o convite', imagem: 'Toque para abrir o convite', video: 'Toque para ver o convite', html: 'Toque para abrir' };
    // HTML próprio costuma ter o próprio texto: a frase padrão só aparece se quem organiza escrever uma.
    const dica = String(ab.dica || '').trim().slice(0, 80) || (tipo === 'html' ? '' : DICA[tipo]);
    // Confete: posições fixas (sem sorteio a cada abertura), espalhadas em volta do centro.
    const confete = (n) => Array.from({ length: n }, (_, i) => {
      const a = (i * 137.508) % 360, r = 28 + ((i * 53) % 34), cores = [cor, escura, fundo, '#ffffff', `color-mix(in srgb, ${cor} 55%, white)`, `color-mix(in srgb, ${cor} 70%, black)`];
      return `<i style="--x:${(Math.cos(a * Math.PI / 180) * r).toFixed(1)}vmin;--y:${(Math.sin(a * Math.PI / 180) * r - 8).toFixed(1)}vmin;--r:${(i * 47) % 360}deg;--d:${(i % 5) * 40}ms;background:${cores[i % cores.length]}"></i>`;
    }).join('');
    let corpo = '', css = '', dur = 1300;
    // Carimbo opcional nas outras aberturas prontas (sem escolha, não aparece: fica como sempre foi).
    const simbCarimbo = ['cortina', 'presente', 'livro', 'confete'].includes(tipo) ? simboloSelo(ab, null, tit) : null;
    const carimbo = simbCarimbo && simbCarimbo.svg ? `<span class="carimbo" aria-hidden="true">${seloCera(cor, escura, simbCarimbo.svg, tipo !== 'confete')}</span>` : '';
    if (tipo === 'cortina') {
      dur = 1500;
      corpo = `<div class="alvo palco">${cartao}<div class="pano esq"></div><div class="pano dir"></div><div class="bambinela"></div>${carimbo}<p class="para">${para}</p></div>`;
      css = `.palco { position: absolute; inset: 0; cursor: pointer; overflow: hidden; }
        .palco .placa { position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%); z-index: 1; }
        .pano { position: absolute; top: 0; bottom: 0; width: 51%; z-index: 2; transition: transform 1.3s cubic-bezier(.6,0,.2,1);
          background: repeating-linear-gradient(90deg, ${escura} 0 2%, ${cor} 5%, ${escura} 9%), ${escura}; box-shadow: inset 0 -40px 60px rgba(0,0,0,.25); }
        .pano.esq { left: 0; transform-origin: 0 0; border-bottom-right-radius: 40% 6%; }
        .pano.dir { right: 0; transform-origin: 100% 0; border-bottom-left-radius: 40% 6%; }
        .bambinela { position: absolute; left: -2%; right: -2%; top: 0; height: 11%; z-index: 3; background: repeating-linear-gradient(90deg, ${escura} 0 4%, ${cor} 6%, ${escura} 8%);
          border-bottom-left-radius: 50% 30%; border-bottom-right-radius: 50% 30%; box-shadow: 0 8px 18px rgba(0,0,0,.3); }
        .palco .para { position: absolute; left: 0; right: 0; bottom: 22%; z-index: 4; color: #fff; text-shadow: 0 2px 6px rgba(0,0,0,.45); transition: opacity .3s; }
        .abrindo .pano.esq { transform: translateX(-96%) scaleX(.5); } .abrindo .pano.dir { transform: translateX(96%) scaleX(.5); }
        .abrindo .palco .para { opacity: 0; }`;
    } else if (tipo === 'presente') {
      dur = 1400;
      corpo = `<div class="alvo pres"><div class="caixa"><div class="tampa"><span class="laco"></span></div><div class="base">${carimbo}</div></div><p class="para">${para}</p><div class="festa" aria-hidden="true">${confete(28)}</div></div>`;
      css = `.pres { position: relative; display: grid; justify-items: center; gap: 22px; cursor: pointer; }
        .caixa { --w: min(62vw, 240px); position: relative; width: var(--w); height: calc(var(--w) * .82); animation: chega .7s cubic-bezier(.2,.8,.2,1) both; filter: drop-shadow(0 18px 22px color-mix(in srgb, ${escura} 25%, transparent)); }
        .base { position: absolute; left: 4%; right: 4%; bottom: 0; height: 74%; border-radius: 6px; background: linear-gradient(90deg, transparent 43%, ${fundo} 43% 57%, transparent 57%), ${cor}; }
        .tampa { position: absolute; left: 0; right: 0; top: 8%; height: 24%; border-radius: 6px; z-index: 2; background: linear-gradient(90deg, transparent 43%, ${fundo} 43% 57%, transparent 57%), ${escura};
          transition: transform .9s cubic-bezier(.3,.7,.3,1), opacity .6s ease .3s; }
        .laco { position: absolute; left: 50%; bottom: 88%; width: 46%; height: 70%; transform: translateX(-50%); }
        .laco::before, .laco::after { content: ''; position: absolute; bottom: 0; width: 50%; height: 100%; border: 6px solid ${fundo}; border-radius: 50% 50% 10% 50%; }
        .laco::before { left: 0; transform: rotate(-18deg); } .laco::after { right: 0; transform: scaleX(-1) rotate(-18deg); }
        .abrindo .tampa { transform: translateY(-55vh) rotate(-28deg); opacity: 0; }
        .abrindo .caixa { animation: balanca .5s ease; }
        @keyframes balanca { 30% { transform: rotate(-4deg); } 60% { transform: rotate(3deg); } }`;
    } else if (tipo === 'livro') {
      dur = 1700;
      corpo = `<div class="alvo livro"><div class="miolo">${cartao}</div><div class="capa">${carimbo || `<span class="capa-ic">${estrela}</span>`}<p class="para">${para}</p></div></div>`;
      css = `.livro { --w: min(78vw, 320px); position: relative; width: var(--w); height: calc(var(--w) * 1.3); perspective: 1400px; cursor: pointer; animation: chega .7s cubic-bezier(.2,.8,.2,1) both; }
        .miolo, .capa { position: absolute; inset: 0; border-radius: 4px 12px 12px 4px; }
        .miolo { background: linear-gradient(#fffefc, color-mix(in srgb, ${fundo} 75%, white)); display: grid; place-items: center; box-shadow: 0 18px 30px -10px color-mix(in srgb, ${escura} 35%, transparent); }
        .miolo .placa { box-shadow: none; }
        .capa { transform-origin: 0 50%; transition: transform 1.2s cubic-bezier(.45,0,.2,1); backface-visibility: hidden; display: grid; place-items: center; align-content: center; gap: 18px;
          background: radial-gradient(circle at 30% 25%, color-mix(in srgb, ${cor} 70%, white), ${cor} 45%, ${escura}); box-shadow: inset 6px 0 10px rgba(0,0,0,.18), 0 18px 30px -10px color-mix(in srgb, ${escura} 35%, transparent); }
        .capa-ic svg { width: 64px; height: 64px; stroke: #fff; } .capa .para { color: #fff; }
        .abrindo .capa { transform: rotateY(-165deg); }`;
    } else if (tipo === 'confete') {
      dur = 1500;
      corpo = `<div class="alvo festa-alvo">${carimbo}${cartao}<p class="para">${para}</p><div class="festa" aria-hidden="true">${confete(60)}</div></div>`;
      css = `.festa-alvo { position: relative; display: grid; justify-items: center; gap: 18px; cursor: pointer; }
        .festa-alvo .placa { animation: chega .7s cubic-bezier(.2,.8,.2,1) both, pulsa 2.4s ease-in-out 1s infinite; }
        @keyframes pulsa { 50% { transform: scale(1.03); } }
        .abrindo .festa-alvo .placa { animation: none; transform: scale(1.12); transition: transform .5s ease; }`;
    } else if (tipo === 'gol') {
      // Gol: a bola é chutada, entra na rede (GOL! e confete), o envelope sai do gol e o toque abre o convite.
      // Tudo segue a cor do convite: gramado, trave, envelope, frases, cartão e confete.
      // Tudo em CSS; o palco tem proporção de celular (9:16) e as medidas são relativas a ele (cqw/cqh).
      dur = 2200;
      const seloGol = simboloSelo(ab, 'bola', tit);
      const confGol = Array.from({ length: 22 }, (_, i) => {
        const a = (i * 137.508) % 360, r = 14 + ((i * 53) % 26), cores = [cor, escura, '#ffffff', fundo, `color-mix(in srgb, ${cor} 55%, white)`];
        return `<i style="--x:${(Math.cos(a * Math.PI / 180) * r).toFixed(1)}cqw;--y:${(Math.sin(a * Math.PI / 180) * r * .8 - 10).toFixed(1)}cqw;--r:${(i * 47) % 360 - 180}deg;--d:${(i % 4) * 30}ms;background:${cores[i % cores.length]}"></i>`;
      }).join('');
      corpo = `<div class="gol-campo"><div class="gol-palco">
        <div class="gol-faixas"></div>
        <svg class="gol-linhas" viewBox="0 0 360 640" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="#fbfdf1" stroke-linecap="round" opacity=".75"><path d="M-2000 332H2400" stroke-width="2.5"/><path d="M52 332 18 452H342L308 332" stroke-width="2.5"/><path d="M114 332 104 372H256L246 332" stroke-width="2"/><path d="M124 452Q180 486 236 452" stroke-width="2"/></g><circle cx="180" cy="560" r="3.5" fill="#fbfdf1" opacity=".8"/><path class="gol-rastro" pathLength="100" d="M180 530Q196 330 212 250" fill="none" stroke="#fffef4" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="4 7"/><path class="gol-chute" d="M138 566 122 574M142 584 124 594M222 566 238 574M218 584 236 594" stroke="#fffef4" stroke-width="3.5" stroke-linecap="round"/></svg>
        <svg class="gol-trave" viewBox="0 0 300 180" aria-hidden="true"><defs><pattern id="golRede" width="11" height="11" patternUnits="userSpaceOnUse"><path class="rede-fio" d="M0 0H11V11" fill="none" stroke="#8fa87b" stroke-width="1.1"/></pattern></defs><ellipse class="chao" cx="150" cy="170" rx="150" ry="8" fill="#2c5520" opacity=".2"/><g class="gol-rede"><path class="rede-fundo" d="M22 22H278V168H22Z" fill="#eef3e2" opacity=".75"/><path d="M22 22H278V168H22Z" fill="url(#golRede)"/><path class="rede-linha" d="M22 22 46 44H254L278 22M46 44V160L22 168M254 44V160L278 168M46 160H254" fill="none" stroke="#9db28a" stroke-width="2"/></g><path class="poste-fora" d="M22 168V22H278V168" fill="none" stroke="#5f804b" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"/><path d="M22 168V22H278V168" fill="none" stroke="#fffdf5" stroke-width="8.5" stroke-linejoin="round" stroke-linecap="round"/></svg>
        <p class="gol-intro">Tem convite chegando…</p>
        <div class="gol-sombra"></div>
        <div class="gol-bola"><span>${BOLA}</span></div>
        <div class="gol-conf" aria-hidden="true">${confGol}</div>
        <p class="gol-grito" aria-hidden="true">GOL!</p>
        <p class="gol-titulo">Você recebeu um convite!</p>
        <div class="alvo gol-envwrap"><div class="gol-env">
          <span class="gol-fundo"></span>
          <span class="gol-carta">${cartao}</span>
          <span class="gol-frentew"><span class="gol-frente"></span><span class="para">${para}</span></span>
          <span class="gol-abaw"><span class="gol-aba"></span></span>
          <span class="gol-selo${seloGol.chave === 'bola' ? '' : ' cera'}">${seloGol.chave === 'bola' ? BOLA : seloCera(cor, escura, seloGol.svg, true)}</span>
        </div></div>
      </div></div>`;
      css = `.gol-campo { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; overflow: hidden;
          background: radial-gradient(120% 60% at 50% 0, #fffefa, transparent 70%),
            linear-gradient(color-mix(in srgb, ${fundo} 25%, white) 0, color-mix(in srgb, ${fundo} 70%, white) 47%, color-mix(in srgb, ${cor} 38%, white) 50%,
              color-mix(in srgb, ${cor} 68%, white) 63%, color-mix(in srgb, ${cor} 88%, black) 100%); }
        .gol-trave .poste-fora { stroke: color-mix(in srgb, ${escura} 75%, #888); } .gol-trave .rede-fundo { fill: color-mix(in srgb, ${fundo} 55%, white); }
        .gol-trave .rede-fio, .gol-trave .rede-linha { stroke: color-mix(in srgb, ${cor} 45%, #999); } .gol-trave .chao { fill: color-mix(in srgb, ${escura} 70%, black); }
        .gol-palco { position: relative; flex: none; width: min(100vw, calc(100vh * 9 / 16)); height: min(100vh, calc(100vw * 16 / 9));
          width: min(100vw, calc(100dvh * 9 / 16)); height: min(100dvh, calc(100vw * 16 / 9)); container-type: size; }
        .gol-palco > * { position: absolute; margin: 0; }
        .gol-faixas { left: -60vw; right: -60vw; top: 50%; bottom: -60vh; background: repeating-linear-gradient(180deg, rgba(255,255,255,.08) 0 5cqh, transparent 5cqh 10cqh); }
        .gol-linhas { inset: 0; width: 100%; height: 100%; overflow: visible; }
        .gol-rastro { opacity: 0; stroke-dasharray: 100; stroke-dashoffset: 100; animation: golRastro 1.04s 1.3s cubic-bezier(.2,.6,.4,1) both, golSome .65s 2.47s forwards; }
        .gol-chute { opacity: 0; fill: none; transform-box: fill-box; transform-origin: 50% 100%; animation: golChute .59s 1.27s ease-out both; }
        .gol-trave { left: 12cqw; top: 27cqh; width: 76cqw; height: auto; transform-origin: 50% 100%; animation: golTraveVem .91s .13s cubic-bezier(.2,.9,.3,1.2) both, golTreme .59s 2.34s ease-out; }
        .gol-rede { transform-box: fill-box; transform-origin: 50% 45%; animation: golRede .91s 2.34s ease-out; }
        .gol-bola { left: 50cqw; top: 84cqh; width: 20cqw; aspect-ratio: 1; z-index: 3; transform: translate(-50%, -50%); animation: golChuta 1.95s 1.04s both, golSome .52s 3.9s forwards; }
        .gol-bola span, .gol-selo { display: block; border-radius: 50%; }
        .gol-bola span { width: 100%; height: 100%; filter: drop-shadow(0 .8cqw .6cqw rgba(31,66,26,.25)); animation: golGira 1.1s 1.3s cubic-bezier(.2,.7,.4,1) both; }
        .gol-bola svg, .gol-selo svg { display: block; width: 100%; height: 100%; clip-path: circle(49%); }
        .gol-sombra { left: 50cqw; top: 89.5cqh; width: 16cqw; height: 2.6cqh; border-radius: 50%; background: #1f4a1a; opacity: .3; filter: blur(2px); transform: translate(-50%, -50%); animation: golSombra .65s 1.3s both; }
        .gol-intro, .gol-titulo { left: 6cqw; right: 6cqw; top: 12cqh; text-align: center; font-family: ${tit}; color: ${escura}; }
        .gol-intro { font-size: 6.2cqw; font-style: italic; opacity: 0; animation: golVem .72s .26s both, golSome .45s 2.02s forwards; }
        .gol-titulo { font-size: 7.4cqw; font-weight: 600; line-height: 1.15; animation: golVem .78s 4.29s both; }
        .gol-grito { left: 50cqw; top: 17cqh; transform: translate(-50%, -50%); font: 700 24cqw/1 ${tit}; letter-spacing: -.03em; white-space: nowrap; color: ${escura};
          text-shadow: .8cqw .8cqw 0 #fff, -.8cqw .8cqw 0 #fff, .8cqw -.8cqw 0 #fff, -.8cqw -.8cqw 0 #fff, 0 2.2cqw 0 rgba(0,0,0,.12); opacity: 0; animation: golGrito 1.62s 2.34s both; }
        .gol-conf { left: 60cqw; top: 38cqh; width: 0; height: 0; z-index: 4; pointer-events: none; }
        .gol-conf i { position: absolute; width: 2cqw; height: 3.4cqw; border-radius: .5cqw; opacity: 0; animation: golConf 1.82s calc(2.34s + var(--d)) cubic-bezier(.15,.7,.3,1) both; }
        .gol-envwrap { left: 50cqw; top: 69cqh; width: 74cqw; translate: -50% -50%; z-index: 5; cursor: pointer; animation: golEnvVem 1.1s 3.51s cubic-bezier(.2,.9,.3,1.12) both; }
        .gol-env { position: relative; width: 100%; aspect-ratio: 3 / 2; perspective: 1000px; animation: golFlutua 3.64s 4.68s ease-in-out infinite; }
        .gol-env > span { position: absolute; }
        .gol-fundo { inset: 0; border-radius: 3cqw; background: ${escura}; box-shadow: 0 3cqw 6cqw -1cqw rgba(29,63,26,.4); }
        .gol-carta { left: 5%; right: 5%; top: 5%; height: 90%; z-index: 2; display: grid; transition: transform .98s cubic-bezier(.2,.8,.25,1) .81s; }
        .gol-carta .placa { background: linear-gradient(#fff, ${fundo}); box-shadow: inset 0 0 0 .6cqw color-mix(in srgb, ${cor} 35%, white); min-width: 0; padding: 4cqw 3cqw; gap: .6cqw; justify-content: flex-start; border-radius: 2cqw; overflow: hidden; }
        .gol-carta .placa svg { width: 7cqw; height: 7cqw; flex: none; }
        .gol-carta .placa small { font-size: 2.6cqw; }
        .gol-carta .placa strong { font-size: 6.4cqw; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .gol-carta .placa span { font-size: 3.2cqw; }
        .gol-frentew { inset: 0; z-index: 3; filter: drop-shadow(0 -.5cqw .5cqw rgba(0,0,0,.15)); }
        .gol-frente { position: absolute; inset: 0; border-radius: 3cqw; clip-path: polygon(0 0, 50% 57%, 100% 0, 100% 100%, 0 100%);
          background: repeating-linear-gradient(90deg, rgba(255,255,255,.07) 0 4cqw, transparent 4cqw 8cqw), linear-gradient(165deg, color-mix(in srgb, ${cor} 82%, white), ${cor}); }
        .gol-frentew .para { position: absolute; left: 4%; right: 4%; bottom: 8%; color: #fff; font-size: 5cqw; text-shadow: 0 .4cqw .8cqw rgba(0,0,0,.3); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
        .gol-abaw { left: 0; right: 0; top: 0; height: 60%; z-index: 4; transform-origin: 50% 0; filter: drop-shadow(0 .9cqw .8cqw rgba(0,0,0,.23));
          transition: transform .72s cubic-bezier(.45,0,.2,1) .23s, z-index 0s .6s; }
        .gol-aba { position: absolute; inset: 0; border-radius: 3cqw 3cqw 0 0; clip-path: polygon(0 0, 100% 0, 50% 100%); background: linear-gradient(color-mix(in srgb, ${escura} 80%, ${cor}), ${cor}); }
        .gol-selo { left: 50%; top: 50%; width: 21%; aspect-ratio: 1; z-index: 5; translate: -50% -50%; background: #fff; box-shadow: 0 0 0 1.1cqw #fffdf4, 0 1.4cqw 2cqw rgba(0,0,0,.3);
          transition: scale .39s ease-in, rotate .39s ease-in, opacity .39s; animation: golPulsa 2.21s 4.68s ease-in-out infinite; }
        .gol-cena .dica { animation-delay: 4.55s; }
        .abrindo .gol-env { animation: none; }
        /* Selo de cera na Gol: só a cera (mais escura que o envelope), sem fundo nem contorno. */
        .gol-selo.cera { width: 24%; background: none; box-shadow: none; border-radius: 0;
          filter: drop-shadow(0 .8cqw 1cqw color-mix(in srgb, ${escura} 55%, black 20%)); }
        .gol-selo.cera svg { clip-path: none; height: auto; aspect-ratio: 1; }
        .abrindo .gol-selo { animation: none; scale: 0; rotate: 220deg; opacity: 0; }
        .abrindo .gol-abaw { transform: rotateX(180deg); z-index: 1; }
        .abrindo .gol-carta { transform: translateY(-56%); }
        .abrindo .gol-envwrap { scale: 1.12; transition: scale .65s ease-in 1.56s; }
        @keyframes golVem { from { opacity: 0; transform: translateY(2.5cqh); } to { opacity: 1; transform: none; } }
        @keyframes golSome { to { opacity: 0; } }
        @keyframes golTraveVem { from { opacity: 0; transform: translateY(-6cqh) scale(.9); } to { opacity: 1; transform: none; } }
        @keyframes golTreme { 25% { transform: rotate(1.2deg); } 50% { transform: rotate(-1deg); } 75% { transform: rotate(.5deg); } }
        @keyframes golRede { 25% { transform: scale(1.07, 1.1); } 55% { transform: scale(.97, .96); } 80% { transform: scale(1.02); } }
        @keyframes golChuta {
          0% { left: 50cqw; top: 84cqh; transform: translate(-50%, -50%) scale(1); }
          14% { left: 50cqw; top: 85cqh; transform: translate(-50%, -50%) scale(1.1, .86); animation-timing-function: linear; }
          30% { left: 53.4cqw; top: 65cqh; transform: translate(-50%, -50%) scale(.78); }
          46% { left: 56.4cqw; top: 50.5cqh; transform: translate(-50%, -50%) scale(.55); }
          60% { left: 58.3cqw; top: 41.5cqh; transform: translate(-50%, -50%) scale(.41); }
          67% { left: 59cqw; top: 38.5cqh; transform: translate(-50%, -50%) scale(.35); animation-timing-function: ease-in; }
          78% { left: 59.6cqw; top: 48.6cqh; transform: translate(-50%, -50%) scale(.35); animation-timing-function: ease-out; }
          87% { left: 60cqw; top: 46.6cqh; transform: translate(-50%, -50%) scale(.35); animation-timing-function: ease-in; }
          100% { left: 60.2cqw; top: 48.6cqh; transform: translate(-50%, -50%) scale(.35); } }
        @keyframes golGira { to { transform: rotate(640deg); } }
        @keyframes golSombra { to { opacity: 0; transform: translate(-50%, -50%) scale(.4); } }
        @keyframes golRastro { from { opacity: .9; stroke-dashoffset: 100; } to { opacity: .9; stroke-dashoffset: 0; } }
        @keyframes golChute { 0% { opacity: 0; transform: scale(.4); } 35% { opacity: 1; } 100% { opacity: 0; transform: scale(1.35); } }
        @keyframes golGrito { 0% { opacity: 0; scale: .3; rotate: -10deg; } 18% { opacity: 1; scale: 1.18; rotate: 4deg; } 32% { scale: 1; rotate: -2deg; }
          82% { opacity: 1; scale: 1; rotate: 0deg; translate: 0 0; } 100% { opacity: 0; scale: .85; translate: 0 -4cqh; } }
        @keyframes golConf { 0% { opacity: 1; transform: translate(0, 0) rotate(0); } 65% { opacity: 1; transform: translate(var(--x), var(--y)) rotate(var(--r)); }
          100% { opacity: 0; transform: translate(calc(var(--x) * 1.12), calc(var(--y) + 14cqh)) rotate(calc(var(--r) * 1.5)); } }
        @keyframes golEnvVem { 0% { visibility: hidden; opacity: 0; transform: translateY(-29cqh) scale(.1) rotate(-16deg); } 30% { opacity: 1; } 100% { visibility: visible; opacity: 1; transform: none; } }
        @keyframes golFlutua { 50% { transform: translateY(-1.3cqh) rotate(-1.2deg); } }
        @keyframes golPulsa { 50% { scale: 1.1; } }`;
    } else if (tipo === 'imagem' || tipo === 'video') {
      dur = 600;
      const src = esc(urlMidia(ab.midia, tipo));
      corpo = `<div class="alvo midia-alvo">${tipo === 'imagem' ? `<img class="midia" src="${src}" alt="Abertura do convite">`
        : `<video class="midia" src="${src}" autoplay muted playsinline preload="auto" aria-label="Vídeo de abertura do convite"></video>`}</div>`;
      css = `.midia-alvo { position: absolute; inset: 0; display: grid; place-items: center; cursor: pointer; }
        .midia { max-width: 100%; max-height: 100%; width: 100%; height: 100%; object-fit: contain; transition: transform .6s ease; }
        .abrindo .midia { transform: scale(1.12); }`;
    } else if (tipo === 'html') {
      dur = Math.min(6000, Math.max(300, Number(ab.duracao) || 1200));
    }
    const host = document.createElement('div');
    host.setAttribute('style', 'position:fixed;inset:0;z-index:2147483000;');
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style></style><div class="cena" role="dialog" aria-modal="true" aria-label="Abertura do convite"><button type="button" class="pular">Pular</button><div class="conteudo"></div><p class="dica"></p></div>`;
    sr.querySelector('style').textContent = `:host { all: initial; }
      * { box-sizing: border-box; }
      .cena { position: fixed; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px;
        padding: 24px 16px calc(24px + env(safe-area-inset-bottom)); font: 16px/1.4 ${b.fontFamily || 'system-ui, sans-serif'}; color: ${escura};
        background-color: ${fundoCena}; background-image: ${ap.imagem || 'none'}; background-size: ${ap.tamanho || 'auto'};
        transition: opacity .7s ease; overflow: hidden; -webkit-tap-highlight-color: transparent; }
      .conteudo { display: contents; }
      .placa { position: relative; display: flex; flex-direction: column; align-items: center; gap: 4px; text-align: center; padding: 22px 26px; min-width: min(78vw, 300px);
        background: linear-gradient(#fffefc, color-mix(in srgb, ${fundo} 75%, white)); border-radius: 10px; box-shadow: 0 14px 30px -12px color-mix(in srgb, ${escura} 35%, transparent); transition: transform 1.1s cubic-bezier(.5,0,.2,1); }
      .placa svg { width: 30px; height: 30px; stroke: ${cor}; }
      .placa small { font-size: .7rem; letter-spacing: .14em; text-transform: uppercase; color: color-mix(in srgb, ${escura} 75%, transparent); }
      .placa strong { font-family: ${tit}; font-weight: 600; font-size: clamp(1.1rem, 5.4vw, 1.5rem); line-height: 1.15; color: ${escura}; overflow-wrap: anywhere; }
      .placa span { font-size: .82rem; color: color-mix(in srgb, ${escura} 80%, transparent); }
      .para { margin: 0; text-align: center; font-family: ${tit}; font-style: italic; font-size: clamp(.95rem, 4.4vw, 1.15rem); }
      .para b { font-weight: 600; font-style: normal; }
      .alvo:focus, [data-abrir]:focus { outline: none; }
      .cena:has(.alvo:focus-visible, [data-abrir]:focus-visible) .dica { text-decoration: underline; text-underline-offset: 4px; }
      /* Aberturas de tela cheia: a frase vai para baixo, num selo claro, para não ficar atrás do pano ou da imagem. */
      .tela-cheia .dica { position: absolute; left: 50%; bottom: calc(26px + env(safe-area-inset-bottom)); transform: translateX(-50%); width: max-content; max-width: calc(100% - 32px);
        padding: 9px 16px; border-radius: 999px; border: 1.5px solid color-mix(in srgb, ${cor} 45%, white); background: color-mix(in srgb, ${fundo} 92%, transparent); color: ${escura};
        font-weight: 600; box-shadow: 0 6px 18px color-mix(in srgb, ${escura} 25%, transparent); }
      @keyframes chega { from { opacity: 0; transform: translateY(40px) rotate(-3deg); } to { opacity: 1; transform: none; } }
      .festa { position: absolute; left: 50%; top: 45%; width: 0; height: 0; pointer-events: none; }
      .festa i { position: absolute; width: 9px; height: 14px; border-radius: 2px; opacity: 0; }
      .abrindo .festa i { animation: voa 1.1s cubic-bezier(.15,.7,.3,1) var(--d) forwards; }
      @keyframes voa { 0% { opacity: 1; transform: translate(0, 0) rotate(0); } 100% { opacity: 0; transform: translate(var(--x), calc(var(--y) + 30vmin)) rotate(calc(var(--r) + 540deg)); } }
      .dica { margin: 0; font-size: .95rem; letter-spacing: .02em; opacity: 0; animation: aparece .6s ease 1s forwards; text-align: center; position: relative; z-index: 5; }
      @keyframes aparece { to { opacity: .9; } }
      .pular { position: absolute; top: calc(14px + env(safe-area-inset-top)); right: 14px; z-index: 10; border: 1.5px solid color-mix(in srgb, ${cor} 45%, white); background: color-mix(in srgb, ${fundo} 88%, transparent); color: ${escura};
        box-shadow: 0 3px 10px color-mix(in srgb, ${escura} 22%, transparent); font-family: inherit; font-size: .85rem; font-weight: 600; line-height: 1; padding: 10px 14px; border-radius: 999px; cursor: pointer; backdrop-filter: blur(4px); }
      .abrindo .dica, .abrindo .pular { opacity: 0 !important; transition: opacity .3s; animation: none; pointer-events: none; }
      .revela { opacity: 0; pointer-events: none; }
      .carimbo { display: block; aspect-ratio: 1; filter: drop-shadow(0 3px 4px color-mix(in srgb, ${escura} 35%, transparent));
        transition: scale .35s ease-in, rotate .35s ease-in, opacity .35s; }
      .carimbo svg { display: block; width: 100%; height: auto; aspect-ratio: 1; }
      .abrindo .carimbo { scale: 0; rotate: 200deg; opacity: 0; }
      .palco .carimbo { position: absolute; left: 50%; top: 50%; width: min(32vw, 128px); translate: -50% -50%; z-index: 4; }
      .base .carimbo { position: absolute; left: 50%; top: 50%; width: 36%; translate: -50% -50%; }
      .capa .carimbo { width: min(30vw, 120px); }
      .abrindo .capa .carimbo { scale: 1; rotate: 0deg; opacity: 1; }
      .festa-alvo .carimbo { position: absolute; left: 50%; top: 0; width: min(20vw, 82px); translate: -50% -55%; z-index: 2; }
      .carimbo + .placa .enfeite { visibility: hidden; }
      /* Sobre fundo da mesma cor (cortina, caixa, capa), a cera é mais escura e a sombra mais forte. */
      .palco .carimbo, .base .carimbo, .capa .carimbo { filter: drop-shadow(0 4px 6px color-mix(in srgb, ${escura} 55%, black 25%)); }
      ${css}`;
    const cena = sr.querySelector('.cena');
    const caixa = sr.querySelector('.conteudo');
    sr.querySelector('.dica').textContent = dica;
    if (!dica) sr.querySelector('.dica').remove();
    if (['cortina', 'imagem', 'video', 'html', 'gol'].includes(tipo)) cena.classList.add('tela-cheia');
    if (tipo === 'gol') cena.classList.add('gol-cena');
    if (tipo === 'html') {
      // HTML próprio: limpo como o modelo do convite e montado sem ser relido como texto (ver paginaPropria).
      const html = String(ab.html || '').slice(0, 60000).replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (m, k) => {
        k = k.toLowerCase();
        if (k === 'convidado') return esc(vals.convidado || 'você');
        return k in vals ? esc(vals[k]) : m;
      });
      const doc = new DOMParser().parseFromString(html, 'text/html');
      limparModelo(doc);
      doc.head.querySelectorAll('link').forEach((l) => { if (![...document.head.querySelectorAll('link')].some((x) => x.href === l.href)) document.head.appendChild(l); });
      const cssProprio = [...doc.querySelectorAll('style')].map((st) => { const t = st.textContent; st.remove(); return t; }).join('\n');
      const extra = document.createElement('style'); extra.textContent = cssProprio; sr.appendChild(extra);
      const raiz = document.createElement('div'); raiz.className = 'propria'; raiz.append(...doc.body.childNodes);
      caixa.appendChild(raiz);
      if (!raiz.querySelector('[data-abrir]')) { raiz.classList.add('alvo'); raiz.setAttribute('style', 'position:absolute;inset:0;cursor:pointer;'); }
    } else {
      const tpl = document.createElement('template'); tpl.innerHTML = corpo; caixa.appendChild(tpl.content);
    }
    const alvos = [...sr.querySelectorAll('.alvo, [data-abrir]')];
    alvos.forEach((el) => { el.setAttribute('role', 'button'); el.setAttribute('tabindex', '0'); if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', 'Abrir o convite'); });
    const ovf = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.appendChild(host);
    setTimeout(() => { if (alvos[0]) alvos[0].focus({ preventScroll: true }); }, 50);
    const marcar = () => { try { sessionStorage.setItem(`giotto.envelope.${evId}`, '1'); } catch { /* sem armazenamento */ } };
    let feito = false;
    const fim = () => {
      if (!host.isConnected) return;
      host.remove();
      document.documentElement.style.overflow = ovf;
      removeEventListener('keydown', tecla);
    };
    const abrir = () => {
      if (feito) return;
      feito = true; marcar(); scrollTo(0, 0);
      cena.classList.add('abrindo');
      setTimeout(() => cena.classList.add('revela'), dur);
      setTimeout(fim, dur + 750);
    };
    const pular = () => { feito = true; marcar(); cena.classList.add('revela'); setTimeout(fim, 700); };
    const tecla = (e) => { if (e.key === 'Escape') pular(); else if ((e.key === 'Enter' || e.key === ' ') && !feito) { e.preventDefault(); abrir(); } };
    alvos.forEach((el) => el.addEventListener('click', abrir));
    sr.querySelector('.pular').addEventListener('click', (e) => { e.stopPropagation(); pular(); });
    addEventListener('keydown', tecla);
    // Mídia que não carrega não pode prender o convidado na abertura.
    const m = sr.querySelector('.midia');
    if (m) { m.addEventListener('error', pular); if (m.tagName === 'VIDEO') m.addEventListener('ended', abrir); }
  }

  function render(ev) {
    const cv = ev.convite || {};
    const convidado = (ev.convidados || []).find((c) => c && c.id === convId) || null;
    const nome = (convidado && convidado.nome) || nomeUrl;
    const estilo = ESTILOS.includes(cv.estilo) ? cv.estilo : 'ouro';
    document.body.dataset.estilo = estilo;
    const titulo = cv.titulo || ev.nome || 'Você está convidado';
    document.title = `Convite: ${titulo}`;
    const d = ev.data ? dataLocal(ev.data) : null;
    const horario = [hora(ev.hora_inicio), hora(ev.hora_fim)].filter(Boolean).join(' às ');
    const local = cv.local_nome || (cv.local_auto && cv.local_auto.nome) || '';
    const endereco = cv.endereco || (cv.local_auto && cv.local_auto.endereco) || '';
    const mapa = (cv.local_auto && urlOk(cv.local_auto.mapa) && !cv.endereco && cv.local_auto.mapa)
      || (endereco || local ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([local, endereco, 'Palmas - TO'].filter(Boolean).join(', '))}` : '');
    const prazo = cv.prazo ? dataLocal(cv.prazo) : null;
    const okC = (c) => c && isFinite(c.lat) && isFinite(c.lng);
    const dest = okC(cv.local_coord) ? cv.local_coord : cv.local_auto && okC(cv.local_auto.coord) ? cv.local_auto.coord : null;
    const rota = (Array.isArray(cv.rota) ? cv.rota : []).filter((p) => Array.isArray(p) && p.length === 2 && isFinite(p[0]) && isFinite(p[1]));
    const lugares = convidado && Number(convidado.lugares) > 0 ? Number(convidado.lugares) : null;
    const pedirIdade = cv.pedir_idade !== false;
    const pedirSexo = cv.pedir_sexo === true || (ev.itens_festa || []).some((i) => i && i.sexo);
    const fim = prazo ? new Date(prazo.getFullYear(), prazo.getMonth(), prazo.getDate() + 1) : null;
    const encerrado = !!(fim && new Date() >= fim && !cv.aceitar_apos_prazo);
    const ondeTxt = [local, endereco].filter(Boolean).join(', ');
    const faltaN = d ? (() => { const h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((d - h) / 864e5); })() : null;
    const prazoTxt = prazo ? `${prazo.getDate()} de ${MESES[prazo.getMonth()]}` : '';

    const VALS = {
        titulo, chamada: cv.chamada || 'Você é nosso convidado especial para', convidado: nome || '', ola: nome ? `Olá, ${nome}!` : '',
        tema: ev.tema || '', data: d ? `${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}` : '',
        dia: d ? String(d.getDate()) : '', mes: d ? MESES[d.getMonth()] : '', ano: d ? String(d.getFullYear()) : '', dia_semana: d ? SEMANA[d.getDay()] : '',
        hora: hora(ev.hora_inicio), horario, local, endereco, mensagem: cv.mensagem || '',
        prazo: prazo ? `${prazo.getDate()} de ${MESES[prazo.getMonth()]}` : '',
        faltam: faltaN == null ? '' : faltaN > 1 ? `Faltam ${faltaN} dias` : faltaN === 1 ? 'É amanhã!' : faltaN === 0 ? 'É hoje!' : '',
        lugares: lugares ? `Este convite vale para até ${lugares} ${lugares === 1 ? 'pessoa' : 'pessoas'}.` : '',
        quando: d ? `${d.getDate()} de ${MESES[d.getMonth()]}${horario ? `, ${horario}` : ''}` : '',
    };
    if (cv.modelo === 'html' && String(cv.modelo_html || '').trim()) {
      renderProprio(ev, VALS, { cv, dest, rota, ondeTxt, prazoTxt, ctaOk: !encerrado });
    } else {
    app.innerHTML = `
      <article class="cartao">
        <div class="faixa" aria-hidden="true"></div>
        <div class="conteudo">
          ${nome ? `<p class="ola">Olá, ${esc(nome)}!</p>` : ''}
          <p class="chamada">${esc(cv.chamada || 'Você é nosso convidado especial para')}</p>
          ${estrela}
          <h1>${esc(titulo)}</h1>
          ${ev.tema ? `<p class="tema">${esc(ev.tema)}</p>` : ''}
          ${d ? `<div class="quando"><span class="lado">${esc(SEMANA[d.getDay()].split('-')[0])}</span>
              <span><span class="dia">${d.getDate()}</span><br><span class="mes">${esc(MESES[d.getMonth()])}</span></span>
              <span class="lado">${esc(horario || d.getFullYear())}</span></div>
            <p class="data-longa">${esc(`${SEMANA[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`)}${horario ? ` · ${esc(horario)}` : ''}</p>
            ${contagemHtml()}` : ''}
          ${cv.mensagem ? `<p class="mensagem">${esc(cv.mensagem)}</p>` : ''}
          ${ctaHtml(prazoTxt, encerrado)}
          ${lugares ? `<p class="prazo">Este convite vale para até ${lugares} ${lugares === 1 ? 'pessoa' : 'pessoas'}.</p>` : ''}
          ${paginasBotoes(ev, true) ? `<div class="secao-avisos">${paginasBotoes(ev, true)}</div>` : ''}
          ${local || endereco || dest ? `<section class="secao"><h2>Onde</h2>
            <div class="local">${local ? `<strong>${esc(local)}</strong>` : ''}${endereco ? `<span>${esc(endereco)}</span>` : ''}
            ${!dest && mapa ? `<a href="${esc(mapa)}" target="_blank" rel="noopener">Como chegar</a>` : ''}</div>
            ${dest ? rotaHtml(cv, dest, rota) : ''}</section>` : ''}
          ${agendaHtml(ev, titulo, '') ? `<section class="secao"><h2>Salve a data</h2>${agendaHtml(ev, titulo, [local, endereco].filter(Boolean).join(', '))}</section>` : ''}
        </div>
        <section class="rsvp" id="rsvp" aria-labelledby="rsvp-tit"></section>
        <p class="imprimir-rsvp">Confirme sua presença pelo link do convite${ev.organiza ? ` ou com ${esc(ev.organiza)}` : ''}.</p>
      </article>
      <div class="rodape"><button type="button" data-imprimir>Imprimir ou salvar em PDF</button><p class="priv">Sua resposta vai só para quem organizou a festa. <a href="privacidade.html">Privacidade</a></p></div>`;
    }
    // Depois do modelo: no HTML próprio a cor escolhida também vale para os blocos (confirmação, agenda…) e a abertura.
    aplicarCor(cv);
    if (dest && $id('mapa')) mapaConvite(dest, rota);
    const ics = $id('ics');
    if (ics) ics.onclick = () => baixarIcs(ev, titulo, [local, endereco].filter(Boolean).join(', '));
    montarPaginas(ev, VALS);
    CTX = { convidado, nome, lugares, pedirIdade, pedirSexo, encerrado };
    formRsvp(ev, CTX);
    ligarContagem(ev);
    ligarBarra(encerrado, prazoTxt);
    atualizarCta();
    abrirAbertura(ev, VALS);
  }

  function formRsvp(ev, ctx) {
    const box = $id('rsvp');
    const salvo = lsGet();
    const ant = salvo && (!ctx.convidado || salvo.convidado === ctx.convidado.id) ? salvo : null;
    if (ant && ant.enviado) return obrigado(ev, ctx, ant);
    if (ctx.encerrado) {
      box.innerHTML = `<div class="feito"><h2>Confirmações encerradas</h2>
        <p class="sub">O prazo para responder por aqui já passou.${ev.organiza ? ` Se precisar, fale com ${esc(ev.organiza)}.` : ' Se precisar, fale direto com quem te convidou.'}</p></div>`;
      return;
    }
    const st = {
      resposta: ant ? ant.resposta : '',
      nome: (ant && ant.nome) || ctx.nome || '',
      adultos: ant && ant.adultos != null ? ant.adultos : 1,
      criancas: ant && ant.criancas != null ? ant.criancas : 0,
      idades: ant ? ant.idades || [] : [],
      sexos: ant ? ant.sexos || [] : [],
      contato: (ant && ant.contato) || '',
      mensagem: (ant && ant.mensagem) || '',
      presente: (ant && ant.presente) || '',
    };
    const meuId = ctx.convidado ? `${evId}-${ctx.convidado.id}` : (ant && ant.id) || null;
    const livres = () => (ev.presentes || []).filter((g) => g && g.nome && !reservas.some((r) => r.presente === g.id && r.id !== meuId));
    const opcoesIdade = (v) => ['<option value="">Idade</option>', `<option value="0" ${v === 0 ? 'selected' : ''}>Menos de 1 ano</option>`,
      ...Array.from({ length: 17 }, (_, i) => i + 1).map((n) => `<option value="${n}" ${v === n ? 'selected' : ''}>${n} ${n === 1 ? 'ano' : 'anos'}</option>`)].join('');
    function idadesHtml() {
      if ((!ctx.pedirIdade && !ctx.pedirSexo) || !st.criancas) return '';
      const sx = (i) => `<select data-sexo="${i}" aria-label="Criança ${i + 1}: menino ou menina"><option value="">Menino ou menina?</option>
        <option value="m" ${st.sexos[i] === 'm' ? 'selected' : ''}>Menino</option><option value="f" ${st.sexos[i] === 'f' ? 'selected' : ''}>Menina</option></select>`;
      return `<div class="idades">${Array.from({ length: st.criancas }, (_, i) => `<label><span>Criança ${i + 1}</span>
        ${ctx.pedirIdade ? `<select data-idade="${i}" aria-label="Idade da criança ${i + 1}">${opcoesIdade(st.idades[i])}</select>` : ''}
        ${ctx.pedirSexo ? sx(i) : ''}</label>`).join('')}</div>
        ${ctx.pedirSexo ? '<p class="nota-idades">Perguntamos para separar as lembrancinhas.</p>' : ''}`;
    }
    function desenhar() {
      const vai = st.resposta === 'sim' || st.resposta === 'talvez';
      box.innerHTML = `
        <h2 id="rsvp-tit">Confirme sua presença</h2>
        <p class="sub">Sua resposta ajuda a organizar a festa.</p>
        ${(() => { const g = st.presente && st.resposta !== 'nao' && livres().find((x) => x.id === st.presente); return g ? `<p class="sub pres-escolhido">Presente escolhido: <strong>${esc(g.nome)}</strong>. <button type="button" class="link-btn pres-tirar" data-pres-tirar>Desmarcar</button>${vai ? '' : ' Responda “Vou sim” ou “Talvez” e envie para garantir.'}</p>` : ''; })()}
        <div class="escolha" role="group" aria-label="Você vai?">
          <button type="button" data-resp="sim" aria-pressed="${st.resposta === 'sim'}">Vou sim</button>
          <button type="button" data-resp="talvez" aria-pressed="${st.resposta === 'talvez'}">Talvez</button>
          <button type="button" data-resp="nao" aria-pressed="${st.resposta === 'nao'}">Não poderei ir</button>
        </div>
        <form id="f-rsvp" novalidate ${st.resposta ? '' : 'hidden'}>
          <label class="campo"><span>${vai ? 'Seu nome ou da família' : 'Seu nome'}</span>
            <input name="nome" maxlength="80" autocomplete="name" required value="${esc(st.nome)}"></label>
          ${vai ? `<div class="duplo">
              <label class="campo"><span>Adultos</span>${contador('adultos', st.adultos, 1)}</label>
              <label class="campo"><span>Crianças</span>${contador('criancas', st.criancas, 0)}</label>
            </div>
            <div id="idades">${idadesHtml()}</div>` : ''}
          ${vai && livres().length ? `<label class="campo"><span>Quer reservar um presente da lista? (opcional)</span>
            <select name="presente"><option value="">Não, obrigado</option>${livres().map((g) => `<option value="${esc(g.id)}" ${g.id === st.presente ? 'selected' : ''}>${esc(g.nome)}</option>`).join('')}</select></label>` : ''}
          <label class="campo"><span>WhatsApp (opcional)</span><input name="contato" maxlength="30" inputmode="tel" autocomplete="tel" value="${esc(st.contato)}"></label>
          <label class="campo"><span>Recado (opcional)</span><textarea name="mensagem" rows="2" maxlength="300" placeholder="${vai ? 'Alergia alimentar, horário de chegada…' : 'Deixe um recado'}">${esc(st.mensagem)}</textarea></label>
          <button class="enviar" type="submit">${st.resposta === 'sim' ? 'Confirmar presença' : 'Enviar resposta'}</button>
          <p class="aviso" id="aviso" role="status"></p>
        </form>`;
    }
    function contador(k, v, min) {
      return `<span class="contador"><button type="button" data-menos="${k}" aria-label="Menos">−</button>
        <input name="${k}" type="number" inputmode="numeric" min="${min}" max="30" value="${v}" aria-label="${k === 'adultos' ? 'Adultos' : 'Crianças'}">
        <button type="button" data-mais="${k}" aria-label="Mais">+</button></span>`;
    }
    function lerCampos() {
      const f = $id('f-rsvp');
      if (!f) return;
      st.nome = f.nome.value.trim();
      st.contato = f.contato.value.trim();
      st.mensagem = f.mensagem.value.trim();
      st.presente = f.presente ? f.presente.value : (st.resposta === 'nao' ? '' : st.presente);
      if (f.adultos) st.adultos = Math.max(0, Math.min(30, parseInt(f.adultos.value, 10) || 0));
      if (f.criancas) st.criancas = Math.max(0, Math.min(30, parseInt(f.criancas.value, 10) || 0));
    }
    function mudarCriancas(n) {
      st.criancas = Math.max(0, Math.min(30, n));
      st.idades = st.idades.slice(0, st.criancas);
      st.sexos = st.sexos.slice(0, st.criancas);
      const f = $id('f-rsvp');
      f.criancas.value = st.criancas;
      $id('idades').innerHTML = idadesHtml();
    }
    box.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-pres-tirar')) {
        // Desmarca o presente escolhido antes de confirmar (no formulário e na lista de presentes).
        lerCampos(); st.presente = '';
        const reg = lsGet(); if (reg && !reg.enviado) lsSet({ ...reg, presente: '' });
        desenhar(); redesenharPresentes();
        return;
      }
      if (b.dataset.resp) { lerCampos(); st.resposta = b.dataset.resp; desenhar(); const n = box.querySelector('[name=nome]'); if (n && !n.value) n.focus(); return; }
      const k = b.dataset.mais || b.dataset.menos;
      if (k) {
        lerCampos();
        const d = b.dataset.mais ? 1 : -1;
        if (k === 'criancas') mudarCriancas(st.criancas + d);
        else { st.adultos = Math.max(0, Math.min(30, st.adultos + d)); $id('f-rsvp').adultos.value = st.adultos; }
      }
    };
    box.oninput = (e) => {
      if (e.target.name === 'criancas') { lerCampos(); mudarCriancas(st.criancas); e.target.focus(); }
    };
    box.onchange = (e) => {
      const i = e.target.dataset.idade;
      if (i != null) st.idades[Number(i)] = e.target.value === '' ? null : Number(e.target.value);
      const sxi = e.target.dataset.sexo;
      if (sxi != null) st.sexos[Number(sxi)] = e.target.value || null;
    };
    box.onsubmit = async (e) => {
      e.preventDefault();
      lerCampos();
      const av = $id('aviso');
      av.className = 'aviso';
      if (!st.nome) { av.textContent = 'Escreva seu nome.'; av.classList.add('erro'); box.querySelector('[name=nome]').focus(); return; }
      if (st.resposta !== 'nao' && st.adultos + st.criancas < 1) { av.textContent = 'Informe quantas pessoas vão.'; av.classList.add('erro'); return; }
      if (st.resposta === 'sim' && ctx.lugares && st.adultos + st.criancas > ctx.lugares
        && !confirm(`O convite é para até ${ctx.lugares} pessoas. Enviar com ${st.adultos + st.criancas} mesmo assim?`)) return;
      const id = ctx.convidado ? `${evId}-${ctx.convidado.id}` : (ant && ant.id) || `${evId}-r${idAleatorio()}`;
      const vai = st.resposta !== 'nao';
      const dados = {
        evento: evId, convidado: ctx.convidado ? ctx.convidado.id : null, nome: st.nome, resposta: st.resposta,
        adultos: vai ? st.adultos : 0, criancas: vai ? st.criancas : 0,
        idades: vai && ctx.pedirIdade ? st.idades.slice(0, st.criancas).map((x) => (x == null ? null : x)) : [],
        sexos: vai && ctx.pedirSexo ? Array.from({ length: st.criancas }, (_, i) => st.sexos[i] || null) : [],
        contato: st.contato, mensagem: st.mensagem, presente: vai && st.presente ? st.presente : null, atualizado_em: new Date().toISOString(),
      };
      const btn = box.querySelector('.enviar');
      btn.disabled = true; av.textContent = 'Enviando…';
      try {
        const r = await fetch(`${API}/dados/confirmacoes/${encodeURIComponent(id)}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados),
        });
        if (r.status === 409 && dados.presente && (await r.json().catch(() => ({}))).erro === 'presente já reservado') {
          await recarregarReservas();
          st.presente = '';
          desenhar();
          redesenharPresentes();
          const a = $id('aviso');
          a.textContent = 'O presente escolhido acabou de ser reservado por outra pessoa. Escolha outro ou envie sem presente.';
          a.classList.add('erro');
          return;
        }
        if (r.status === 429) {
          btn.disabled = false;
          av.textContent = 'Muitas respostas enviadas desta conexão agora. Espere alguns minutos e tente de novo.';
          av.classList.add('erro');
          return;
        }
        if (!r.ok) throw new Error(r.status);
        const reg = { ...dados, id, enviado: true };
        lsSet(reg);
        reservas = reservas.filter((x) => x.id !== id);
        if (reg.presente) reservas.push({ id, presente: reg.presente });
        todos('[data-presentes-corpo]').forEach((el) => { el.innerHTML = presentesHtml(ev, id); });
        obrigado(ev, ctx, reg);
      } catch {
        btn.disabled = false;
        av.textContent = 'Não consegui enviar. Verifique a internet e tente de novo.';
        av.classList.add('erro');
      }
    };
    desenhar();
  }

  function obrigado(ev, ctx, reg) {
    const box = $id('rsvp');
    const vai = reg.resposta === 'sim';
    const talvez = reg.resposta === 'talvez';
    const partes = [reg.adultos ? `${reg.adultos} ${reg.adultos === 1 ? 'adulto' : 'adultos'}` : null,
      reg.criancas ? `${reg.criancas} ${reg.criancas === 1 ? 'criança' : 'crianças'}` : null].filter(Boolean).join(' e ');
    const idades = (reg.idades || []).filter((x) => x != null).map((x) => (x === 0 ? 'menos de 1 ano' : `${x} ${x === 1 ? 'ano' : 'anos'}`));
    box.innerHTML = `<div class="feito">
      <span class="ok" aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <h2>${vai ? 'Presença confirmada!' : 'Resposta enviada'}</h2>
      ${(() => { const g = reg.presente && (ev.presentes || []).find((x) => x && x.id === reg.presente); return g ? `<p class="sub">Presente reservado: <strong>${esc(g.nome)}</strong></p>` : ''; })()}
      <p class="sub">${talvez ? `Anotado, ${esc(reg.nome)}: talvez ${esc(partes)}. Se puder, confirme depois por este mesmo link.` : vai ? `${esc(reg.nome)}: ${esc(partes)}${idades.length ? ` (${esc(idades.join(', '))})` : ''}. Até lá!` : `Obrigado por avisar, ${esc(reg.nome)}. Vamos sentir sua falta.`}</p>
      ${ctx.encerrado ? '' : '<button type="button" class="link-btn" id="mudar">Mudar minha resposta</button>'}</div>`;
    if (ctx.encerrado) return;
    $id('mudar').onclick = () => { lsSet({ ...reg, enviado: false }); formRsvp(ev, ctx); atualizarCta(); };
    atualizarCta();
  }

  // Botão Imprimir (sem onclick embutido, que a regra de segurança bloqueia).
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-imprimir]')) window.print(); });
  iniciar();
})();
