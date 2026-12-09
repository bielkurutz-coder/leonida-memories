# Leonida Memories

**Especificação aprovada · abertura cinematográfica em revisão na Fase 3 · 9 de dezembro de 2026**

Um álbum pessoal das suas fotografias de GTA VI. Quem receber o link pode abrir as pastas, percorrer as fotos e baixar os originais. Você organiza o acervo pelo celular ou pelo notebook, entrando com sua conta do GitHub.

## O que aparece na tela

| Tela | O que você vê | Como usa |
| --- | --- | --- |
| Início | Abertura cinematográfica em tela cheia com o título **Leonida Memories**. A lista de pastas aparece depois da sequência de rolagem. Cada pasta tem nome, imagem de capa e contagem de fotos. | Role para percorrer a abertura ou use a seta para ir às pastas. Toque em uma pasta para entrar. No menu geral você encontra **Entrar com GitHub**. Depois do login, o menu `⋯` ao lado do título da lista dá acesso a **Criar pasta**. |
| Pasta | Título, contador, ordenação e grade de fotos. Os nomes iniciais, nesta ordem, são **Jason and Lucia**, **Jason**, **Lucia** e **World**. | Toque em uma miniatura para abrir a foto. Navegue entre pastas pelas categorias no topo do desktop ou na parte inferior do celular. Pastas adicionais continuam acessíveis quando a lista ultrapassa a largura disponível. |
| Visualizador | Foto inteira sobre fundo escuro, nome, legenda quando preenchida, setas, fechar e **Baixar original**. | As setas seguem a ordem atual da pasta. No desktop ficam juntas na barra inferior. No celular ficam nas laterais da imagem. Fechar devolve você à mesma posição da grade. |

A interface é em português do Brasil. Os quatro nomes iniciais ficam em inglês como você escolheu. Código, identificadores, nomes de arquivo do projeto e mensagens de commit usam inglês. Os arquivos de foto preservam seus nomes originais no download.

### Capa e destaques

A capa ocupa a primeira tela. Partes ampliadas das imagens emergem do fundo escuro e se encaixam em um pôster com o título central. A montagem segue o ritmo observado na entrada da Rockstar, com aproximadamente 3,7 s no desktop e 3,0 s no celular. Depois, o painel de **World** se expande até a foto preencher a tela. Se faltar a foto de World, a primeira pasta inicial com destaque fornece a cena. Sem fotos nas pastas iniciais, o percurso fica mais curto. Você controla essa passagem pela rolagem, pode parar para contemplar a imagem e pode voltar ao pôster pelo mesmo gesto. A seta permite chegar diretamente à lista. Com movimento reduzido, você vê uma composição estática e chega à lista pela rolagem normal.

O mosaico reúne uma foto de cada pasta inicial. Por padrão, cada painel mostra a foto adicionada mais recentemente àquela pasta. Em **Escolher destaque**, dentro do menu da pasta, você pode fixar outra foto ou voltar à escolha automática. A ordenação usada para navegar pela grade é independente da capa.

As pastas têm identificadores estáveis. Renomear **World**, por exemplo, atualiza o nome e preserva sua posição na capa. Se você mover ou apagar uma foto fixada, a pasta de origem volta à escolha automática. Uma pasta vazia mostra um painel neutro. Ao excluir uma das quatro pastas iniciais, os painéis restantes se redistribuem. Pastas novas aparecem na lista do álbum. Se todas as pastas iniciais forem excluídas, a capa exibe o título sobre o fundo do álbum.

### Organização e exclusão

Os controles de edição aparecem apenas na sua sessão. Em repouso, há um botão `⋯` pequeno ao lado do título, com área de toque confortável e foco visível. O menu da pasta reúne **Adicionar fotos**, **Selecionar**, **Escolher destaque**, **Renomear pasta** e **Excluir pasta**. As caixas de seleção aparecem ao tocar em **Selecionar**. A barra de seleção informa a quantidade marcada e permite mover, excluir ou cancelar. No visualizador, um menu discreto também permite editar a legenda ou agir sobre aquela foto.

- **Adicionar.** Você pode escolher várias fotos e acompanhar o resultado de cada uma. Uma falha identifica o arquivo afetado e permite repetir o envio.
- **Mover.** Escolha uma pasta de destino para uma ou mais fotos. A legenda, as datas e o arquivo original acompanham a foto. Os contadores da origem e do destino são atualizados.
- **Ordenar.** Você pode ordenar por data de captura, data de adição ou nome. O padrão é data de captura, da mais recente para a mais antiga. Se o arquivo vier sem data de captura confiável, a data de adição determina sua posição. A legenda é opcional e pode ser editada depois.
- **Excluir fotos.** O diálogo mostra a quantidade selecionada e pede confirmação. A exclusão confirmada é definitiva, incluindo o original e as versões de exibição. A seleção desta versão não inclui lixeira ou botão de desfazer.
- **Excluir pasta.** Se a pasta contiver fotos, o diálogo mostra o nome, a contagem e as outras pastas disponíveis. Você escolhe o destino e confirma **Mover fotos e excluir pasta**. Se for a única pasta, pode criar o destino antes de confirmar. Uma pasta vazia pode ser removida diretamente após confirmação.

## Imagens e persistência

