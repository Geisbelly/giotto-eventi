# Giotto Eventi

Catálogo para eventos em Palmas em cinco seções: **Espaços**, **Buffet e comida**, **Brinquedos e recreação**, **Serviços** (foto, DJ, decoração, cerimonial…) e **Aluguéis e barraquinhas** (pipoca, algodão-doce, food truck, mesas, tendas…). Cada cadastro tem valores com condição, o que está incluso, detalhes da categoria, pagamento, cancelamento, contato e fotos. Dá para avaliar cada opção (nota por critério, prós, contras, orçamento recebido) e comparar até 4 lado a lado.

Tocar num brinquedo ou item abre a ficha dele (foto, valor, descrição, tempo de uso, quem aluga e as outras lojas que têm o mesmo), não a da loja. No evento, Brinquedos e Aluguéis guardam o brinquedo escolhido (`escolhas[].obj` = nome do item na empresa), não só a locadora.

Em **Brinquedos** e **Aluguéis** o cadastro é por empresa, com a lista do que ela aluga (cada brinquedo ou item com tipo, valor, quantidade e observação). O catálogo mostra essas seções **por empresa** ou **por brinquedo/item**, e o filtro de tipo encontra as empresas que têm aquele objeto.

As fotos de espaços que vieram do Google Maps ficam em `fotos/<id>/maps-N.jpg`. Cada foto guarda o crédito (`credito.nome` e `credito.url`), e a ficha do espaço mostra "Fotos: Google Maps" com link para a página de origem.

A ficha também mostra um mapa (OpenStreetMap) com o ponto em `coordenadas` e, se a pessoa permitir, a distância em linha reta até onde ela está. A posição fica só na memória da aba: não é salva nem enviada. `coordenadas.aprox: true` marca pontos que só acertam a quadra.

**Meus eventos** organiza o planejamento: data, horário, para quem, quem organiza, convidados, tema, orçamento e descrição. Em cada evento você adiciona as opções de cada categoria, marca com a estrela as melhores e acompanha valor combinado, pago e vencimentos, um orçamento detalhado (itens como lembrancinhas e doces ficam em rascunho e só contam como gasto depois de aprovados), tarefas com prazo e cronograma do dia, tudo numa página só (com versão para imprimir).

Os campos de cada categoria vieram da pesquisa em [docs/pesquisa-atributos.md](docs/pesquisa-atributos.md).

Site: https://geisbelly.github.io/giotto-eventi/ (o endereço antigo, `geisbelly.github.io/locais-eventos-palmas/`, redireciona para cá, inclusive os links de convite já enviados)

## Contas e cobrança por evento

O site funciona como um serviço: cada pessoa cria a **própria conta** (nome, e-mail e senha) e só vê os próprios eventos e avaliações. Ver o catálogo não pede login; cadastrar ou editar um local pede conta, e excluir do catálogo é só da administração.

Criar e planejar um evento é grátis. O evento nasce como **rascunho**: o convite abre só para quem organiza, com a faixa "Rascunho". Para publicar, a pessoa paga a taxa por **PIX** (a chave aparece na página do evento) e toca em **Já paguei**. A administração confere o extrato no **console de admin** (`admin.html`) e toca em **Publicar**; a partir daí os convidados abrem o convite e respondem. Eventos criados antes das contas seguem publicados como legado, e os links já enviados continuam funcionando.

O console de admin tem o resumo (recebido, PIX a conferir, eventos publicados e em rascunho), os avisos de PIX a conferir, os eventos (publicar, despublicar, trocar o dono), as contas (bloquear, tornar admin, definir nova senha) e o histórico de pagamentos. Vira admin quem se cadastra ou entra com um e-mail listado em `ADMIN_EMAILS`. A chave de edição antiga ainda entra (em "Tenho a chave de edição antiga") e vale como admin.

O convite abre com um **envelope animado**: o convidado toca no selo de cera com um sol, o lacre parte, a aba abre e o cartão sai do envelope (com o nome do convidado quando o link é personalizado). Usa as cores e a fonte do próprio convite, aparece uma vez por visita, tem botão Pular, não aparece em links direto para uma página (`#presentes`, `#avisos`…) nem para quem pediu menos movimento no aparelho, e pode ser desligado no editor (`convite.envelope`). O convite tem uma página de **avisos e instruções** (`convite.avisos`, um por linha, e `convite.avisos_titulo`), aberta por um botão em destaque; no modelo próprio o botão vai onde estiver `{{avisos}}`. A **sugestão de presente** também é uma página (`#presentes`, título em `convite.presente_titulo`, HTML próprio em `convite.presentes_modelo_html`): o convite mostra só o botão, e a página tem a dica e a lista com **Reservar** em cada item. Quem já respondeu reserva, troca ou desiste ali mesmo; quem ainda não respondeu escolhe o presente e é levado à confirmação com ele já marcado. Também dá para criar **outras páginas** (`convite.paginas`: título, conteúdo uma linha por item, formato lista, lista numerada ou texto), cada uma com endereço próprio (`#programacao`, `#cardapio`…) e botão no convite (`{{paginas}}` no modelo próprio). As páginas herdam o fundo, as cores e a fonte do convite; para um design livre há o HTML comum das páginas (`convite.modelo_paginas`) e o HTML de cada página (`modelo_html`, ou `convite.avisos_modelo_html` para os avisos), com os campos `{{titulo}}`, `{{conteudo}}`, `{{voltar}}`, `{{evento}}`, `{{quando}}` e os do convite. Tirar um convidado da lista também apaga a resposta dele.

No convite, a contagem regressiva (`{{faltam}}`) mostra dias, horas e minutos até o começo da festa e se atualiza sozinha. Logo depois dela vem o botão **Confirmar presença** (`{{botao_confirmar}}` no modelo próprio; sem o campo, ele entra depois da contagem) e, enquanto a confirmação não aparece na tela, uma barra fixa embaixo leva até ela. Depois que a pessoa responde, o botão vira **Ver minha resposta** e a barra some.

