# NucleoFluidos (HidráulicaWEB e PneumáticaWEB) — instruções para o Claude Code

Editor e simulador web de circuitos **hidráulicos e pneumáticos**, em **português**, com símbolos pela **ISO 1219** (parte elétrica: IEC 60617). Faz parte da plataforma **EducaWEB**, na pasta irmã do `ComandoWEB`.

- Idealizado por **Lucas Ferreira Vital e Ederson Ivan Cardoso**; desenvolvido por **Lucas Ferreira Vital**.
- Projeto pessoal de Lucas, sem vínculo com o SENAI. Responda em **português**, com textos **curtos e objetivos**.
- **Sem vínculo com software ou empresa de terceiros:** não citar nem se inspirar em outros programas (nomes, marcas, nomes de componentes, textos, arquivos de exemplo) em código, textos, docs ou histórico. Símbolos pela norma, código e textos próprios.

## Regras do projeto

1. **Abrir com dois cliques em `../HidraulicaWEB/index.html` (ou Pneumática), sem build e sem servidor.** Scripts clássicos (`<script src>`), **sem módulos ES** (o Chrome bloqueia módulos em `file://`). Cada arquivo acrescenta sua parte ao objeto global `window.FW`, na ordem do HTML.
2. **Nenhum texto da interface no código.** Tudo em `assets/js/i18n/pt-BR.js`, lido com `FW.t('chave', {vars})` (`{app}` vira o nome da edição).
3. **Toda mudança no desenho passa por `FW.doc.mudar(fn)`** (é o que permite desfazer).
4. **Versão sobe a cada entrega:** uma linha no topo de `FW.HISTORICO` (`assets/js/nucleo/versao.js`) e no `docs/CHANGELOG.md`. A 1.0 só quando o Lucas aprovar para as turmas.
5. **Símbolos desenhados pela norma** (ISO 1219; IEC 60617 na elétrica). Base: `manuais/Simbologia-ABNT-resumo.pdf` (também em Ajuda > Normas e simbologia, gerado em `assets/manuais/simbologia.js` por `scripts/construir.py manuais`).
6. **Barra de cima e tokens de cor do ComandoWEB** (logo + nome + versão + menus; barra de ícones com play/pausa/parar; `--bg`, `--chrome`, `--accent`…, tema claro/escuro). Biblioteca em árvore à esquerda; dois cliques no componente abrem a janela de configuração.
7. Unidades padrão brasileiras: **bar, l/min, mm, N** (com troca para MPa/psi).
8. Arquivos do usuário: JSON legível, `.fwh` (hidráulica) e `.fwp` (pneumática), campo `formato: 'fluidweb'`, `versaoFormato`. Abrir também lê arquivos `.ct` (`compat/ct.js`, conversão com relatório).
9. Testar no navegador antes de entregar (Playwright em `tests/`). Sem erros no console.
10. Links entre páginas com `index.html` explícito (abre por `file://`).

## Estrutura

- `nucleo/` — `fw.js` (namespace), `versao.js`, `idioma.js`, `documento.js` (`FW.doc`, desfazer).
- `simbolos/iso1219.js` — `FW.sym`: primitivas em mm (quadrado Q = 10 mm), `FW.sym.valvula(cfg)`.
- `biblioteca/` — `FW.biblioteca.registrar/def/lista/prop/propsPadrao/miniatura`; componentes de fluido, elétricos, digitais, GRAFCET, analógicos, comunicação (entrada/saída externa, distribuidor, lista de bornes) e complementares (módulo sequenciador, seqüenciador de 12 passos).
- `simulacao/` — `hidraulica.js` (`FW.sim`: iniciar F9 / pausar F8 / parar F5, `avancar(s)`, `pressao(id, porta)`, `vazao(id)`; rede de nós de pressão, passo implícito de 5 ms, perdas Δp = R·Q²; edição P usa as leis do ar com bocal ISO 6358), `eletrica.js` (rede resistiva 24 V), `digital.js`, `grafcet.js`, `analogico.js`.
- `interface/` — `app.js`, `editor.js`, `desenho.js` (`FW.render`), `paleta.js`, `janela.js`, `diagrama.js`, `estado.js` (diagrama de estado), `funcional.js` (diagrama funcional), `folha.js`, `lista.js`, `caminhos.js`, `grandezas.js`, `desenhos.js`, `modulo.js`, `arquivos.js`, `guia.js`, `icones.js` (`FW.logo`).
- `compat/` — `ct.js` e `ct-tabelas.js`: leitura de arquivos `.ct`.
- `exemplos/exemplos.js` — `FW.exemplos` (Arquivo > Exemplos).
- Edição: `<html data-edicao="H|P">`; `FW.nomeApp()` dá o nome (HidráulicaWEB / PneumáticaWEB).
- Linhas: traçado automático (`FW.geo.rota`) ou `linha.pontos` depois de arrastar um trecho.
- Marcas/sensores: aba **Sensores** na janela do cilindro; nomes sem diferença de maiúsculas (F1 = f1).

## Build e testes

- `py scripts/construir.py` → `dist/EducaWEB-Fluidos.html` (no PC o Python é `py`).
- Testes: `cd tests && npm install && node fumaca.js` (usa o Chrome instalado; capturas em `tests/saida/`). Outros testes por área em `tests/*.js`.

## Estado atual

v0.80 Beta. Hidráulica e Pneumática com biblioteca de componentes, simulação, parte elétrica, módulo digital, GRAFCET, diagramas de estado e funcional, folhas ligadas, guia de simbologia e reporte de erro. Em teste com alunos por uma semana.