| Item | Comportamento |
| --- | --- |
| Entrada | JPG/JPEG, PNG e WebP de até **50 MB por arquivo**, respeitando o espaço disponível. Validar formato, tamanho e decodificação. |
| Original | Guardar os bytes enviados no Supabase Storage. **Baixar original** entrega o mesmo conteúdo e nome, inclusive para visitantes. |
| Miniatura | Gerar WebP de até **768 px no lado maior**, respeitando a orientação. A grade carrega miniaturas sob demanda. |
| Prévia | Gerar WebP de até **2560 px no lado maior**, mantendo proporção, orientação e tamanho natural das imagens menores. O visualizador usa a prévia e enquadra retratos, paisagens e panoramas inteiros. |
| Cota | Originais, miniaturas e prévias contam no **1 GB** escolhido. Verificar o espaço antes de concluir o envio. Ao atingir a cota, informar quais fotos entraram e quais precisam aguardar espaço. |
| Catálogo | Guardar pastas, associação das fotos, nomes, legendas, datas e destaques no Postgres do Supabase. As alterações persistem após recarregar e ficam disponíveis nos outros aparelhos ao abrir ou atualizar o álbum. |

Uma foto só aparece na grade depois que o original e as duas versões de exibição estiverem prontos. Uma tentativa interrompida pode ser retomada ou limpa sem duplicar a foto. Os objetos no Storage usam o identificador da foto, de modo que mover uma foto ou renomear uma pasta dispensa copiar os três arquivos. Ao excluir uma pasta ocupada, mover as referências e apagar a pasta formam uma única transação. Se o destino mudar durante a operação, a pasta de origem mantém as fotos e você pode escolher novamente. Na exclusão de fotos, uma falha ao remover objetos pendentes permite repetir a limpeza.

## Aparência e movimento

A referência é o estudo da Fase 1 em `docs/design-study.md`, acompanhado das capturas, dados e recursos originais em `docs/reference/`. O repositório incluirá as fontes, os logos, as imagens e os bundles JavaScript coletados no estudo. O álbum tem implementação própria. A composição e o ritmo da entrada seguem a referência, com a identidade **Leonida Memories**, os destaques das pastas e os controles de organização do seu acervo. Em 1440 × 900 e 390 × 844 px, a primeira janela é dedicada à capa. As pastas aparecem depois da abertura.

| Alvo de comparação | Desktop · 1440 × 900 | Celular · 390 × 844 |
| --- | --- | --- |
| Grade da pasta | Três colunas, largura útil de 1065,62 px, intervalo de 14,4 px | Uma coluna, largura útil de 327,62 px, intervalo de 15,6 px |
| Cartão | Moldura 16:9, raio de 12,6 px | Moldura 16:9, raio de 11,7 px |
| Título da pasta / nome da foto | ArtDecoMedium, 28,8 / 16,2 px | ArtDecoMedium, 23,4 / 17,55 px |

O fundo da galeria usa o gradiente escuro de 189° do estudo, cartões em `#252644`, títulos em `#E5DDFF` e a ação de download em `#FFB2C6`. A grade assume três colunas a partir de 768 px e segue a variante de três colunas em telas pequenas na paisagem. Com mouse, a opacidade da foto passa de 0,8 para 1 em 500 ms com `ease-in-out`. A abertura expande a miniatura até a posição final em 600 ms com `power4.inOut`. Os controles começam a aparecer em 198 ms. Avançar troca a foto dentro da mesma moldura.

As ações funcionam por toque, mouse e teclado. No visualizador, as setas navegam e Escape fecha. Ao fechar, o foco retorna à miniatura. A preferência de movimento reduzido apresenta as mesmas telas com transições simplificadas.

## Publicação e acesso

**React + TypeScript + Vite** formam o aplicativo. O repositório público será `leonida-memories` e o GitHub Pages servirá a interface. Supabase Auth cuida da entrada pelo GitHub. O banco e o Storage verificam o identificador da sua conta autorizada em cada operação de escrita. O vínculo de proprietário é configurado explicitamente para sua conta. Uma visita anônima e outra conta autenticada têm apenas leitura do conteúdo publicado.

O login retorna ao endereço real do álbum no Pages, incluindo o subcaminho do repositório. O site recebe somente a configuração pública do Supabase. O acervo pessoal entra diretamente no Storage. Para o primeiro envio do código, será usado no ambiente de código um token fine-grained do GitHub, de curta duração, limitado ao repositório e às permissões necessárias para publicar. O token é revogado depois da implantação. A edição cotidiana e a importação inicial usam a sessão autorizada do álbum.

## Como você aprova cada entrega

1. **Especificação.** Sua aprovação deste documento libera a prévia.
2. **Prévia estática.** Você recebe a capa, a lista de pastas, a grade, o visualizador e a organização em repouso, com menu aberto e em modo de seleção. As fotos de teste são neutras, desenhadas em CSS ou SVG. A prévia funciona localmente e as alterações duram apenas durante a demonstração. As capturas serão pareadas com as da Fase 1 nas mesmas larguras, nomes e momentos correspondentes. A comparação identifica os trechos promocionais que cedem lugar às fotos e pastas do álbum. As diferenças visuais serão corrigidas antes da sua revisão.
3. **Site publicado.** Depois de você aprovar a prévia, os testes Playwright exercitam criar pasta, adicionar fotos, mover, excluir foto, excluir pasta com destino e recarregar após cada operação. Também verificam legendas preservadas, original idêntico no download, restrição de escrita e atualização dos destaques. No endereço público, a validação inclui adicionar, mover e excluir fotos temporárias na sessão proprietária e conferir a leitura como visitante. Você recebe o endereço, o resultado dos testes e as capturas finais comparadas à prévia.
4. **Suas fotos.** Depois de você aprovar o site, você envia os lotes aqui e indica a pasta de cada um. Eu os importo pelo acesso autorizado ao mesmo álbum e abro cada pasta para entregar uma captura com a contagem final.
