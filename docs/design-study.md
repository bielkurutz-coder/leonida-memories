# Leonida Memories — estudo das referências

Estudo de 9 de dezembro de 2026. A página inicial dá a referência para a capa do álbum. A galeria dá as dimensões para as pastas, as miniaturas e o visualizador. As imagens e os textos promocionais nas capturas pertencem à referência.

[Início oficial](https://www.rockstargames.com/VI) · [Galeria oficial](https://www.rockstargames.com/VI/media/screenshots)

![Capa, grade em duas larguras e visualizador da referência](reference/reference-overview.jpg)

## Como ler as medidas

**Medido** indica leitura do DOM, CSSOM, CSS entregue pelo site, quadros reais de navegador ou trace. **Estimado** indica uma interpretação entre amostras, como o instante intermediário de uma animação. Um valor declarado em CSS só comprova o estilo configurado. Nos efeitos conduzidos pelo scroll, o tempo depende da velocidade com que você rola.

Abri as duas rotas no navegador integrado e conferi a navegação entre as duas primeiras imagens. A área de conteúdo nessa sessão tinha 1348 × 936 px. Para controlar a largura, o ponteiro e o instante das capturas, as séries de 1440 × 900 e 390 × 844 px foram feitas separadamente em Chromium, nas mesmas URLs públicas. As unidades abaixo são pixels CSS. A janela de 390 px está em retrato, salvo indicação de orientação.

## Da capa à galeria

| Região | Estrutura observada |
| --- | --- |
| Início | Faixa estreita, identidade do jogo, mosaico de pôsteres e ação principal. O título faz parte da composição gráfica. |
| Rolagem da página inicial | Destaques em vídeo, edições do jogo, apresentação editorial, cartões de mídia e exploração, benefícios, loja, notícias e rodapé. O ritmo alterna ilustrações grandes e grupos de cartões. |
| Cabeçalho da galeria | Marca e menu global. Uma segunda navegação com quatro categorias tem a opção ativa em formato de cápsula. |
| Corpo da galeria | Três grupos de 138, 51 e 12 imagens, com título, contador e download por grupo. Cada cartão tem imagem, título e indicação dos tamanhos disponíveis. |
| Visualizador | A miniatura abre um diálogo. Há comando de fechar, imagem contida no quadro, nome da foto, acesso ao original e navegação entre fotos. No primeiro item, o controle para voltar está desabilitado. |

### Posição das seções da home

Coordenada vertical inicial e altura em pixels CSS, arredondadas ao inteiro mais próximo. As áreas fixas e sobrepostas fazem com que a próxima seção possa começar antes do fim da anterior.

| Seção | 1440 px, início / altura | 390 px, início / altura |
| --- | ---: | ---: |
| Capa | 0 / 900 | 0 / 844 |
| Trailers | 315 / 3575 | 295 / 3504 |
| Edições | 3890 / 3088 | 3799 / 2236 |
| Apresentação | 5629 / 3448 | 4769 / 3179 |
| Exploração e mídia | 9076 / 2419 | 7949 / 2408 |
| Loja | 11495 / 740 | 10357 / 613 |
| Notícias | 12236 / 527 | 10969 / 527 |
| Rodapé | 12763 / 618 | 11497 / 711 |

## Grade, espaçamento e tipografia

Valores medidos em [gallery-anatomy.json](reference/data/gallery-anatomy.json). As dimensões indicam a caixa inteira do elemento. A altura de um cartão inclui sua legenda.

| Galeria | 1440 × 900 | 390 × 844 |
| --- | ---: | ---: |
| Colunas | 3 | 1 |
| Largura útil da grade | 1065,62 | 327,62 |
| Margem lateral até a grade | 187,19 | 31,19 |
| Espaço entre cartões | 14,4 | 15,6 |
| Largura × altura do primeiro cartão | 345,61 × 281,14 | 327,62 × 278,23 |
| Moldura da miniatura | 345,61 × 194,39 | 327,62 × 184,28 |
| Raio do cartão | 12,6 | 11,7 |
| Preenchimento da legenda, vertical × horizontal | 21,6 × 16,2 | 23,4 × 17,55 |
| Título de grupo, corpo / entrelinha | 28,8 / 34,56 | 23,4 / 30,42 |
| Título da foto, corpo / entrelinha | 16,2 / 21,06 | 17,55 / 22,815 |
| Link de categoria, corpo / entrelinha | 14,4 / 20,16 | 15,6 / 21,84 |
| Contador, corpo / entrelinha | 12,6 / 12,6 | 13,65 / 13,65 |

O título de grupo e o título da foto usam ArtDecoMedium. Nas duas larguras, os títulos estão em caixa mista. O espaçamento entre letras do título de grupo é −0,288 px no desktop e −0,1755 px no celular. No título da foto é −0,243 e −0,26325 px, respectivamente. A referência usa h5 para esses dois papéis, distinguindo a hierarquia pelo estilo. O inventário inclui os níveis e pesos CSS efetivamente encontrados, mesmo quando o nome da família contém um peso diferente.

No desktop, a navegação de categorias ocupa o topo. No celular ela se fixa perto da borda inferior, com a aba ativa à vista. No visualizador de 1440 px as duas setas ficam juntas à esquerda da barra inferior. No de 390 px elas passam para as laterais da imagem e o botão inferior de download mede 343,22 × 46,80 px. A imagem usa `object-fit: contain`.

## Cores medidas

| Cor | Aplicação observada |
| --- | --- |
| `#252644` | Fundo do cartão em repouso |
| `#E5DDFF` | Título da foto e do grupo |
| `#38365D` | Fundo do contador e dos botões de navegação no visualizador de desktop |
| `#2F2E52` | Botão de fechar |
| `#FFB2C6` | Ação de download no visualizador |
| `#000000` | Moldura sob a miniatura |
| `#FFFFFF` | Texto do link de categoria inativo |

## Breakpoints

Na folha da grade, três colunas passam a valer a partir de 768 px. Até 767,98 px, a regra geral usa uma coluna e a orientação paisagem ativa três. Confirmei o resultado em 767 × 900, 768 × 900 e 667 × 375. A largura é apenas uma das condições da página: o inventário preserva também orientação, ponteiro e condições compostas tal como são declaradas.

## Tipografia e pintura da página inicial

Valores medidos no estilo computado. Os pares numéricos representam corpo e entrelinha em pixels CSS.

| Elemento | Família e peso CSS | Desktop | Celular | Caixa |
| --- | --- | ---: | ---: | --- |
| Chamada da capa | ArtDecoMedium, 500 | 19,8 / 19,8 | 23,4 / 23,4 | Alta |
| Título do trailer de lançamento | ArtDecoBold, 700 | 57,6 / 63,36 | 31,2 / 31,2 | Alta |
| Destaque de trailer | ArtDecoCondensedBold, 700 | 50,4 / 45,36 | 42,9 / 38,61 | Alta |
| Título da apresentação editorial | ArtDecoBold, 500 | 64,8 / 71,28 | 39 / 42,9 | Mista |
| Parágrafo da apresentação | ArtDecoMedium, 500 | 36 / 39,6 | 19,5 / 21,45 | Mista |
| Botão de compra na capa | ArtDecoMedium, 500 | 16,2 / 16,2 | 15,6 / 15,6 | Mista |

O corpo da home tem fundo `#111117`. A galeria e algumas superfícies da home usam um gradiente linear de 189°, com paradas em `#1f1f38` (0,55%), `#18182d` (30,38%), `#111222` (65,19%) e `#0c0d1b` (100%). A faixa ilustrada da capa contém um gradiente radial com `#beabd1`, `#8888cc` e `#5f6899`. Os cartões promocionais acrescentam cor por meio das imagens. O texto de destaque observado usa creme `#fff9cb` e o título da loja usa pêssego `#ffd4a8`.

As caixas das seções estão em ordem de documento em `sections` dos quatro arquivos `computed-*.json` de cada página em repouso. Elementos fixos e camadas sobrepostas podem começar na mesma coordenada. Fundos transparentes deixam aparecer a superfície ancestral. As propriedades personalizadas de `:root` estão em `rootProperties`, e as superfícies internas com pintura própria estão em `backgrounds`.

## Fontes, folhas e movimento JavaScript

O arquivo [font-assets.json](reference/data/font-assets.json) registra as fontes efetivamente referenciadas e suas origens. Entre elas estão GTA Art Deco Regular, Medium, Bold, Condensed Bold, Condensed Heavy e Rage Italic. A lista de `document.fonts` de cada sessão conserva o status de cada face. Há famílias auxiliares e substituições locais.

O inventário de origem indexa 67 folhas CSS distintas entre as duas páginas, 44 arquivos de script e 35 arquivos de fonte. Identifica 27 nomes/regras de keyframes no conjunto de origem. O arquivo [stylesheet-rules.json](reference/data/stylesheet-rules.json) mantém as regras e suas condições de mídia por URL. Os inventários `computed` também incluem as folhas disponíveis na página hidratada e as transições calculadas por elemento. A contagem das folhas da página já executada pode diferir da contagem das folhas vinculadas ao HTML inicial.

Os bundles contêm GSAP 3.12.5, ScrollTrigger e Lenis 1.3.17. As sondas de `window.gsap`, `window.ScrollTrigger` e `window.Lenis` deram negativo em repouso. A identificação das bibliotecas vem dos arquivos de script. As capturas e os valores por quadro indicam quais efeitos ocorreram na tela. [Inventário dos bundles](reference/data/bundled-motion.json)

## Movimento

| Elemento | Gatilho | Propriedades e valores | Duração | Curva | Evidência |
| --- | --- | --- | --- | --- | --- |
| Montagem da capa | Carregamento da home | Aparecimento progressivo da composição até o quadro de repouso | Aproximadamente 3,7 s no desktop e 3,0 s no celular nas execuções registradas | Curva exata não aferida | Estimado pela diferença visual entre quadros com timestamps medidos. |
| Cartão da galeria | Entrada e saída do ponteiro | Miniatura de 0,8 a 1 de opacidade e fundo de `#252644` a `#2f2e52` | 500 ms | `ease-in-out` | Medido em CSS e durante o hover. |
| Link de categoria “Videos” | Entrada do ponteiro | Texto de branco a `#fff9cb` | Imediato | Sem interpolação observada | Medido no link dessa navegação. |
| Grupo de miniaturas | Entrada na janela durante a rolagem | O grupo acompanha o documento com opacidade 1 e sem transformação própria | Depende da rolagem | Sem curva de entrada própria observada | Medido em 141 posições ao todo nos dois tamanhos. |
| Imagem do visualizador | Clique ou toque na miniatura | Posição, dimensões, escala e raio da moldura até a caixa final | 600 ms | GSAP `power4.inOut` | Medido na timeline do componente e conferido nas matrizes e nos quadros renderizados. |
| Controles do visualizador | Abertura da foto | Entrada dos controles com mudança de opacidade | 600 ms com início em 198 ms | GSAP `power4.inOut` | Medido nos parâmetros da mesma timeline e na sequência visual. |
| Foto seguinte | Avanço no visualizador | Troca no mesmo quadro com prévia desfocada durante a decodificação | Variável com a carga da imagem | Sem deslocamento lateral observado | Medido em dois visualizadores e confirmado na sessão integrada. |
| Fundo de edições na home | Rolagem pela seção | Escala entre 1,00 e 1,10 nas duas larguras | Determinada pela posição de rolagem | Função exata não aferida | Extremos medidos pelas matrizes. |
| Imagem do cartão da galeria na home | Rolagem pelo cartão | Deslocamento vertical de −21,06 a +21,06 px no desktop e de −20,27 a +20,27 px no celular. Opacidade 0,8 e 1 respectivamente | Determinada pela posição de rolagem | Função exata não aferida | Extremos medidos pelas matrizes. |

O meio visual de uma animação é **estimado** pela escolha de um quadro intermediário real. Os timestamps das capturas são **medidos**. No visualizador, os quadros intermediários selecionados ocorreram a cerca de 358 ms no desktop e 372 ms no celular. Para seções sem animação própria, início, meio e fim representam a entrada geométrica da seção na janela.

[Grade no desktop](reference/gallery/1440-top.jpg) · [Grade no celular](reference/gallery/390-top.jpg) · [Abertura da foto](reference/gallery/1440-viewer-enter-mid.jpg) · [Visualizador no celular](reference/gallery/390-viewer-open.jpg) · [Medições e índice da galeria](reference/data/gallery-motion-summary.json)

## Cobertura

| Inventário após a execução da página | Home | Galeria |
| --- | ---: | ---: |
| Folhas disponíveis no CSSOM | 62 | 54 |
| Ocorrências de `@media`, incluindo repetições | 339 | 304 |
| Ocorrências de `@keyframes`, incluindo repetições | 36 | 32 |
| Regras de `@font-face` | 70 | 70 |
| Faces com status `loaded` no registro em repouso | 4 | 4 |
| Propriedades personalizadas em `:root` | 19 | 19 |
| Registros de elementos ou pseudoelementos com estilo de movimento em repouso | 96 | 424 |

Todas as folhas presentes nas quatro leituras de CSSOM puderam ser inspecionadas. A cópia em disco inclui a análise separada das folhas externas por URL. O manifesto confere os arquivos por SHA-256. Para imagens com `srcset`, a cópia de referência guarda a primeira resolução anunciada por origem. O navegador escolheu as variantes de exibição normalmente nas capturas.

## Evidência e reprodução

As duas séries com largura controlada somam 168 capturas. Foram 64 da home e 20 da galeria por largura. Nos índices da home, a verificação inclui a capa em repouso, três quadros distintos de sua entrada, as seções sobrepostas e o menu aberto. No modo touch não existe repouso com o ponteiro sobre um item. O hover em 390 px foi verificado separadamente com mouse na mesma largura. As queries de telemetria de terceiros foram removidas dos rastros de rede.

[Capa desktop](reference/home/home-1440-top.jpg) · [Capa no celular](reference/home/home-390-top.jpg) · [Índice desktop](reference/data/home-scroll-1440-index.json) · [Índice celular](reference/data/home-scroll-390-index.json)

A pasta [reference/browser](reference/browser/) contém as capturas suplementares do navegador integrado. Os tamanhos solicitados, o caminho da rolagem e os estados interativos estão nas séries [home](reference/home/) e [gallery](reference/gallery/). Os [dados brutos](reference/data/) identificam os elementos, URLs e propriedades que correspondem às medidas. Os recursos públicos copiados das duas páginas ficam em [assets](reference/assets/) e as respectivas origens estão no [manifesto](reference/data/asset-manifest.json). São arquivos de referência para a implementação própria.