Os eventos têm contatos, lista de convidados, idades, orçamento e gastos, por isso a API só entrega e grava um evento e a lista de respostas dele para a conta dona do evento (ou para o admin). Ao sair da conta, o site some com a cópia que o navegador tenha guardado. O convite usa `GET /convite/:evento`, que devolve só o que o convidado vê: título, data, horário, tema, quem organiza, os campos do convite, os presentes (com quais já foram reservados, sem dizer por quem) e, quando o link traz `c=`, o nome e os lugares daquele convidado. O convidado grava a própria resposta sem login, mas só para um evento publicado, sem excluir e sem mudar de evento. Em rascunho, a API devolve 402 para quem não é o dono, e o convite avisa que ainda não foi publicado. Cada presente fica com uma pessoa só: se outra resposta do mesmo evento já tem aquele presente, a API recusa (409) e o convite avisa para escolher outro. Não existe modo de salvar só no aparelho; o navegador guarda apenas uma cópia para reenviar se a conexão cair.

## Experiência do cliente

- **Página inicial** (`#inicio`, e o endereço sem nada para quem não entrou): explica o serviço, o passo a passo e o preço (lido de `/config`), com "Criar conta grátis" e "Ver o catálogo sem cadastro". Quem tem conta abre direto no catálogo.
- **Criar conta / Entrar:** uma tela, com "Mostrar" na senha. Depois de criar a conta, o **primeiro evento guiado** pergunta tipo, nome, data e quantas pessoas, e abre o evento pronto para planejar.
- **Publicar o convite** (na página do evento em rascunho): etapas Pagar o Pix → Conferência → Publicado, valor, chave Pix com "Copiar", "Já paguei", "Ver a prévia" e a lista "O convite está pronto para sair?". Em conferência a página se atualiza sozinha a cada minuto, tem "Mandar o comprovante" (WhatsApp) e "Avisei por engano". Ao publicar aparece "Mandar os convites".
- **Gestão do evento:** cabeçalho compacto (data, local e quantos dias faltam em etiquetas, com Ver convite e Editar no topo). O **Resumo** mostra o **Próximo passo** (a pendência mais urgente de "O que falta agora", com o botão que resolve) e as seções em lista, cada uma com a situação: fornecedores escolhidos, confirmados e sem resposta, convite publicado e prazo, orçamento e próximo pagamento, tarefas feitas e atrasadas. No celular cada seção abre com "← Resumo" no topo; no computador as seções ficam num menu lateral. O Orçamento abre com um resumo (total combinado e previsto, barra pago / a pagar / livre ou quanto passou, e quanto sai por convidado), depois **Para pagar** (o que falta pagar em ordem de vencimento, com "Paguei"), **Ainda pesquisando** (itens em rascunho, fora da conta, com "Aprovar") e **Todos os itens**; no celular, "Adicionar gasto" fica fixo embaixo, e o Convite se divide em **Compartilhar** e **Personalizar**. Em **Convidados**, os quatro números (vão, talvez, não vão, sem resposta) são o filtro (tocar de novo volta para todos); uma faixa avisa quantos não responderam e quantos ainda não receberam o link, com **Lembrar todos**; no celular, "Adicionar convidado" e "Colar lista" ficam fixos acima da barra de baixo. Tocar em **Enviar** ou num lembrete guarda a data (`convidados[].enviado_em` e `lembrado_em`), e cada convidado sem resposta mostra "link enviado em …", "lembrado em …" ou "link ainda não enviado". No lembrete, quem ainda não recebeu o link recebe o convite em vez do lembrete.
- **Sua conta:** eventos com a situação de cada um (Rascunho, Pix em conferência, Publicado), trocar senha, ajuda pelo WhatsApp e sair.
- **Convite ainda não publicado:** o convidado vê um envelope lacrado e uma explicação, em vez de uma mensagem de erro.
- **Console de admin:** abre em **Hoje**, com os números e os Pix a conferir em cartões (valor, há quanto tempo, quem avisou, data da festa), com "Pix chegou: publicar" e "Não chegou". No celular, as tabelas de Eventos, Contas e Pagamentos viram um cartão por linha, com o nome de cada coluna ao lado do valor e os botões embaixo, sem rolar de lado.
- Opcionais no Worker: `SUPORTE_WHATSAPP` (mostra os botões de WhatsApp) e `PRAZO_CONFERENCIA` (ex.: "1 dia útil"). Sem eles, esses trechos não aparecem.

## Fornecedores do evento

Abre com o resumo: "3 de 5 categorias resolvidas", combinado e pago com os fornecedores, e quantos escolhidos ainda estão sem valor. Em cada categoria os **escolhidos** vêm primeiro, com a situação num seletor (Escolhido, Reservado, Contratado, Voltar para opções, Descartar) e o dinheiro ("R$ 2.400 · R$ 1.560 pago · saldo até 21/12") ou o aviso "Falta o valor combinado". As **outras opções** ficam em linhas curtas com **Escolher**, recolhidas quando a categoria já tem um escolhido. Categoria vazia vira uma linha só, com **Ver opções**.

## Escolher fornecedores para um evento

Em Fornecedores, cada categoria tem **Ver opções no catálogo**: abre o catálogo daquela categoria, com todos os filtros (em espaços, já filtrado pela quantidade de pessoas do evento), e uma faixa fixa embaixo: "Escolhendo buffet para Festa X · 2 opções no evento", com **Comparar** e **Voltar ao evento**. Nesse modo os cartões (e os itens na visão por brinquedo/item, e a ficha) têm **Adicionar ao evento** / **No evento** com um toque. "Voltar ao evento" abre Fornecedores na categoria. No evento, cada opção tem o botão **Escolher** / **Escolhido** (no lugar da estrela), e categorias com duas opções ou mais têm **Comparar**. O "+" ao lado do nome da categoria continua abrindo a lista rápida. O modo fica guardado só na aba (`sessionStorage` `lep.escolhendo`). Categorias sem nenhum cadastro somem do topo do catálogo.

