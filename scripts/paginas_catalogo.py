#!/usr/bin/env python3
"""Gera uma página estática por espaço e fornecedor do catálogo, para aparecer no Google.

Lê data/locais.json e data/fornecedores.json e escreve:
  locais/<id>.html   página do local (título, preço, capacidade, o que vem, fotos, contato, dados estruturados)
  locais/index.html  índice por categoria
  sitemap.xml        todas as páginas públicas (cadastre no Google Search Console)

O robots.txt só vale na raiz do domínio, por isso não é gerado aqui; console e convite usam <meta name="robots" content="noindex">.

Rode de novo sempre que mudar os dados:  python3 scripts/paginas_catalogo.py
Só usa a biblioteca padrão do Python.
"""
import datetime
import html
import json
import pathlib
import re
import urllib.parse

RAIZ = pathlib.Path(__file__).resolve().parent.parent
BASE = 'https://geisbelly.github.io/giotto-eventi/'
SAIDA = RAIZ / 'locais'
CATS = {
    'espacos': ('Espaços para eventos', 'Espaço para eventos'),
    'buffet': ('Buffet e comida', 'Buffet'),
    'brinquedos': ('Brinquedos e recreação', 'Brinquedos e recreação'),
    'alugueis': ('Aluguéis e barraquinhas', 'Aluguel para festas'),
    'servicos': ('Serviços', 'Serviço para festas'),
}
ORDEM = ['espacos', 'buffet', 'brinquedos', 'alugueis', 'servicos']
e = lambda t: html.escape(str(t if t is not None else ''), quote=True)
maiuscula = lambda t: t[:1].upper() + t[1:]  # só a primeira letra (capitalize() estragaria "R$")


def rotulos_itens():
    """Nomes do que vem incluso, tirados do próprio app (mesmos rótulos da tela)."""
    js = (RAIZ / 'assets' / 'app.js').read_text(encoding='utf-8')
    rot = {}
    for k, v in re.findall(r"\['([a-z_]+)', '([^']+)'", js):
        rot.setdefault(k, v)
    return rot


def brl(v):
    try:
        n = float(v)
    except (TypeError, ValueError):
        return str(v or '')
    s = f'{n:,.2f}'.replace(',', 'X').replace('.', ',').replace('X', '.')
    return 'R$ ' + (s[:-3] if s.endswith(',00') else s)


def data_br(iso):
    try:
        return datetime.date.fromisoformat(str(iso)[:10]).strftime('%d/%m/%Y')
    except ValueError:
        return ''


def foto_media(url):
    """Versão média (720 px) das fotos locais, gerada por scripts/miniaturas.py."""
    u = str(url or '')
    if re.match(r'^fotos/.+\.jpe?g$', u, re.I) and not re.search(r'\.[mp]\.jpe?g$', u, re.I):
        m = re.sub(r'\.(jpe?g)$', r'.m.\1', u, flags=re.I)
        if (RAIZ / m).exists():
            return m
    return u


def precos_de(l):
    vals = [p['valor'] for p in (l.get('precos') or []) if isinstance(p.get('valor'), (int, float))]
    vals += [o['valor'] for o in (l.get('objetos') or []) if isinstance(o, dict) and isinstance(o.get('valor'), (int, float))]
    return sorted(vals)


def itens_txt(l, rot):
    out = []
    for k, v in (l.get('itens') or {}).items():
        if not v:
            continue
        nome = rot.get(k, k.replace('_', ' ').capitalize())
        out.append(f'{v} {nome.lower()}' if isinstance(v, (int, float)) and not isinstance(v, bool) else nome)
    return out


def zap(n):
    d = re.sub(r'\D', '', str(n or ''))
    if not d:
        return ''
    return 'https://wa.me/' + (d if len(d) > 11 else '55' + d)


def insta(i):
    u = str(i or '').strip()
    if not u:
        return ''
    if u.startswith('http'):
        return u
    return 'https://www.instagram.com/' + u.lstrip('@').strip('/') + '/'


