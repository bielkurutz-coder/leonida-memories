# Leonida Memories — comparação da prévia

**Fase 3, para aprovação.** A prévia local usa React, TypeScript e Vite. O acervo de demonstração tem 27 imagens nas quatro pastas, com 16 ilustrações SVG originais reutilizadas nas capas e miniaturas. Publicação, identidade pelo GitHub e armazenamento das suas fotos estão previstos na próxima fase.

![Referência e prévia lado a lado no desktop e no celular](preview/preview-comparison.jpg)

## Como foi conferida

A prévia foi servida localmente e aberta no navegador integrado. Nessa sessão foram verificados capa, entrada na pasta, abertura de foto, avanço, retorno à grade e acesso ao menu de organização. As capturas dessa sessão estão em [browser](preview/browser/).

As 48 capturas em larguras controladas foram feitas em Chromium 144 usando Playwright. O processo dos testes recebeu diretamente os arquivos compilados de `dist` nas requisições da página. O tamanho das janelas foi 1440 × 900 e 390 × 844 px. Os filmes registram quadros reais; o instante exato capturado varia com a taxa de atualização. No celular o fluxo principal usa toque e as imagens de hover usam mouse em uma sessão separada.

## Resultados

- **Grade.** As 74 verificações de geometria e estilo passaram, 37 por largura. A tolerância para as dimensões era 0,125 px. No desktop a grade ocupa 1065,625 px, tem três colunas e intervalo de 14,4 px. No celular ocupa 327,625 px, com uma coluna e intervalo de 15,6 px.
- **Visualizador.** As caixas de fechar, voltar, avançar e baixar coincidiram com as da referência nas duas larguras. As setas do celular foram reposicionadas nas bordas e passaram de 46,8 para aproximadamente 54,6 px.
- **Movimento.** A expansão leva 600 ms. Os controles começam a aparecer 198 ms depois do início da expansão. Na primeira medição, metade do deslocamento ocorreu cerca de 313 ms após o clique no desktop e 314 ms após o toque no celular. Após ajustar o início da animação, a passagem final mediu cerca de 347 e 372 ms, respectivamente, ante 348 e 373 ms na referência. Esses instantes são estimados por interpolação de quadros.
- **Interação.** Os 26 cenários passaram no build final, 13 por largura. A verificação cobre visitante e editor, organização em lote, arquivos válidos e inválidos, original baixado, legenda, destaques, teclado, retorno de foco, movimento reduzido e reinicialização ao recarregar. O foco foi corrigido ao baixar o original e ao alcançar as extremidades pelas setas. Nenhum erro de página, console ou carregamento foi registrado nas sessões finais.

[Primeira medição](preview/data/comparison-first.json) · [Medição final](preview/data/comparison-final.json) · [Verificações de interação](preview/data/interaction-checks.json)

## Diferenças deliberadas

| Onde | Diferença no álbum |
| --- | --- |
| Capa | Identidade Leonida Memories, quatro painéis em SVG e composição curta. As pastas começam dentro da janela inicial. |
| Navegação e conteúdo | Pastas e fotografias ocupam o lugar das categorias de mídia e dos conteúdos promocionais. O álbum dispensa trailers, loja, pacotes de edição, notícias e rodapé corporativo. |
| Cartões | Nome do arquivo, data ou legenda e quantidade de fotos substituem os rótulos comerciais e os tamanhos de download. |
| Visualizador | Nome da pasta, nome da foto e download do original em português. O SVG da imagem seguinte já aparece decodificado no primeiro quadro registrado. O desfoque durante a transferência na referência depende da imagem e da rede. |
| Edição | A visita abre em modo de leitura. No menu principal, **Entrar no modo de edição** simula sua sessão em memória. Ao lado do título, o botão **⋯** permite organizar. As caixas só aparecem ao escolher **Selecionar**. Recarregar restaura os exemplos. |

O [índice de correspondência](preview/data/reference-crosswalk.json) cobre as 168 referências com largura controlada. Há 42 pares com o mesmo nome e 126 capturas de seções oficiais sem equivalente na especificação aprovada. O índice explica cada ausência. As seis capturas próprias em [management](preview/management/) mostram repouso, menu aberto e seleção nas duas larguras.