## Comida e lembrancinhas

Abre com "Calculado para N pessoas" e a escolha da base (automático, previsto, confirmados, confirmados + talvez). **Comida e bebida** aparece em cartões (número grande e detalhe: "800 unid." / "8 centos"), com **Copiar lista** e **Mandar no WhatsApp**. **Lembrancinhas e itens** viram linhas compactas (nome, tipo e para quem, quantidade, custo e a situação para trocar ali mesmo); "Editar" abre os campos, item novo já abre aberto, e quando falta idade ou sexo das crianças a linha avisa. O cabeçalho mostra "1 de 3 itens prontos · R$ X". Sem itens, as sugestões prontas aparecem como cartões; mesas e a pergunta de menino ou menina ficam em "Ajustes".

## Abertura do convite

Em **Convite → Personalizar → Abertura do convite**, quem organiza escolhe o que o convidado vê antes do convite:

| Tipo | Como é |
|---|---|
| Envelope (padrão) | o convidado toca no selo de cera, a aba abre e o cartão sai |
| Cortina | cortina de teatro que se abre e revela o cartão |
| Caixa de presente | a tampa voa e sai confete |
| Cartão que abre | a capa abre como um livro |
| Confete | chuva de confete em volta do cartão |
| Gol | a bola é chutada e entra na rede (GOL! e confete), o envelope sai do gol e, ao tocar, o lacre-bola salta e o cartão sai; gramado, trave, envelope, frases e cartão seguem a cor do convite |
| Meu HTML | HTML e CSS próprios, com `@keyframes` |
| Imagem ou GIF | link de GIF, WebP, PNG ou SVG animado (ou `data:image`) |
| Vídeo | link de MP4 ou WebM; começa sem som e abre o convite ao terminar ou ao tocar |
| Sem abertura | o convite abre direto |

Nas aberturas prontas dá para escolher o **símbolo do carimbo** (selo de cera). No Envelope e na Gol ele é o lacre que se toca; na Cortina (no meio do pano), na Caixa de presente (na frente), no Cartão que abre (na capa) e no Confete (em cima do cartão) é opcional e começa "Sem carimbo". Símbolos: sol, coração, estrela, bola, coroa, flor, balão, bolo, lua, alianças, música, presente, pezinho, patinha, arco-íris, cruz, formatura, ou letras/emoji (até 3). Os desenhos ficam em `assets/selos.js` (usado pelo editor e pelo convite); na Gol, "Bola" mantém a bola de futebol de verdade. Dados: `convite.abertura.selo` e `convite.abertura.selo_texto`.

As aberturas prontas usam as cores e a fonte do convite. Todas têm o botão "Pular", abrem com Enter e pulam com Esc. Também são puladas quando o celular pede menos movimento, e aparecem uma vez por visita. Se a imagem ou o vídeo não carregar, o convite abre direto. O botão **Ver a abertura** abre o convite com `?abertura=1`, que mostra a abertura de novo.

**HTML próprio:**
- campos: `{{titulo}}`, `{{convidado}}`, `{{quando}}`, `{{data}}`, `{{hora}}` e `{{local}}`;
- o elemento marcado com `data-abrir` é o que o convidado toca (sem ele, a tela toda abre);
- quando o convidado toca, a tela ganha a classe `abrindo`; a animação de saída é escrita como `.abrindo .algo { … }` e dura o tempo configurado (padrão 1.200 ms);
- o HTML passa pela mesma limpeza das páginas do convite (sem scripts) e é montado sem ser relido como texto;
- exemplo em `modelos/abertura-exemplo.html` (balões), carregado pelo botão "Usar o exemplo".

Dados: `convite.abertura = { tipo, dica, html, duracao, midia }`. Convites antigos com `envelope: false` continuam sem abertura.

## Usar como modelo

Na janela de editar o evento (lápis), o botão **Usar como modelo** cria um evento novo em rascunho, com o nome "(novo)" e a edição já aberta para trocar nome e data.

| Copia | Não copia |
|---|---|
| convite inteiro: textos, aparência, HTML próprio, abertura, páginas | data e prazo de resposta |
| fornecedores, como opções a confirmar | valores combinados, pagamentos e fornecedores descartados |
| orçamento previsto e itens do orçamento, sem pagamento | convidados e respostas |
| presentes e lembrancinhas, até o limite do plano grátis | tarefas e cronograma (fechados no rascunho) |
| tipo, horário, mesas e observações | |

## Organizar junto

No Resumo do evento, a seção **Quem organiza** permite que quem criou o evento chame outras contas pelo e-mail (até 5). A pessoa precisa ter conta.
- Quem é adicionado vê e edita o evento pela própria conta (convidados, orçamento, convite, tarefas, aviso de Pix). Em Meus eventos, o cartão mostra "organizando junto".
- Só quem criou adiciona ou tira pessoas; quem foi adicionado pode **sair do evento**. O plano e a publicação continuam sendo do evento.
- Na API, a tabela `organizadores` (criada sozinha) entra em `gereEvento`. Todas as regras de acesso valem para quem organiza junto, e só para essa pessoa.
- Rotas: `GET/POST /organizadores/:evento` e `POST /organizadores/:evento/remover`.
- Ao excluir uma conta, as participações dela também somem.
- **Por link:** em vez do e-mail, quem criou pode tocar em **Chamar por link** e mandar pelo WhatsApp. Quem abre `#organizar/<código>` entra na conta (ou cria uma na hora) e já cai no evento.
  - O link vale 7 dias e pode ser usado por mais de uma pessoa, até o limite de 5.
  - **Cancelar links já enviados** invalida todos os links do evento; quem já entrou continua.
  - A API guarda só o SHA-256 do código (tabela `convites_org`, criada sozinha).
  - Rotas: `POST /organizadores/:evento/link`, `POST /organizadores/:evento/link/cancelar` e `POST /organizar/aceitar`.

## Presentes: desmarcar e liberar