def pagina(l, cat, rot, irmaos):
    nome_cat, singular = CATS.get(cat, ('Catálogo', 'Fornecedor para festas'))
    esp = cat == 'espacos'
    nome = l.get('nome') or 'Sem nome'
    tipo = l.get('tipo') or (l.get('subtipos') or [singular])[0]
    onde = l.get('bairro') or l.get('atende_em') or 'Palmas'
    vals = precos_de(l)
    preco = f'a partir de {brl(vals[0])}' if vals else 'valor sob consulta'
    cap = l.get('capacidade')
    itens = itens_txt(l, rot)
    desc = (f'{nome}: {tipo.lower()} em {onde}, Palmas (TO). {maiuscula(preco)}'
            + (f', até {cap} pessoas' if esp and cap else '')
            + (f'. Inclui {", ".join(i.lower() for i in itens[:5])}' if itens else '')
            + '. Compare com outros e planeje sua festa no Giotto Eventi.')[:300]
    titulo = f'{nome}: {tipo} em {onde}, Palmas | Giotto Eventi'
    fotos = [f for f in (l.get('fotos') or []) if isinstance(f, dict) and f.get('url')][:6]
    img = BASE + foto_media(fotos[0]['url']) if fotos and not fotos[0]['url'].startswith('http') else (fotos[0]['url'] if fotos else BASE + 'assets/img/og-site.jpg')
    c = l.get('coordenadas') or {}
    url = f'{BASE}locais/{l["id"]}.html'
    ld = {
        '@context': 'https://schema.org', '@type': 'EventVenue' if esp else 'LocalBusiness', 'name': nome, 'url': url,
        'description': desc, 'image': img,
        'address': {'@type': 'PostalAddress', 'streetAddress': l.get('endereco') or onde, 'addressLocality': 'Palmas', 'addressRegion': 'TO', 'addressCountry': 'BR'},
    }
    if vals:
        ld['priceRange'] = brl(vals[0]) if len(vals) == 1 or vals[0] == vals[-1] else f'{brl(vals[0])} a {brl(vals[-1])}'
    if esp and cap:
        ld['maximumAttendeeCapacity'] = cap
    if isinstance(c.get('lat'), (int, float)) and isinstance(c.get('lng'), (int, float)):
        ld['geo'] = {'@type': 'GeoCoordinates', 'latitude': c['lat'], 'longitude': c['lng']}
    if insta(l.get('instagram')):
        ld['sameAs'] = [insta(l.get('instagram'))]
    rota = (f'https://www.google.com/maps/dir/?api=1&destination={c["lat"]},{c["lng"]}' if 'geo' in ld
            else 'https://www.google.com/maps/search/?api=1&query=' + urllib.parse.quote(nome + ' Palmas TO'))
    galeria = ''.join(f'<figure><img src="../{e(foto_media(f["url"]))}" alt="{e(f.get("legenda") or "Foto de " + nome)}" loading="lazy" width="720">'
                      f'<figcaption>{e(f.get("legenda") or "")}{" · Foto: " + e((f.get("credito") or {}).get("nome")) if (f.get("credito") or {}).get("nome") else ""}</figcaption></figure>'
                      for f in fotos if not str(f['url']).startswith('http'))
    linhas_preco = ''.join(
        f'<li><strong>{e(brl(p.get("valor")) if isinstance(p.get("valor"), (int, float)) else (p.get("valor") or "Sob consulta"))}</strong>'
        f'{" <small>" + e(p.get("unidade")) + "</small>" if p.get("unidade") else ""}'
        f'{"<span>" + e(p.get("condicao")) + "</span>" if p.get("condicao") else ""}{"<span>Inclui: " + e(p.get("inclui")) + "</span>" if p.get("inclui") else ""}</li>'
        for p in (l.get('precos') or []))
    linhas_obj = ''.join(
        f'<li><strong>{e(o.get("nome") or o.get("tipo"))}</strong><span>{e(brl(o["valor"]) if isinstance(o.get("valor"), (int, float)) else (o.get("valor") or "Sob consulta"))}'
        f'{" · " + e(o.get("unidade")) if o.get("unidade") else ""}</span></li>'
        for o in (l.get('objetos') or []) if isinstance(o, dict))
    taxas = ''.join(f'<li>{e(t.get("nome"))}: {e(brl(t.get("valor")) if isinstance(t.get("valor"), (int, float)) else t.get("valor"))}</li>' for t in (l.get('taxas') or []))
    horarios = ''.join(f'<li><strong>{e(h.get("dias"))}</strong>: {e(h.get("horario"))}</li>' for h in (l.get('horarios') or []))
    contatos = ''.join(x for x in [
        f'<a class="btn zap" href="{e(zap(l.get("whatsapp")))}" target="_blank" rel="noopener nofollow">WhatsApp</a>' if zap(l.get('whatsapp')) else '',
        f'<a class="btn" href="{e(insta(l.get("instagram")))}" target="_blank" rel="noopener nofollow">Instagram</a>' if insta(l.get('instagram')) else '',
        f'<a class="btn" href="{e(rota)}" target="_blank" rel="noopener nofollow">Como chegar</a>' if esp else '',
    ] if x)
    rel = ''.join(f'<li><a href="{e(x["id"])}.html">{e(x.get("nome"))}</a> <small>{e(x.get("bairro") or x.get("atende_em") or "")}</small></li>' for x in irmaos)
    ld_txt = json.dumps(ld, ensure_ascii=False).replace('</', '<\\/')
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="script-src 'self' https://cdnjs.cloudflare.com; object-src 'none'; base-uri 'self'">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>{e(titulo)}</title>
  <meta name="description" content="{e(desc)}">
  <link rel="canonical" href="{e(url)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Giotto Eventi">
  <meta property="og:locale" content="pt_BR">
  <meta property="og:title" content="{e(nome)} · {e(nome_cat)} em Palmas">
  <meta property="og:description" content="{e(desc)}">
  <meta property="og:image" content="{e(img)}">
  <meta property="og:url" content="{e(url)}">
  <meta name="theme-color" content="#faf7f2">
  <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='14' fill='%23b4781f'/><path d='M32 14l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z' fill='%23fff'/></svg>">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,650&family=Inter:wght@400;500;600&display=swap">
  <script src="../assets/tema.js?v=1"></script>
  <link rel="stylesheet" href="../assets/style.css">
  <link rel="stylesheet" href="../assets/paginas.css?v=1">
  <script type="application/ld+json">{ld_txt}</script>
