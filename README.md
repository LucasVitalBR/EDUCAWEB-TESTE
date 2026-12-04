# EducaWEB

Plataforma de aprendizagem virtual com simuladores que rodam direto no navegador, em português, sem instalação e sem servidor.

Idealizado por **Lucas Ferreira Vital** e **Ederson Ivan Cardoso**; desenvolvido por **Lucas Ferreira Vital**. Todos os direitos reservados.

## Aplicações

1. **ComandoWEB** (`ComandoWEB/`) — comandos elétricos industriais (partidas de motores, contatores, relés térmicos, temporizadores, soft-starters e inversores WEG).
2. **HidráulicaWEB** (`HidraulicaWEB/`) — hidráulica e eletro-hidráulica pela norma ISO 1219.
3. **PneumáticaWEB** (`PneumaticaWEB/`) — pneumática e eletropneumática (compressor, unidade de conservação, válvulas, cilindros, lógica digital e GRAFCET).

`NucleoFluidos/` é o código compartilhado pela Hidráulica e pela Pneumática (antes chamado FluidWEB).

## Como usar

Dois cliques no `index.html` para abrir o portal do **EducaWEB**.

## Arquivos gerados

`dist/` não fica no repositório. Para gerar o arquivo único dos fluidos: `py scripts/construir.py` dentro de `NucleoFluidos/` (gera `dist/EducaWEB-Fluidos.html`).

## Pasta temporária
