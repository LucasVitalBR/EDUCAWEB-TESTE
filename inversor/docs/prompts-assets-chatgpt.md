# Prompts de assets para o ChatGPT (gerador de imagens)

Como usar: cole o **bloco de estilo** no início de CADA prompt, para manter tudo coerente.
Peça sempre **uma imagem por vez**, fundo liso e sem texto inventado (o texto/valores eu coloco em código).

## Bloco de estilo (colar sempre)

```
Estilo: ilustração técnica 3D realista de equipamento industrial, iluminação de estúdio suave,
cores: azul WEG (#0B3FA8), cinza-claro (#D9DDE3), amarelo de segurança (#F2B600), aço escovado.
Sem logotipos de terceiros, sem texto, sem pessoas, sem marca d'água.
Fundo: cinza neutro liso (#E6E8EB), sem sombras projetadas no fundo, objeto inteiro visível e centralizado.
Resolução 2048x2048.
```

## 1. Cena de referência (hero) — usar como guia visual

```
[bloco de estilo] Cena de bancada didática industrial em perspectiva 3/4: motor elétrico trifásico azul
de 15 kW sobre base metálica cinza, acoplado por duas polias e correias em V a um triturador industrial
cinza-escuro com tremonha amarela e preta; proteção de correia em tela amarela; piso de galpão industrial
com leve desfoque ao fundo. Composição horizontal 16:9, espaço livre à direita para painéis de interface.
```

## 2. Inversor CFW500 (frente, vista ortogonal)

```
[bloco de estilo] Inversor de frequência compacto cinza-claro, vista frontal estritamente ortogonal (sem perspectiva),
corpo retangular vertical com tampa superior, janela de teclado com display LCD verde-claro desligado,
botões de navegação circulares (cima, baixo, esquerda, direita, centro), dois botões menores laterais,
botão verde (liga) e botão vermelho (desliga), ventilação em frestas na parte superior e inferior,
bornes de potência na parte inferior. Sem texto legível.
```

## 3. Inversor — vista 3/4 e vista lateral (2 imagens separadas)

```
[bloco de estilo] O mesmo inversor compacto cinza-claro em vista 3/4 superior esquerda.
```
```
[bloco de estilo] O mesmo inversor compacto cinza-claro em vista lateral direita ortogonal, mostrando a profundidade.
```

## 4. Motor de indução

```
[bloco de estilo] Motor elétrico de indução trifásico azul, carcaça aletada, caixa de ligação lateral,
ventilador traseiro com tampa, pés de fixação, ponta de eixo com chaveta, vista 3/4 frontal-direita.
Sem logotipo.
```
```
[bloco de estilo] O mesmo motor azul em vista lateral ortogonal, ponta de eixo à direita.
```

## 5. Triturador industrial

```
[bloco de estilo] Triturador industrial de duplo eixo, estrutura em aço cinza-escuro, tremonha superior
com listras amarelas e pretas de segurança, saída inferior para esteira, polia de entrada na lateral, vista 3/4.
```

## 6. Polias e correias

```
[bloco de estilo] Conjunto de duas polias de aço com canais em V e correias em V pretas, vista frontal ortogonal,
polia motora menor e polia movida maior, cubos com chaveta, sem proteção.
```

## 7. Textura de fundo (galpão)

```
Interior de galpão industrial, piso de concreto polido com faixa amarela de demarcação,
estrutura metálica azul ao fundo, iluminação fria, profundidade de campo rasa, sem pessoas, sem texto, 16:9.
```

## 8. Ícones da interface (conjunto)

```
Conjunto de 12 ícones lineares em azul claro sobre fundo azul-marinho (#0A1B33), grade 4x3, traço uniforme:
tensão (onda senoidal), corrente (A em círculo), frequência (pulso), rotação (velocímetro), carga (haltere/peso),
liga (play), para (quadrado), reset (seta circular), alarme (sino), ajuda (interrogação), parâmetros (engrenagem), gráfico (barras).
Sem texto.
```

---

## Como eu uso o que você gerar

- **Imagens 2 a 6:** servem de referência de forma/cor para eu construir os modelos 3D em código, ou, se você tiver
  a ferramenta de assets 3D, para converter em GLB. Vistas ortogonais (frente/lateral) ajudam muito nas proporções.
- **Imagem 7:** vira fundo da cena.
- **Imagem 8:** vira os ícones do painel.
- Salve em `assets/` com nomes como `inversor-frente.png`, `motor-3-4.png`, `triturador.png`.