</head>
<body class="doc-pagina">
  <header class="doc-topo">
    <a class="marca" href="../#inicio"><span class="marca-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.3 9.2l6.1-.6z"/></svg></span><span class="marca-txt">Giotto Eventi</span></a>
    <button class="btn-tema" type="button" data-tema-alternar aria-label="Mudar o tema"></button>
  </header>
  <main class="doc pl">
    <nav class="pl-trilha" aria-label="Você está em"><a href="../#inicio">Início</a> › <a href="index.html#{e(cat)}">{e(nome_cat)}</a> › <span>{e(nome)}</span></nav>
    <h1>{e(nome)}</h1>
    <p class="pl-meta">{e(tipo)} · {e(onde)}, Palmas (TO){f" · até {cap} pessoas" if esp and cap else ""}</p>
    <div class="pl-preco"><span>{e(maiuscula(preco))}</span>{" <small>" + e((l.get("precos") or [{}])[0].get("unidade") or "") + "</small>" if vals and (l.get("precos") or [{}])[0].get("unidade") else ""}</div>
    <p class="pl-cta"><a class="btn primario grande" href="../#local/{e(l["id"])}">Ver no Giotto Eventi e comparar</a></p>
    {f'<div class="pl-fotos">{galeria}</div>' if galeria else ''}
    {f'<h2>Sobre</h2><p>{e(l.get("descricao"))}</p>' if l.get('descricao') else ''}
    {f'<h2>{"O que vem no aluguel" if esp else "O que está incluso"}</h2><ul class="pl-itens">' + ''.join(f'<li>{e(i)}</li>' for i in itens) + '</ul>' if itens else ''}
    {f'<h2>Valores</h2><ul class="pl-precos">{linhas_preco}</ul>' if linhas_preco else ''}
    {f'<h2>Opções e valores</h2><ul class="pl-precos">{linhas_obj}</ul>' if linhas_obj else ''}
    {f'<h2>Taxas</h2><ul>{taxas}</ul>' if taxas else ''}
    {f'<h2>Horários de uso</h2><ul>{horarios}</ul>' if horarios else ''}
    {f'<h2>Pagamento</h2><p>{e(l.get("pagamento"))}</p>' if l.get('pagamento') else ''}
    {f'<h2>Onde fica</h2><p>{e(l.get("endereco"))}</p>' if l.get('endereco') else ''}
    {f'<h2>Contato</h2><p class="pl-contatos">{contatos}</p>' if contatos else ''}
    <p class="pl-aviso">Dados de páginas públicas e de conversas com o {"local" if esp else "fornecedor"}, conferidos em {e(data_br(l.get("conferido_em")))}. Valores mudam conforme dia, temporada e pacote: confirme antes de fechar.</p>
    <section class="pl-plano"><h2>Planeje a festa no Giotto Eventi</h2>
      <p>Compare {e(nome_cat.lower())} lado a lado, monte o orçamento e mande o convite com confirmação de presença. Planejar é grátis.</p>
      <p><a class="btn primario" href="../#local/{e(l["id"])}">Abrir {e(nome)} no app</a> <a class="btn" href="../#inicio">Conhecer o Giotto Eventi</a></p></section>
    {f'<h2>Outros em {e(nome_cat.lower())}</h2><ul class="pl-rel">{rel}</ul>' if rel else ''}
    <p class="doc-pe"><a href="index.html">Todos os espaços e fornecedores</a> · <a href="../termos.html">Termos de uso</a> · <a href="../privacidade.html">Privacidade</a></p>
  </main>
