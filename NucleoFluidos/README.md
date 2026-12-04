# FluidWEB

Editor e simulador de circuitos hidráulicos e pneumáticos que roda no navegador, em português, com simbologia ISO 1219.

Idealizado por Lucas Ferreira Vital e Ederson Ivan Cardoso; desenvolvido por Lucas Ferreira Vital. Versão 0.1 Beta (em desenvolvimento).

## Usar

Dois cliques no `index.html` e escolha **Hidráulica** ou **Pneumática**. Não precisa de internet, servidor nem instalação.

## Estrutura

```
FuidWEB/
├── index.html            Tela de escolha (Hidráulica / Pneumática / ComandoWEB)
├── hidraulica.html       App na edição hidráulica
├── pneumatica.html       App na edição pneumática
├── assets/
│   ├── css/              Estilos (mesmo padrão visual do ComandoWEB)
│   └── js/
│       ├── nucleo/       Namespace, versão, idioma, documento, geometria, desfazer
│       ├── i18n/         Textos da interface (pt-BR)
│       ├── simbolos/     Primitivas de desenho ISO 1219
│       ├── biblioteca/   Componentes hidráulicos e pneumáticos
│       └── interface/    Menus, paleta, folha, propriedades, diálogos
├── docs/                 Histórico de versões
├── exemplos/             Circuitos de referência (.fwh / .fwp)
├── scripts/              construir.py (arquivo único em dist/)
└── tests/                Testes automáticos (Playwright)
```