- **Convidado, antes de confirmar presença:** o presente escolhido aparece como "Escolhido", com o botão **Desmarcar**, na lista de presentes e no formulário de confirmação ("Presente escolhido: … Desmarcar").
- **Convidado, depois de confirmar:** "Você reservou", com o botão **Desmarcar**. O presente volta a ficar livre para os outros na hora.
- **Quem organiza:** em Convite → Personalizar → Presentes, cada presente reservado mostra "Reservado por …" e o botão **Liberar**, que tira a reserva daquele convidado. É bom avisar quem tinha reservado.

## Respostas novas ao convite

Quando alguém responde o convite, o cartão do evento em Meus eventos mostra "N respostas novas ao convite". Tocar nele abre Convidados com as respostas novas destacadas, com a etiqueta "nova". Depois de ver, o selo some.
- Só contam respostas que chegaram pelo convite; as lançadas por quem organiza ficam de fora.
- A marca do que já foi visto fica no aparelho (`lep.rsvp.vistas.v1`). Na primeira vez, as respostas que já existiam contam como vistas.
- As respostas são buscadas ao abrir Meus eventos, ao voltar para o site e a cada 2 minutos.
- No app instalado, o ícone mostra o total de respostas novas, quando o celular permite.

## Preços

**Eventos de clientes e da administração.** No console, a aba Eventos tem duas partes: **Eventos dos clientes** (dono com conta de cliente) e **Eventos da administração** (dono com conta de admin, com a etiqueta "admin", e os antigos sem dono). Na aba Hoje, "Últimos eventos de clientes", "Rascunhos de clientes · possíveis vendas" e "Contas de clientes" contam só clientes. A aba Contas também separa **Contas de clientes** e **Administradores** (a sua conta aparece como "(você)"); "Tornar admin" e "Tirar admin" passam a conta de um lado para o outro. A API manda `grupo: cliente | admin` em `/admin/eventos` e `eventos.clientes` em `/admin/resumo`.

**Taxa para publicar.** O admin muda no console, na aba Hoje, em "Taxa para publicar" (de R$ 1,00 a R$ 10.000,00). Vale na hora para os eventos que ainda vão ser pagos, e aparece em todo o site: ele busca a taxa ao abrir (inclusive na página inicial), de novo ao voltar para a aba, e guarda a última no aparelho para já abrir com o valor certo; "Voltar para R$ …" tira o ajuste e volta ao `PRECO_EVENTO_CENTAVOS` do `wrangler.toml`. Na aba Eventos, o botão **Taxa** dá um valor só para um evento (desconto, por exemplo); vazio volta para a taxa geral. Se já houver um aviso de "Já paguei" pendente, ele passa a valer o valor novo. Para liberar de graça, use Publicar.
- O ajuste geral fica na tabela `ajustes` e o de cada evento em `eventos_conta.preco_centavos`. A API cria os dois sozinha na primeira vez, sem precisar rodar o `schema.sql`.

**Preço do catálogo em cada evento.** Cada evento tem o seu orçamento, então o valor que uma loja passou para uma festa fica no evento, não no catálogo. No lápis de cada opção, "Valor para este evento" (depois de escolhida, "Valor combinado") guarda esse valor, com o preço da loja de dica no campo. Ele aparece no lugar do preço da loja:
- na lista de opções do evento ("R$ 1.100 para este evento");
- no catálogo, ao escolher para o evento, em destaque acima do preço da loja;
- no item da loja e em "Nos seus eventos", no detalhe de cada local;
- no Comparar, numa linha "Para <evento>", com o menor em verde.

Também dá para digitar esse valor no próprio catálogo: escolhendo para um evento ("Ver opções" na página dele), o detalhe de cada loja e de cada item tem o campo **Valor para <evento>**. Ele grava no evento; se a loja ou o item ainda não está nele, entra como opção com aquele valor. Apagar o campo tira só o valor.

Opção ainda não escolhida não entra no combinado do orçamento; só conta depois de escolhida. Mas o orçamento mostra uma **previsão**: o combinado mais a opção mais barata de cada categoria que ainda não tem fornecedor escolhido (só opções com valor; descartadas ficam de fora), dizendo se cabe no previsto ou quanto passa e quais opções entraram na conta. Some quando todas as categorias com opções estão escolhidas. O valor digitado numa opção já aparece na linha dela e na previsão, sem recarregar.

## Pagamento por Pix (QR Code e copia e cola)

Na tela de publicar, o organizador vê um **QR Code** e o botão **Copiar Pix copia e cola**. Os dois seguem o padrão do Banco Central (BR Code estático) e já levam:
- o valor da taxa daquele evento (veja Preços, abaixo);
- o nome de quem recebe (`PIX_NOME`, sem acento, até 25 letras), com cidade PALMAS;
- um **código do evento** (`GIOTTO` + 6 letras ou números) no campo de identificação.

No console de admin, cada aviso de "Já paguei" mostra o mesmo código, para bater com o extrato. A chave crua continua disponível em "Prefere usar a chave Pix?".

A chave em `PIX_CHAVE` é convertida para o formato que o Banco Central pede:
- e-mail e chave aleatória ficam como estão;
- CPF e CNPJ ficam só com números;
- celular ganha `+55`.

Um número de 11 dígitos só é tratado como CPF se os dígitos verificadores conferirem; senão, vira celular. Se a sua chave for celular, você também pode gravá-la já com `+55` para não haver dúvida.

O QR é desenhado pela biblioteca `qrcode-generator` (MIT), copiada em `assets/vendor/qrcode.js` para ser servida pelo próprio site.

## Páginas do catálogo para o Google

`scripts/paginas_catalogo.py` gera uma página estática para cada espaço e fornecedor (`locais/<id>.html`), mais um índice por categoria (`locais/`) e o `sitemap.xml`. Assim, quem busca "espaço para festa em Palmas" pode chegar ao site. Cada página tem:
- título e descrição próprios;
- preço "a partir de", capacidade, o que vem incluso, fotos (versão média), valores, taxas, horários e contato;
- dados estruturados do Google (`EventVenue` para espaços, `LocalBusiness` para fornecedores), com endereço, faixa de preço e coordenadas;
- o botão **Ver no Giotto Eventi**, que abre o local dentro do app (`#local/<id>`), e links para outros da mesma categoria.