</body>
</html>
'''


def indice(grupos):
    secoes = ''.join(
        f'<section id="{k}"><h2>{e(CATS[k][0])} <small>{len(ls)}</small></h2><ul class="pl-rel">'
        + ''.join(f'<li><a href="{e(l["id"])}.html">{e(l.get("nome"))}</a> <small>{e(l.get("bairro") or l.get("atende_em") or "")}'
                  f'{" · a partir de " + brl(precos_de(l)[0]) if precos_de(l) else ""}</small></li>' for l in ls)
        + '</ul></section>' for k, ls in grupos if ls)
    total = sum(len(ls) for _, ls in grupos)
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="script-src 'self' https://cdnjs.cloudflare.com; object-src 'none'; base-uri 'self'">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Espaços e fornecedores para festas em Palmas (TO) | Giotto Eventi</title>
  <meta name="description" content="{total} espaços, buffets, brinquedos e aluguéis para festas em Palmas (TO), com preço, capacidade e o que vem incluso. Compare e planeje grátis no Giotto Eventi.">
  <link rel="canonical" href="{BASE}locais/">
  <meta property="og:title" content="Espaços e fornecedores para festas em Palmas">
  <meta property="og:image" content="{BASE}assets/img/og-site.jpg">
  <meta name="theme-color" content="#faf7f2">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,650&family=Inter:wght@400;500;600&display=swap">
  <script src="../assets/tema.js?v=1"></script>
  <link rel="stylesheet" href="../assets/style.css">
  <link rel="stylesheet" href="../assets/paginas.css?v=1">
</head>
<body class="doc-pagina">
  <header class="doc-topo">
    <a class="marca" href="../#inicio"><span class="marca-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.3 9.2l6.1-.6z"/></svg></span><span class="marca-txt">Giotto Eventi</span></a>
    <button class="btn-tema" type="button" data-tema-alternar aria-label="Mudar o tema"></button>
  </header>
  <main class="doc pl">
    <h1>Espaços e fornecedores para festas em Palmas</h1>
    <p class="doc-lead">{total} opções com preço, capacidade e o que vem incluso. Para comparar lado a lado, montar o orçamento e mandar o convite, <a href="../#inicio">use o Giotto Eventi</a>. É grátis para planejar.</p>
    <nav class="doc-indice" aria-label="Categorias">{''.join(f'<a href="#{k}">{e(CATS[k][0])}</a>' for k, ls in grupos if ls)}</nav>
    {secoes}
    <p class="doc-pe"><a href="../#inicio">Início</a> · <a href="../termos.html">Termos de uso</a> · <a href="../privacidade.html">Privacidade</a></p>
  </main>
</body>
</html>
'''


def main():
    rot = rotulos_itens()
    locais = json.loads((RAIZ / 'data' / 'locais.json').read_text(encoding='utf-8'))['locais']
    forn = json.loads((RAIZ / 'data' / 'fornecedores.json').read_text(encoding='utf-8'))['itens']
    todos = [(l, 'espacos') for l in locais] + [(f, f.get('cat') or 'servicos') for f in forn]
    todos = [(l, c) for l, c in todos if l.get('id') and re.fullmatch(r'[a-z0-9-]+', l['id']) and not l.get('removido')]
    SAIDA.mkdir(exist_ok=True)
    validos = set()
    grupos = []
    for cat in ORDEM:
        ls = sorted([l for l, c in todos if c == cat], key=lambda x: (x.get('nome') or '').lower())
        grupos.append((cat, ls))
        for l in ls:
            irmaos = [x for x in ls if x['id'] != l['id']]
            irmaos = sorted(irmaos, key=lambda x: (x.get('bairro') != l.get('bairro'), (x.get('nome') or '').lower()))[:6]
            (SAIDA / f'{l["id"]}.html').write_text(pagina(l, cat, rot, irmaos), encoding='utf-8')
            validos.add(f'{l["id"]}.html')
    (SAIDA / 'index.html').write_text(indice(grupos), encoding='utf-8')
    for velho in SAIDA.glob('*.html'):  # local que saiu dos dados: a página some também
        if velho.name not in validos and velho.name != 'index.html':
            velho.unlink()
    hoje = datetime.date.today().isoformat()
    urls = [(BASE, hoje), (BASE + 'locais/', hoje), (BASE + 'termos.html', None), (BASE + 'privacidade.html', None)]
    urls += [(f'{BASE}locais/{l["id"]}.html', str(l.get('conferido_em') or '')[:10] or None) for l, _ in todos]
    sm = ''.join(f'  <url><loc>{e(u)}</loc>{f"<lastmod>{d}</lastmod>" if d else ""}</url>\n' for u, d in urls)
    (RAIZ / 'sitemap.xml').write_text(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{sm}</urlset>\n', encoding='utf-8')
    print(f'{len(validos)} páginas de locais, índice e sitemap.xml ({len(urls)} endereços).')


if __name__ == '__main__':
    main()
