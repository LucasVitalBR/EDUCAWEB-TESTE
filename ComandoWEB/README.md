# ComandoWEB

Editor e simulador de diagramas de comandos elétricos que roda no navegador. Tem componentes de comando e potência (botoeiras, contatores, relés, disjuntores, motores), soft-starter SSW06 e inversor CFW500 com parametrização, simulação dos documentos, exportação em PDF e imagem, e os manuais WEG dos equipamentos para consulta.

Idealizado por Lucas Ferreira Vital e Ederson Ivan Cardoso; desenvolvido por Lucas Ferreira Vital. Versão 0.80 Beta (o histórico completo fica em Ajuda → Sobre; cada mudança ganha uma versão nova).

## Começar

**Para usar: dois cliques no `index.html`.** Só isso. Não precisa de internet, de servidor, de instalar nada nem de rodar nenhum comando. Funciona em qualquer navegador atual, inclusive com os manuais.

**Para editar:** mude `assets/css/comandoweb.css` ou `assets/js/comandoweb.js` e recarregue a página no navegador (F5). Não há etapa de build.

**Para levar a outro computador:** copie a pasta inteira, ou pelo menos o `index.html` junto com a pasta `assets/`.

O `scripts/construir.py` é **opcional** e só serve para dois casos raros:

| Caso | O que ele faz |
| --- | --- |
| Mandar o app como um arquivo só (e-mail, WhatsApp) | Gera `dist/ComandoWEB.html`, com tudo dentro |
| Trocar um manual por uma versão nova | Converte o PDF de `manuais/` para `assets/manuais/` |

## Estrutura

```
ComandoWEB/
├── index.html                 Página: só a estrutura, que carrega o CSS, o JS e os manuais
├── assets/
│   ├── css/comandoweb.css     Estilos da interface (temas, menus, paletas, diálogos)
│   ├── js/comandoweb.js       O aplicativo (editor, simulação, exportação, PDF.js, jsPDF)
│   └── manuais/               Manuais no formato que o app lê (já prontos, não edite)
│       ├── ssw06.js
│       └── cfw500.js
├── manuais/                   Os mesmos manuais em PDF, para consulta e para trocar versões
│   ├── Manual-SSW06.pdf
│   └── Manual-CFW500.pdf
├── scripts/
│   └── construir.py           Opcional: arquivo único e troca de manual
└── dist/                      Opcional: ComandoWEB.html, tudo em um arquivo só (~27 MB)
```

O `dist/` só existe depois de rodar o script e fica fora do Git.

## Como funciona

- **O app é um único JavaScript**, que monta a interface dentro de `<div id="app">`. O CSS define a aparência, com temas claro e escuro.
- **Manuais:** o app procura na página um bloco com `id="cs-doc-ssw06"` (ou `cs-doc-cfw500`) contendo o PDF em base64, e só o lê quando alguém abre o manual. Os arquivos de `assets/manuais/` criam esses blocos. Esse formato, em vez de carregar o `.pdf` direto, é o que permite abrir tudo sem servidor: o navegador bloqueia a leitura de arquivos do disco por `fetch`, mas deixa carregar scripts.
- **Sem internet:** nada é baixado da web. A única URL externa no código pertence a um modo da biblioteca jsPDF que o app não usa.
- **Folhas ligadas:** um diagrama pode ser dividido em várias abas. Uma "Conexão de saída" numa aba e uma "Conexão de entrada" em outra, com o **mesmo nome** (ex.: A1), são o mesmo fio. Cada conector mostra embaixo com qual folha está ligado ("→ Folha 2"), e o painel de propriedades tem o botão "Ir para…". Ao simular (F5), o app junta automaticamente a aba atual e todas as ligadas a ela, inclusive em cadeia; "Modo → Simular só este documento" simula a aba isolada.
- **Ligar folhas sem conectores:** botão direito numa aba → "Ligar com…". As folhas ligadas simulam juntas (ex.: bobina -K1 numa folha e contatos -K1 na outra). A ligação fica gravada no arquivo (`options.ligadas`) e as abas ligadas mostram um ícone de cabo.
- **Tela dividida:** arraste uma aba para baixo, sobre a área do desenho, e solte na metade direita (abre ao lado) ou esquerda (abre no editor), como no Windows; Esc cancela. Também pelo botão ao lado do "+" nas abas, "Ver → Dividir tela" ou botão direito na aba → "Abrir ao lado". As duas folhas são editáveis: o editor do app é um só, e ele passa para o lado em que você clicar, com a mesma vista (as folhas não mudam de lugar e o clique já age — seleciona, desenha, insere; arrastar da paleta também). A faixa colorida no topo marca o lado em edição. Na simulação, a folha do painel continua operável (botões e chaves) e o F5 inclui as duas.
- **Preferências** (tema, configuração de impressão) ficam no `localStorage` do navegador, nas chaves `comandosim.*`.

## Sobre o código

O `comandoweb.js` e o `comandoweb.css` vieram do arquivo único original, gerado por um empacotador (esbuild). O código-fonte de antes do empacotamento não está neste projeto. Por isso:

- **O código está formatado, mas os nomes internos continuam curtos** (`Dc`, `hn`, `A6`...), como o empacotador deixou. Textos, rótulos e estilos são fáceis de achar com busca (Ctrl+F). Para mudar a lógica, é preciso ler com atenção.
- A formatação foi conferida com o Prettier (`--debug-check`): a estrutura do código é idêntica à do arquivo original.
- O arquivo único original, sem formatação, continua como `ComandoWEB.html` na raiz, como referência, até a estrutura nova ser confirmada.

## Requisitos

- Um navegador atual (Chrome, Edge, Firefox ou Safari). Testado no Chrome e no Edge.
- Python 3, só se for usar o `scripts/construir.py` (opcional).

## Bibliotecas incluídas no app

| Biblioteca | Uso |
| --- | --- |
| PDF.js 3.11.174 (Mozilla) | Exibir os manuais |
| jsPDF | Exportar documentos em PDF |

Os manuais SSW06 e CFW500 são documentos da WEG e estão incluídos só para consulta.