O rodapé do app tem o link "Espaços e fornecedores", e o console de admin tem `noindex`.

**Mudou algo em `data/`?** Na pasta principal, rode `python3 scripts/paginas_catalogo.py` e faça commit das páginas geradas. O teste `24-paginas-catalogo` avisa se alguma página ficou desatualizada.

**Para o Google achar mais rápido:** no [Google Search Console](https://search.google.com/search-console), adicione a propriedade `https://geisbelly.github.io/giotto-eventi/` e envie o sitemap `sitemap.xml`. O `robots.txt` não é usado: ele só valeria na raiz do domínio.

## Testes

Os testes de ponta a ponta ficam em `testes/`. Um comando sobe a API (`wrangler dev`) numa pasta temporária, com banco e segredos de teste próprios, sem tocar no seu `.dev.vars` nem no seu banco local. Depois serve o site apontando para essa API e roda os casos no Chromium:

Na pasta principal do projeto (não dentro de `worker`), na primeira vez:

```
cd worker && npm install
cd ../testes && npm install && npx playwright install chromium
```

Depois, para rodar tudo (cerca de 2 minutos), de dentro da pasta `testes`:

```
npm test
```

Para rodar só uma parte, passe o nome do caso: `npm test -- vazamento`.

| Caso | O que garante |
|---|---|
| `01-fluxo` | visitante, criar conta pelo site, convidado confirma presença, nenhuma tela com erro ou bloqueio de segurança |
| `02-vazamento` | evento de uma conta nunca aparece nem vai para outra (duas abas, cópia antiga no aparelho, troca de dono) |
| `03-convite-injecao` | HTML próprio do convite não consegue rodar código (7 técnicas conhecidas) |
| `04-senhas` | limite de senhas erradas |
| `05-acessibilidade` | axe-core sem violações WCAG 2.1 AA em 9 telas, temas claro e escuro, celular e computador |
| `06-conta-e-plano` | limites do plano grátis, baixar meus dados, excluir conta |
| `07-pix` | Pix copia e cola no padrão do Banco Central: valor, código do evento, CRC e QR Code |
| `08-respostas-novas` | selo de respostas novas no cartão, destaque em Convidados, some depois de ver |
| `09-abertura` | cada tipo de abertura (incluindo Gol), cor livre do convite (seletor e hexadecimal) aparece, abre ao tocar e libera o convite; menos movimento, mídia quebrada, HTML seguro, editor |
| `10-presentes` | convidado desmarca o presente antes e depois de confirmar; quem organiza libera uma reserva |
| `11-organizar-junto` | dono adiciona e tira quem organiza junto; quem não foi adicionado não lê nem grava; sair; excluir conta |
| `12-modelo` | "Usar como modelo" copia convite e fornecedores para um rascunho novo, sem dados da festa anterior |
| `13-organizar-link` | link de organizar junto: criar, aceitar com e sem conta, cancelar, só o dono cria |
| `23-favoritos-atalho` | logado: barra de baixo e atalho "Meus favoritos" na página inicial; link no topo no computador; visitante sem barra |
| `24-paginas-catalogo` | uma página por local com os dados atuais, sitemap, dados estruturados, acessível, leva ao app |
| `30-limite-cadastros` | o 11º cadastro seguido do mesmo endereço é barrado, outro endereço segue; a tela de cadastro e o convite explicam o bloqueio |
| `29-respostas-protegidas` | o convite público não mostra id nem nome de quem reservou; quem reservou ainda se reconhece; ninguém toma presente reservado; respostas em massa barradas só naquele evento |
| `28-letra-larga` | a 320px, com fonte larga (DejaVu) e letra 12,5% maior, nada passa da tela e nenhum botão fica com o texto cortado nas telas principais |
| `27-agenda-contatos` | "Da agenda" traz nome e celular, sem repetir nem pegar contato sem nome; sem a agenda no navegador, o botão some e "Colar lista" fica |
| `26-sem-internet` | depois de uma visita, abre sem internet com o evento, tarefas e cronograma; marcar tarefa sem sinal sobe quando a conexão volta; não guarda fotos nem API |
| `25-controles-estilo` | caixinhas e listas de escolha desenhadas pelo site em todas as abas do evento, nos dois temas; marcar tarefa salva |
| `14-internet-lenta` | o preço chega atrasado em "Criar conta" e o nome já digitado continua no formulário |
| `15-precos` | admin muda a taxa geral e a de um evento (API e console); o Pix cobra a do evento; o valor do evento aparece na opção, no catálogo e no comparar |
| `16-previsao` | previsão do orçamento com a opção mais barata de cada categoria em aberto; o valor digitado atualiza a linha e a previsão |
| `17-valor-catalogo` | escolhendo para um evento, o valor digitado no detalhe da loja ou do item vai para o evento (e adiciona como opção se faltar) |
| `18-admin-divisao` | console separa clientes e administração: eventos (API, aba Hoje, aba Eventos e busca) e contas (aba Contas, tornar e tirar admin) |
| `19-inicio-logado` | página inicial também para quem está logado: logo, menu com "Meus eventos" e atalhos no lugar dos convites de cadastro |
| `20-preco-no-site` | a taxa que o admin muda aparece em todo o site (página inicial, conta, publicar), ao abrir e ao voltar para a aba; rodapé centralizado |
| `21-admin-celular` | no celular, as tabelas do console viram um cartão por linha, com o nome de cada coluna, botões à mão e nada passando da borda |
| `22-filtros-catalogo` | filtros do catálogo sem corte no celular (linhas de borda a borda, busca inteira), seta e caixas no estilo do site, painel ao lado no tablet |

No GitHub, `.github/workflows/testes.yml` roda tudo a cada envio para o `main` e em cada pull request (aba **Actions**). Se aparecer um ✗ vermelho no commit, alguma mudança quebrou uma dessas garantias.

## Convidados da agenda do celular

Na aba Convidados, quem usa Chrome no Android vê **Da agenda** (na barra de baixo e na lista vazia): marca vários contatos de uma vez e eles entram com o nome e o WhatsApp. Entre vários números do contato, fica o celular. Quem já está na lista não repete, contato sem nome fica de fora e o limite do plano grátis vale igual ao de "Colar lista" (as duas usam `adicionarConvidados`). Onde o navegador não oferece a agenda (iPhone, computador), o botão não aparece e "Colar lista" fica no lugar.

## Sem internet (no dia da festa)

Depois da primeira visita, o site abre mesmo sem sinal: o `sw.js` (service worker, ligado por `assets/offline.js`) guarda no aparelho as páginas, o CSS, o JavaScript e os dados do catálogo. Com internet, sempre vem a versão nova (rede primeiro); a cópia só entra quando a rede falha ou demora mais de 4 segundos. Fotos do catálogo e respostas da API não são guardadas por ele: os eventos já ficam no aparelho e as mudanças feitas sem sinal (marcar tarefa, ajustar o cronograma, lista de presença) sobem sozinhas quando a conexão volta. Ao trocar o `?v=` de um arquivo, a versão antiga sai da cópia. Se um dia precisar descartar tudo, mude `CACHE` em `sw.js` (ex.: `giotto-v2`).

## Segurança

- **HTML próprio do convite:** o organizador pode dar a aparência que quiser, mas o HTML é limpo antes de aparecer (sem scripts, `on…`, `javascript:`, iframes e formulários). O conteúdo limpo é **movido** para a página e o CSS entra como texto (`textContent`). Nada volta a ser lido como HTML, porque isso abriria brecha para código escondido, por exemplo num `<style>` dentro de `<svg>`.
- **Regra de segurança (CSP)** em todas as páginas: `script-src 'self' https://cdnjs.cloudflare.com`. O navegador só roda scripts do próprio site e do Leaflet; código embutido no HTML (`<script>` no meio da página, `onclick=`, `javascript:`) é bloqueado. Por isso o script do convite fica em `assets/convite.js`. **Não use `onclick` nem `<script>` embutido**: use `addEventListener` num arquivo `.js`.
- **Senhas erradas:** 8 por e-mail ou 40 por endereço de internet em 15 minutos bloqueiam novas tentativas até a janela acabar (resposta 429). Vale para entrar, trocar senha e excluir conta. A tabela `tentativas` é criada sozinha pela API.
- **Criar conta:** no máximo 10 cadastros a cada 15 minutos por endereço de internet (cada cadastro custa o cálculo da senha). Os testes simulam um endereço diferente para cada conta (`CF-Connecting-IP`); em produção quem preenche esse cabeçalho é a Cloudflare, e ele não pode ser falsificado por quem chama.
- **Respostas do convite:** o id de cada resposta é o que permite mudá-la, então ele nunca aparece no convite público. Para mostrar quais presentes já foram reservados, a API manda só uma impressão digital da resposta (`ref`, SHA-256 de `resposta:<id>`), e o aparelho de quem reservou se reconhece calculando a ref do id que tem guardado. Ids novos são sorteados com `crypto.getRandomValues`. Cada endereço de internet cria no máximo 40 respostas novas a cada 15 minutos em cada evento, e cada evento recebe no máximo 3000 respostas (resposta 429). Mudar a própria resposta não conta.
- **Sessões:** token aleatório de 32 bytes, guardado só como SHA-256, com validade de 30 dias; a API só aceita chamadas do endereço do site (`ORIGENS`).

## Eventos de cada conta no aparelho

O navegador guarda uma cópia dos eventos para funcionar sem internet. Essa cópia é marcada com a conta dona (`lep.dono.v1`: `u:<id>` ou `chave`):
- se a conta do aparelho muda, a cópia anterior é apagada antes de aparecer ou de subir para a conta nova;
- ao falar com a nuvem, sai do aparelho todo evento que a nuvem não devolve mais para aquela conta (excluído, passado para outro dono ou de outra conta);
- só fica o evento criado ali que ainda não subiu nenhuma vez;
- evento recusado pela API como "de outra conta" também sai do aparelho;
- quando outra aba entra, sai ou troca de conta, as demais recarregam sozinhas.

## Fotos leves

Cada foto em `fotos/…/nome.jpg` tem duas versões menores, geradas por `scripts/miniaturas.py`:
- `nome.m.jpg`, com até 720 px, para cartões e detalhe;
- `nome.p.jpg`, com até 240 px, para miniaturas e as bolinhas dos eventos.

O site escolhe a versão certa (`fotoAttr` em `assets/app.js`) e, se faltar alguma, mostra a original. Com isso, a primeira tela do catálogo no celular caiu de cerca de 780 KB para cerca de 300 KB.

**Entrou foto nova na pasta `fotos/`?** Na pasta principal do projeto, rode `python3 scripts/miniaturas.py` (precisa do Pillow: `pip install Pillow`) e faça commit das versões geradas. Fotos coladas como link externo continuam como estão.

## Acessibilidade

As telas principais passam no axe-core (WCAG 2.1 AA), a 375px e a 1280px, nos temas claro e escuro. As telas verificadas são página inicial, catálogo, detalhe, Meus eventos, as 7 abas do evento, Sua conta, convite, termos e console. Ao mexer em cores, mantenha contraste de pelo menos 4,5:1:
- texto fraco: `--fraco`;
- botões dourados: `--ouro-botao`, que no tema escuro leva texto escuro (`--ouro-botao-txt`);
- botão do WhatsApp: `#15803d`;
- convite: `--cor-botao` por estilo. Com **Cores → Escolher a cor…** (`convite.estilo = 'personalizada'`, `convite.cor = '#rrggbb'`), os tons saem da cor escolhida no seletor ou digitada em hexadecimal: o escuro (títulos) e o do botão escurecem até ter contraste de leitura. Vale também no HTML próprio do convite (blocos e abertura).

Para repetir a verificação, rode o axe-core com o Playwright nas mesmas telas.

Letra larga ou maior (a fonte do sistema enquanto a do site carrega, ou o tamanho da fonte aumentado no celular) não pode empurrar nada para fora da tela nem cortar o texto dos botões: o teste `28-letra-larga` confere isso a 320px nas telas principais. Botões em linha quebram o texto em duas linhas quando falta espaço, e no topo do evento "Meus eventos" vira "Eventos" em tela estreita.

## Prévia no WhatsApp e app no celular

O site e o convite têm metatags Open Graph. Ao colar o link no WhatsApp, aparecem uma imagem, um título e uma descrição: no convite, "Você recebeu um convite"; no site, a chamada da página inicial. As imagens ficam em `assets/img/og-*.jpg`, com 1200 × 630. Como o site é estático, a prévia é a mesma para todos os convites e não mostra dados da festa.

`manifest.webmanifest` e os ícones em `assets/img/` deixam o site ser instalado na tela inicial, abrindo como app, sem barra do navegador. Em Sua conta aparece "Instalar no celular" quando o navegador oferece a instalação (Android e Chrome). No iPhone, aparece a instrução pelo menu Compartilhar. Não há service worker, então nada fica preso em cache antigo.

## Lembrar na agenda

Em Orçamento (Para pagar) e em Tarefas, o botão **Lembrar na agenda** baixa um arquivo `.ics` que entra na agenda do celular ou do computador. O arquivo traz a festa (com horário e local, aviso na véspera), os vencimentos em aberto e as tarefas com prazo. Esses dois últimos avisam na véspera, às 9h. Os identificadores são fixos: baixar de novo depois de mudar algo atualiza os itens na maioria das agendas, em vez de duplicar. Não precisa de servidor de e-mail.

## Sugestões de local e correções

"Sugerir um local ou corrigir um dado" (no rodapé) e "Algo errado ou desatualizado? Sugerir correção" (na ficha de cada cadastro) abrem um formulário no próprio site, sem GitHub: local novo ou correção, detalhes e um contato opcional. Pede conta (grátis), para evitar spam, e cada conta tem no máximo 20 sugestões esperando. Elas chegam ao console de admin, na aba **Sugestões** e em **Hoje**, com "Abrir cadastro", **Resolvida** e **Descartar**. A API guarda em `registros` (coleção `sugestoes`), que não sai pelas rotas públicas.

## Tarefas e o dia

**Tarefas**: andamento no topo ("2 de 6 feitas · 1 atrasada", com barra), campo para adicionar rápido (texto, prazo, Enter) e as tarefas em grupos por urgência: Atrasadas, Próximos 7 dias, Mais adiante, Sem prazo e Feitas (recolhidas). Cada uma mostra o prazo em palavras ("amanhã", "em 3 dias", "atrasada há 2 dias"). **Cronograma do dia**: linha do tempo em ordem de horário, adicionar rápido (horário e o que acontece), **Sugerir horários**, **Copiar roteiro** e **Mandar no WhatsApp** para passar ao buffet e aos fornecedores.

## Plano grátis (evento em rascunho)

Enquanto o evento não é publicado (Pix conferido), ele fica no plano grátis: catálogo, fornecedores, comparar, orçamento, comida e a prévia do convite à vontade, mas com **até 3 convidados, 3 presentes e 2 lembrancinhas/itens**, e sem **tarefas, cronograma, lançar respostas, recepção, mensagens e lembretes, planilha, lista de presença, impressão** nem mandar o link do convite ou a lista de compras. Cada uma dessas ações abre "Publique o convite para…", com o que a publicação libera e o botão **Ver como publicar**. A API aplica os mesmos limites (`LIMITE_GRATIS` em `worker/src/index.js`, também enviado em `/config`): recusa com 402 uma lista que cresça além do limite e respostas lançadas por quem organiza. O que já existia antes do limite continua. Publicado o evento, tudo libera; contas de admin não têm limite.

## Meus eventos e catálogo no celular

Cada cartão em Meus eventos mostra a situação (rascunho no plano grátis, Pix em conferência ou publicado) e o próximo passo do planejamento. No celular, o catálogo mostra categorias e filtros em uma linha cada, com rolagem de lado, para o primeiro resultado aparecer logo na primeira tela. Essas linhas vão de borda a borda da tela e esmaecem só do lado que ainda tem mais para rolar. As listas de escolha e as caixas de seleção usam a seta e o ✓ do site (claros no tema escuro), e no tablet os filtros abrem num painel à direita, com o catálogo escurecido atrás (tocar fora fecha).

## Detalhe do local e convite

No detalhe de um local, as abas Informações e Minha visita aparecem logo abaixo dos dados principais. Os valores vêm antes do mapa, e o endereço e a forma de pagamento aparecem resumidos, sem frase cortada no meio. No convite, os botões de menos e mais para adultos e crianças ficam lado a lado com o número.

## Favoritos, comparar e categorias vazias

A lista de favoritos vazia explica que basta tocar no coração do cartão. Uma categoria sem nenhum cadastro esconde as abas e oferece Cadastrar ou Sugerir. No celular, a barra de comparar cabe em uma linha ("3 escolhidos · Limpar · Comparar"), a categoria aberta rola para a vista e, em telas de 320px, o botão de filtros fica ao lado de Ordenar.

## Cadastrar ou editar um local

O formulário deixa abertas só as seções essenciais: Básico, Contato e Valores (e a lista de itens, nas categorias que têm). As outras, como taxas, pagamento, horários, fotos e origem dos dados, ficam dobradas e mostram quantos campos já estão preenchidos. Só a administração exclui do catálogo. Quem não é admin vê o botão "Pedir para tirar", que abre uma sugestão já preenchida para a administração conferir.

## Página inicial

Para quem ainda não entrou, o topo mostra Catálogo, Como funciona, Preços e Dúvidas (os três últimos rolam até a seção), além de Entrar e Criar conta grátis. Os textos de "Como funciona", preços e dúvidas seguem o plano grátis: os números de convidados e presentes vêm de `limites_gratis` da API. A barra de baixo do celular não aparece na página inicial.

## Termos de uso, privacidade e exclusão de conta

`termos.html` e `privacidade.html` explicam o serviço, o que o site guarda e quem vê. Os links ficam no rodapé, no formulário de criar conta e no convite. Quando o segredo `SUPORTE_WHATSAPP` existe, as duas páginas mostram o link do WhatsApp de suporte. Sem ele, apontam para o formulário de sugestões.

Em **Sua conta**, a própria pessoa pode **Baixar meus dados** (um JSON com conta, eventos, respostas dos convidados, avaliações, sugestões e pagamentos, via `GET /conta/dados`) e **Excluir minha conta** (confirma com a senha, `POST /conta/excluir`). Para atender um pedido de exclusão feito por fora do site, o console de admin tem **Excluir conta** na aba Contas, com confirmação digitando o e-mail. A exclusão apaga a conta, os eventos, as respostas dos convidados, as avaliações, as sugestões e as sessões (`POST /admin/usuarios/:id/excluir`). Os pagamentos ficam como registro, só com o identificador.

## Tema claro e escuro

O botão com sol/lua no topo do site e do console de admin troca entre claro e escuro, e em **Sua conta** dá para escolher **Automático** (segue o aparelho), **Claro** ou **Escuro**. A escolha fica no aparelho (`localStorage` `lep.tema`) e é aplicada por `assets/tema.js`, carregado no `<head>` antes do CSS para a página não piscar no tema errado. O convite dos convidados usa as cores do próprio convite e não muda com o tema.

## Onde ficam os dados

| O quê | Onde | Custo |
|---|---|---|
| Locais (nome, preços, contato…) | `data/locais.json` neste repositório | R$ 0 |
| Fornecedores (buffet, brinquedos, serviços, aluguéis) | `data/fornecedores.json` | R$ 0 |
| Cadastros e edições feitos pelo site, e os eventos | Cloudflare D1 (tabela `registros`). Vale a versão mais nova entre o banco e o JSON | R$ 0 |
| Visitas, prós, contras, anotações | Cloudflare D1 via Worker (pasta `worker/`) | R$ 0 no plano gratuito (5 GB, 100 mil gravações/dia) |
| Contas, sessões, dono de cada evento e pagamentos | Cloudflare D1 (tabelas `usuarios`, `sessoes`, `eventos_conta`, `pagamentos`, `visitas_usuario`) | R$ 0 |

## Adicionar ou corrigir

Pelo site: escolha a seção e use **+ Cadastrar**, ou **Editar** (lápis) dentro de um cadastro. **Excluir** só esconde da lista.

Para espaços, pelo site: O formulário tem o que vem no aluguel (piscina, mesas e cadeiras com quantidade, churrasqueira, limpeza…), valores com condição, taxas, horários, contato e fotos. **Remover** só esconde o local da lista.

Ou edite `data/locais.json` direto. O que vem fica em `itens` (`true` ou a quantidade):

```json
"itens": { "piscina": true, "mesas": 20, "cadeiras": 80, "limpeza": true }
```

Cada preço leva a condição:

```json
"precos": [
  { "valor": 400, "unidade": "diária", "condicao": "Segunda a quinta", "inclui": "Piscina e churrasqueira" },
  { "valor": 600, "unidade": "diária", "condicao": "Sexta a domingo", "inclui": "Piscina e churrasqueira" }
]
```

Outros campos: `horarios` (`[{ "dias": "Sáb e dom", "horario": "8h às 2h" }]`), `fotos` (`[{ "url": "fotos/orla-1.jpg", "legenda": "Píer" }]`, com as imagens na pasta `fotos/`), `coordenadas` (`{ "lat": -10.18, "lng": -48.33 }`), `fontes` e `conferido_em`.

## Ligar a nuvem (Cloudflare, gratuito)

Uma vez só, no terminal, dentro de `worker/`:

```bash
npm install
npx wrangler login
npx wrangler d1 create locais-eventos-palmas
```

Cole o `database_id` que aparecer em `worker/wrangler.toml`. `PRECO_EVENTO_CENTAVOS` em `[vars]` é a taxa inicial (padrão 2990 = R$ 29,90); depois, o admin muda pelo console. O e-mail de admin e os dados do PIX são pessoais e o repositório é público, então vão como segredos da Cloudflare (`npx wrangler secret put ADMIN_EMAILS`, `PIX_CHAVE`, `PIX_NOME`, `PIX_BANCO`), nunca no `wrangler.toml`. Depois:

```bash
npx wrangler d1 execute locais-eventos-palmas --remote --file schema.sql
npx wrangler secret put CHAVE_EDICAO
npx wrangler deploy
```

O `schema.sql` só cria o que falta, então dá para rodar de novo num banco que já existe (é assim que as tabelas de contas entram num banco antigo, sem perder nada).

Copie a URL `https://locais-eventos-palmas-api.<sua-conta>.workers.dev` para `apiUrl` em `config.js`, faça commit e push. No site, crie sua conta com o e-mail de `ADMIN_EMAILS`: ela já entra como admin, e o console fica em **Sua conta > Console de admin**.

As senhas são guardadas com PBKDF2 (100 mil iterações). Se o plano gratuito do Worker recusar o login por tempo de processamento, defina `PBKDF2_ITER` com um número menor (mínimo 10000) ou use o plano pago.

## Rodar local

API local (cria um banco local separado; ponha `CHAVE_EDICAO`, `ADMIN_EMAILS` e `PIX_CHAVE` em `worker/.dev.vars`):

```bash
cd worker && npx wrangler d1 execute locais-eventos-palmas --local --file schema.sql && npx wrangler dev
```

Site (aponte `apiUrl` em `config.js` para `http://127.0.0.1:8787` enquanto testa):

```bash
python3 -m http.server 8080
```
