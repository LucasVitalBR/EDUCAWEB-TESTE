# Sala de aula online (NívelWEB)

Professor abre uma sala no computador do telão; cada grupo entra com um código. O CLP de cada grupo continua rodando no computador dele (ISPSoft + simulador + Comunicação-CLP), e o professor pode pôr esse CLP para comandar a malha de **nível** ou de **temperatura** da bancada do telão, ao vivo para a turma. Não há envio de programa: só os sinais viajam.

Estado (04/12/2026): versão **BUILD 20261204-174** no site de testes (`bancada-instrumentacao.vercel.app`, repositório `LucasVitalBR/bancada-instrumentacao`, ramo `main`). Próximo passo: mais testes com duas máquinas (telão + notebook do grupo) e, depois de aprovado, levar para `EducaWEB/NivelWEB` (ver "Levar para o EducaWEB").

## Como usar

- **Professor (telão):** aba **Sala** → *Sou professor · entrar com login* → código da sala (ou aleatório) e nomes dos grupos → *Abrir sala*. Na tabela, botões **Nível** / **Temperatura** na linha do grupo ligam o CLP dele àquela malha; *Parar* devolve a malha à bancada local.
- **Grupo:** aba **Sala** → **Entrar na sala** → só o código. O computador cai sozinho no próximo grupo livre (o aluno não escolhe nome). Conecta o software do CLP na aba **CLP** e marca **Pronto** quando terminar.
- **Conexão com o software do CLP é manual (decisão de 04/12/2026):** o aluno escolhe a porta do COMMGR e clica em **Conectar** na aba CLP. A página não conecta sozinha (não chamar o atalho da ponte automaticamente: o navegador pediria permissão a cada abertura, inclusive no telão).
- **Tabela do professor:** por grupo, *Computador* (conectado há…), *Situação* (pronto há… / trabalhando), *CLP e bancada do grupo (ao vivo)* — comunicação do CLP e quatro quadros: bomba (ligada/desligada e rotação %), resistência (ligada/aquecendo), nível atual e SP, temperatura atual e SP. A malha que o grupo comanda mostra os valores da bancada do telão (etiqueta **telão**). Botões **Nível**, **Temperatura** e **Ver bancada** sempre no mesmo lugar e com largura fixa: só acendem/apagam (Ver bancada fica apagado até o grupo ser ligado a uma malha e leva à aba Bancada 3D, que liga o modo teste).
- **Durante a ligação:** o tanque, os setpoints e as entradas do CLP do grupo vêm do telão; a bancada do grupo acompanha o nível e a temperatura de lá. Botões e chaves do painel (LIGA, DESLIGA, AUTO, seletora, emergência) valem dos dois lados. O dreno vale a última mudança (grupo ou telão).
- **Modo teste:** enquanto o professor estiver na aba **Bancada 3D** com o grupo ligado, só o telão comanda (botões, emergência, seletora, dreno, setpoints). No computador do grupo a bancada só mostra: painel igual ao do telão, setpoints e comandos com cadeado, cliques no painel 3D bloqueados (aviso). Quando o professor sai da bancada (ou clica em Parar), os comandos voltam ao grupo e o painel dele volta ao que era antes do teste (o dreno fica como o do telão).
- **Quem calcula o quê:** o programa roda só no computador do grupo (software do CLP + simulador); o CLP do telão não varre. Do telão vêm as entradas (X0/X1 boias, X5 TSH, X7 falha do inversor, botões, emergência, seletora, D1110 LT-101, D1111 TT-104, D200/D201 setpoints); do grupo vêm as saídas (Y0–Y4, D1116). As demais memórias (M, T, C, D internos) são do programa do grupo.
- **Descalibração:** no telão, Painel do processo → *Professor (erros injetados)* → erro de zero do LT-101 / TT-104. Entra no D1110/D1111 que o CLP do grupo lê; no modo teste a bancada do grupo mede com o mesmo erro (sem gravar no navegador dele) e volta ao que era ao fim do teste.

## Servidor (Supabase)

- Organização **EducaWEB**, projeto **educaweb-bancada-nivel**, região São Paulo (plano grátis: 2 projetos ativos por conta; o antigo SENAI - HUB foi apagado em 03/12/2026 para abrir vaga).
- Usado: **Realtime** (Broadcast + Presence, sem tabelas) e **Auth** (e-mail e senha só do professor).
- Professores: criados à mão em *Authentication → Users → Add user* (marcar *Auto Confirm User*). Cadastro público **desligado** (*Sign In / Providers → Allow new users to sign up*). Hoje: lucas.vital@ms.senai.br e ederson.cardoso@ms.senai.br.
- `sala-config.js`: URL do projeto e **publishable key** (pública). Nunca colocar a secret/service_role. Sem URL/chave = modo local (só entre abas do mesmo navegador, professor sem senha) para testes.
- Plano grátis pausa o projeto após ~1 semana sem uso: antes da aula, abrir o painel e *Restore* se estiver pausado.

## Arquitetura

- `sala.js` (`window.SALA`): login, sala, turma, ligação e a aba Sala. Carregado no fim do `index.html` (`sala-config.js` → `sala.js`).
- Transporte: WebSocket do Realtime (protocolo Phoenix, sem biblioteca) ou `BroadcastChannel` no modo local. Mesma interface: `track` (presença), `send` (broadcast), `close`.
- **Canal da sala** `nivelweb-sala-<código>`: a **presença** diz só quem está na sala (`id`, `role`, `entrouTs`), enviada uma vez ao entrar. O estado vai por broadcast `est`, a cada mudança e repetido a cada 2 s: professor manda `turma` (grupo ↔ computador) e `link` (quem comanda cada malha); grupo manda `pronto` e `clp` (comunicação, Y0–Y4, referência, mensagem do software do CLP). Cada estado leva `t` (hora) e vale sempre o mais recente.
- **Limite do Supabase:** cada computador pode atualizar a presença só ~10 vezes a cada 30 s; passou disso, o servidor manda `Client presence rate limit exceeded` e fecha o canal. Nunca colocar na presença dado que muda (CLP, D1116).
- **Canal do grupo** `nivelweb-sala-<código>-<id>`: só professor e aquele grupo, 5 mensagens/s em cada sentido.
  - `in` (telão → grupo): X0/X1/X7, D1110, D201, botões, SP de nível `spN`, erro de zero `lz` (nível); X5, D1111, D200, seletora, SP `sp`, erro de zero `tz` (temperatura); emergência; dreno do telão `dr`; `teste` (professor está na aba Bancada 3D = modo teste); nível e temperatura do tanque.
  - `out` (grupo → telão): Y0–Y4, D1116, comunicação ok, se o D1116 está no mapa (`ref`), partida da bomba (`drv`), dreno (`dr` com hora da mudança; no modo teste o telão não copia).
- Estado `clp` do grupo (broadcast `est`, no máximo 1/s): `on`, `ok`, `msg`, `y`, `ref`, `ln`, `tq` e o resumo da bancada `n` (nível %), `t` (°C), `spn`, `sp`, `rot` (rotação %), `heat` — valores inteiros para não mudar a cada décimo.
- Modo teste: `SALA.modoTeste()` (grupo); `App3D.painel({emerg, selRes, liga, desl, drain, drainPct, spN, sp, ltZero, ttZero})` copia o painel do telão; `travado()` em `app-3d.js` bloqueia cliques do 3D e troca setpoints/comandos por cadeado; `app-clp.js` ignora os controles da aba CLP.
- Ganchos na simulação: `plcCycle` chama `SALA.remoto` (professor: saídas vêm dos grupos, CLP local não roda) e `SALA.entradas` (grupo: entradas vêm do telão antes da troca com o software do CLP). `App3D.espelho`, `App3D.estado`, `App3D.setDrain(v, pct)`; em `modo-ispsoft.js`, `ISP.uiOvr` e `ISP.btnOvr`.
- Segurança da ligação: sem dados do grupo por mais de 3 s, as saídas daquela malha desligam no telão (aviso). Computador que some da lista só conta como saída depois de 8 s.
- Relógio da sala em Worker: a troca continua com a janela do aluno escondida atrás do ISPSoft; se a animação parar, o grupo roda a simulação por `App3D._tick`.

## Problemas encontrados no teste real (03/12/2026) e correções

| Sintoma | Causa | Correção |
|---|---|---|
| Ao clicar *Ver a bancada*, rodava 1–2 s e "desconectava" | Carga do 3D trava a página do telão (atraso subiu a ~800 ms) e o limite era 1,5 s | Limite de 3 s; volta sozinho quando os dados retornam |
| Coluna do CLP alternando *CLP desconectado* / *Comunicando* | Servidor guardava dois estados do mesmo computador e a tela pegava qualquer um | Campo `t` em cada estado; vale o mais recente |
| Ligação desfeita sozinha no meio do teste | Computador "piscava" fora da lista ao atualizar o estado | Tolerância de 8 s antes de considerar saída (dos dois lados) |
| Canal do grupo parava para sempre | Erro no canal não religava (só a conexão) | Reentra no canal após `phx_error`/`phx_close` |
| Janela do aluno atrás do ISPSoft parava a troca | Chrome congela animação e reduz timers em segundo plano | Relógio em Worker + `App3D._tick` quando a animação para |
| PID do aluno: tanque do telão enchia até o máximo | Atalho da bancada: D1116 = 0 vira 100 % quando a referência não vem do software do CLP | `SALA.refRemota()`: vale a referência do grupo (0 = velocidade mínima) |
| PID virava liga/desliga no telão | Telão com partida direta e o aluno com CF-500 | Partida do telão igual à do grupo enquanto ele comanda; volta ao parar |
| "Programa para de responder" ao entrar na sala | Botões e chaves do aluno (LIGA, AUTO…) eram trocados pelos do telão | Botão/chave acionado em qualquer lado vale |
| Nível parado em 25 % com a bomba a 100 % | Dreno do telão em 100 % (saída = entrada) e o dreno só era copiado no início | Dreno sincronizado: vale a última mudança. Além disso o dreno máximo caiu de 60 para 20 L/min (BUILD 20261203-171): com 60 L/min o dreno aberto acima de 50 % vencia a bomba e o nível empacava abaixo do setpoint |
| Grupo *Desconectado* no telão (mesmo com F5) enquanto o notebook do grupo diz conectado; com PID a malha cai sozinha | O estado do CLP ia na presença e o D1116 do PID muda o tempo todo: passava de ~10 atualizações/30 s e o Supabase fechava o canal do grupo (de novo a cada volta) | Presença só com quem está na sala; estado por broadcast `est` (BUILD 20261203-165). Teste: 75 s com D1116 mudando a cada 200 ms, 13/13 conectado |

Observações do teste:
- O PID do aluno chegou a mandar D1116 acima de 4000 (119–169 %): a escala da bancada é 0–4000. Conferir escala e sentido do PID no programa.
- O setpoint que vale na ligação é o do **telão** (D200/D201).
- Atraso medido: ~100–250 ms (inclui o ciclo de 200 ms).

## Mudanças de 03–04/12/2026 (BUILD 165 → 174)

| BUILD | Mudança |
|---|---|
| 165 | Presença só com quem está na sala; estado por broadcast `est` (grupo não cai mais com PID). Testado contra o Supabase real: 75 s, 13/13 conectado; ligação ao nível com ~235 ms. |
| 166 | **Modo teste**: professor na aba Bancada 3D com o grupo ligado → só o telão comanda; o grupo vê o painel igual ao do telão (emergência, seletora, LIGA/DESLIGA, dreno, setpoints), com cadeados e cliques bloqueados. Sai da bancada/Parar → comandos voltam ao grupo. |
| 167 | Descalibração (erro de zero LT-101/TT-104) do telão também aparece na bancada do grupo no modo teste. |
| 168 | Aba Sala centralizada e mais larga (até 1560 px); resumo ao vivo da bancada de cada grupo; botão Ver bancada na linha do grupo. |
| 169 | Tirado o "Ver a bancada" de cima (ao lado das malhas). |
| 170 | Nível, Temperatura e Ver bancada fixos (só acendem/apagam), sem deslocar e causar clique errado. |
| 171 | **Bancada:** dreno máximo 60 → 20 L/min (bomba a 100 % = 30 L/min = 1,5× o dreno máximo; qualquer setpoint alcançável) e tanque ×6 mais rápido (era ×4). Ex.: dreno 80 %, de 39 a 60 % em ~34 s, bomba ~41 % no SP. Ganhos de PID antigos podem precisar de ajuste. |
| 172 | **Modo padrão = software do CLP + inversor** (partida CF-500; chave nova `nivel-partida-bomba-v2`). "Simular sem programa" só existe na aba Bancada 3D; a aba CLP só informa o modo. Ao parar a demonstração, a partida volta ao inversor. |
| 173 | **Gráficos:** setpoint em tracejado claro (antes igual à cor do valor), leitura do mouse legível, eixos/grade mais claros, fundo do ampliado opaco; redesenho ~20 quadros/s só com gráfico aberto (antes 1/s, só fluía com o mouse em cima), linha até o "agora". Registro continua 0,5 s / 15 min. |
| 174 | Régua do tanque: números de 5 em 5 em letra pequena e risquinhos de 1 %. |

## Pendências

- Testes com duas máquinas (telão + notebook) na versão 174: grupo estável com PID, modo teste (cadeados, emergência/dreno/setpoint espelhados), descalibração, resumo ao vivo, novo dreno/tempo do tanque.
- Teste completo com dois grupos ao mesmo tempo (um no nível, outro na temperatura) em computadores diferentes. Observação: "Ver bancada" de qualquer grupo põe **todos** os grupos ligados em modo teste (a bancada do telão é uma só).
- Canais privados (Realtime Authorization) para que só quem tem login/código entre nos canais; hoje o canal é público para quem sabe o código.
- Consumo do plano grátis (mensagens/mês) numa aula inteira.
- Botão para o professor ver/ajustar setpoints do grupo? Hoje vale o do telão.
- Histórico/checklist por grupo (etapa 5, opcional).

## Teste com o TIA Portal deste PC (em andamento, 04/12/2026)

Pedido do Lucas: abrir um projeto no TIA Portal, montar um PID, testar toda a comunicação e fazer o tutorial. Regra: **não mudar IP nem configuração do Windows** (o PC está configurado para uma bancada Siemens real); testar **só no PLCSIM Advanced**, nunca carregar na bancada real.

Levantado neste PC: TIA Portal V20 (STEP 7 + Openness V20), PLCSIM V20 e **PLCSIM Advanced V7.0** (API em `C:\Program Files (x86)\Common Files\Siemens\PLCSIMADV\API\7.0\`). Adaptador "Siemens PLCSIM Virtual Ethernet Adapter" (Ethernet 5) já existe com 169.254.124.254/16; o CLP virtual pode usar 169.254.124.10/255.255.0.0 sem mexer no Windows. A placa da bancada real é a "Ethernet" (192.168.0.10/24).

Bloqueios:
1. Usuário fora do grupo local **"Siemens TIA Openness"** (necessário para criar o projeto por script). Comando, numa janela de PowerShell **como administrador**: `Add-LocalGroupMember -Group "Siemens TIA Openness" -Member "SFIEMS\lucas.vital"`; depois sair e entrar no Windows.
2. ~~PLCSIM Advanced em Softbus~~ **resolvido** (autorizado pelo Lucas): modo `TCPIPSingleAdapter`. O PLCSIM tem licença (o CLP virtual liga). `tia/plcsim-ligar.ps1` liga o CLP virtual "EducaWEB_Bancada" em 169.254.124.10 e o mantém ligado (responde ao ping); criar `tia/plcsim-run.txt` pede RUN e `tia/plcsim-parar.txt` desliga.
3. Prontos e ainda não executados: `tia/fontes/` (DB `Bancada`, FBs `Comunicacao` e `Controle`, OB1, OB `PID_Ciclico` com PID_Compact) e `tia/criar-projeto.ps1` (Openness: projeto, CPU, IP, PID_Compact, importa as fontes, compila e carrega no PLCSIM). O Openness confirmou o bloqueio 1: "Owner 'SFIEMS\lucas.vital' ... is not member of the windows group 'Siemens TIA Openness'".

**Andamento (04/12, 18:24):** grupo liberado (UAC), rodando via `runas` (senha a cada vez). `criar-projeto.ps1` já cria o projeto, CPU 1511-1 PN **V2.9** (única no catálogo), IP, segurança sem senha (Full access, dados confidenciais sem senha), PID_Compact **V2.4** e gera os blocos das 3 fontes; **compila com 0 erros**. Falta: o carregamento no PLCSIM dá "Connect to module PLC_Bancada failed" (o CLP virtual responde ao ping em 169.254.124.10). Depois de sair e entrar no Windows, rodar direto daqui, sem runas.

**Andamento (06/12):** projeto criado e compilado pelo Openness sem erros (`tia/criar-projeto.ps1`). CLP virtual no PLCSIM Advanced (TCP/IP, 169.254.124.10) responde a ping e à porta S7 (102), mas o **carregamento falha** com "Connect to module PLC_Bancada failed" (também no `GoOnline`; mesmo após reiniciar o TIA). Falta: carregar pela janela do TIA (Carregar → interface PLCSIM Virtual Ethernet Adapter) para ver a causa, colocar em RUN e testar Modbus (502). Tutorial escrito em `tia/TUTORIAL-SIEMENS.md` (ainda sem validação no CLP). `tia/carregar.ps1` repete só o carregamento.

**Resultado (06/12, 15:40): FUNCIONOU no PLCSIM Advanced.** O carregamento só falhava pelo Openness; pela janela do TIA (Carregar → "Siemens PLCSIM Virtual Ethernet Adapter" → buscar → aceitar o aviso do certificado) carregou. Erro de compilação achado e corrigido: `Mode` do PID_Compact é InOut e não aceita constante (usar variável temp `#Modo`). Teste Modbus 169.254.124.10:502: escrita de `HR[0]` chega em `%I` (a escrita em `%IW0` pelo programa é aceita), partida com selo liga %Q0.0/0.1/0.3, emergência liga o alarme %Q0.4 e desliga a marcha, PID escreve a referência em `HR[5]` (2306 → 2706). Falta: teste de temperatura, teste com a página (ponte) e a revisão dos acentos nos comentários do SCL (o TIA mostra mojibake; importar o fonte como ANSI ou sem acentos).

**Teste com a página (06/12):** a página (servida pela ponte, no Chrome) conectou no CLP virtual, LIGA acionou bomba, VY-01 e sinaleiro, e o PID em malha fechada segura o nível no setpoint (dreno aberto: nível 50 %, bomba 14 %). Dois acertos no PID: precisa estar numa **interrupção cíclica (OB30)** e usar `Config.InputPerOn := FALSE` (senão lia a entrada analógica = 0). O carregamento por Openness (`tia/carregar.ps1`) passou a funcionar depois de aceitar o certificado uma vez pela janela do TIA. Os sites na Vercel deram timeout neste PC. O servidor Modbus do CLP aceita uma conexão por vez.

Próximos passos depois dos bloqueios: script Openness (projeto `EducaWEB_Bancada`, CPU 1511-1 PN, IP 169.254.124.10, DB `Bancada` não otimizado com `HR` Array[0..9] of Word, `MB_SERVER` porta 502, OB1 com `MOVE HR[0] → %IW0`, partida com selo, PID_Compact do nível em OB30 → `HR[5]`, temperatura com histerese), compilar, carregar no PLCSIM Advanced, testar com a ponte e a página, e escrever o tutorial no Passo a passo.

## Plano: CLP Siemens (TIA Portal) por Modbus TCP (04/12/2026)

Objetivo: a bancada conversar com CLPs Siemens (S7-1200/1500) programados no TIA Portal, sem mudar a bancada 3D. Só mudam a ponte (`ponte.js`, dentro do `Comunicacao-CLP.cmd`) e a tela de configuração (`modo-ispsoft.js`).

**Hoje:** página → `http://localhost:8765/api` (`connect`, `xchg {x, d, ry, rd}`, `disconnect`) → ponte → Modbus ASCII com endereços do simulador Delta (bits 0x0400/0x0500, D 0x1000). A interface `xchg` já é genérica: a ponte só precisa de outro "driver".

**Caminhos comparados:**

| Caminho | Prós | Contras |
|---|---|---|
| **Modbus TCP** (`MB_SERVER` no TIA) — escolhido | Serve para qualquer CLP com Modbus TCP; sem biblioteca externa na ponte | O aluno mapeia as entradas num DB |
| Protocolo S7 (PUT/GET) | Endereços %M/%DB direto | Só Siemens; exige PUT/GET e DB não otimizado; biblioteca nativa |
| Simulador avançado do TIA (API) | Escreve direto em %I | Licença paga, .NET na ponte. O simulador comum não se comunica com programas de fora |

**Mapa de endereços (driver `modbus-tcp`):**

| Sinal da bancada | Modbus | No CLP Siemens |
|---|---|---|
| Entradas (boias, botões, TSH, falha…) | registrador 0 (FC06), bytes na ordem de %IW0 | Rede 1 do OB1: `MOVE "Bancada".HR[0] → %IW0`; depois o programa usa `%I0.0` … `%I1.7` (DB do `MB_HOLD_REG`: `HR` = `Array[0..9] of Word`) |
| Saídas (bomba, VY, resistência, sinaleiro, alarme) | coils 0–15 (FC01, só leitura) | `%Q0.0` … `%Q1.7` (o `MB_SERVER` liga as coils às saídas) |
| Nível, temperatura, setpoints (bancada → CLP) | registradores 1–9 (FC06) | `"Bancada".HR[1]` … `HR[9]` |
| Referência de velocidade (CLP → bancada) | registrador escolhido (FC03) | `"Bancada".HR[n]` |

A tela mostra os nomes como no TIA (%I0.2, %Q0.0, HR[1]): o registrador 0 é "mascarado" como entradas pelo MOVE para %IW0 (o CLP lê as entradas físicas no início do ciclo e a rede 1 as sobrescreve). A ponte monta a palavra com %I0.x no byte alto e %I1.x no baixo, para o MOVE cair certo. **A confirmar no TIA:** se o S7-1200/1500 aceita MOVE para %IW0 (senão, copiar para %MW0 e mostrar %M). A ponte reenvia tudo a cada 2 s (como no Delta), para o CLP não ficar com valor velho depois de um download.

**Fases:**

- [x] 1. Ponte com drivers (BUILD 175): `connect {driver, host, port}`; `delta` (padrão, como hoje) e `modbus-tcp` (MBAP, unidade 1, porta 502). `ping` informa `drivers` para a página detectar ponte antiga.
- [x] 2. Tela (BUILD 175): "Tipo de CLP" = simulador no PC (como hoje) ou CLP na rede (Modbus TCP) com IP e porta; nomes dos endereços como no TIA (%I0.0…, %Q0.0…, HR[1]…; BUILD 176).
- [ ] 3. Guia do aluno no TIA: DB `Bancada`, bloco `MB_SERVER` (porta 502, `MB_HOLD_REG` = DB), exemplo do controle de nível, IP na mesma rede.
- [ ] 4. Teste com CLP real (S7-1200) ou simulador avançado. Até aqui: ponte testada contra um servidor Modbus TCP de mentira (entradas em R0, Q0.0, R1 e R5, exceção de endereço, CLP desligado) e contra um simulador Delta de mentira (compatibilidade com a página antiga); página testada no Chrome sem janela (seletor de tipo, IP guardado, bomba ligada pela Q0.0, sem erros no console).
- [ ] 4b. Textos que ainda falam só do software do CLP: card "Partida da bomba" (Y0/D1116), "Modo de comando" na aba CLP e o Passo a passo.
- [ ] 5. Opcional: driver `s7` (PUT/GET).
- [ ] 6. Aprovação do Lucas e envio ao EducaWEB (ver "Levar para o EducaWEB").

**Riscos:** sem CLP Siemens ou simulador avançado não dá para testar com o TIA de verdade; Modbus TCP não tem senha (aceitável na rede da escola); o aluno precisa baixar de novo o `Comunicacao-CLP.cmd` (a página avisa quando a ponte é antiga). Decisão do Lucas (04/12/2026, BUILD 179): na aba CLP a lista mostra **Delta (ISPSoft)** e **Siemens (TIA Portal)** (exceção pedida por ele à regra de não citar fabricantes); as caixas "Como preparar o programa no TIA Portal" e "Mapa de E/S" ficam fixas (sem recolher). As mensagens da ponte continuam genéricas.

## Levar para o EducaWEB

1. Copiar `sala.js`, `sala-config.js` e as mudanças de `index.html` (aba Sala, selo `#salaChip`, CSS `.sala-*`, `.spbox.lock`, `.lock3`, gráficos `.trtip`/`.trend3d`/`.kvcw`, carregamento no fim), `app-3d.js` (ganchos, `espelho`, `estado`, `painel`, `travado`, `setDrain`, `refRemota`, dreno 20 L/min e tempo ×6, gráficos, régua), `app-clp.js` (controles travados no modo teste), `app-drives.js` (padrão CF-500), `modo-direto.js` (aba CLP sem escolha de modo) e `modo-ispsoft.js` (`uiOvr`, `btnOvr`) para `EducaWEB/NivelWEB/`. Mais simples: comparar arquivo por arquivo com o `git diff` deste repositório desde `76784c5`.
2. Manter no EducaWEB o link do logo `../index.html` (aqui aponta para educaweb.online) e não copiar `robots.txt`/`README.md` deste repositório.
3. Conferir se o `vercel.json` do EducaWEB permite WebSocket para `*.supabase.co` e Worker por `blob:` (cabeçalhos de segurança).
4. Subir o `BUILD`, testar professor + grupo e publicar.

## Testes

Página de teste temporária com 2–3 `iframe` (professor e grupos) e CLP simulado no lugar do software do CLP (`ISP.cycle` substituído), rodada no Chrome sem janela, com o modo local ou com o Supabase real. Os resultados estão nos commits de 03/12/2026.

Em 03–04/12: (1) script Node que roda o `sala.js` real em dois contextos (professor + grupo) contra o Supabase, com D1116 mudando a cada 200 ms; (2) cópia local do site com `sala-config.js` vazio (modo local) servida em `localhost`, página com telão e grupos lado a lado em `iframe`, verificando modo teste, cadeados, clique real bloqueado no 3D, espelho de emergência/dreno/setpoint/descalibração, posições fixas dos botões, cores e redesenho dos gráficos.

## Plano: processo realista e auto ajuste do PID (06/12)

Princípio: a imperfeição vem da **bancada (planta)**, igual para qualquer CLP (Delta, Siemens...). O PID de cada CLP é do aluno; quem programar melhor, tem curva melhor. Nada é ajustado para uma marca.

- [x] Física (BUILD 183): atraso de transporte de 2,5 s e inércia da vazão (2,5 s) antes de chegar ao tanque; ruído de medição do LT-101 e marolas lentas; deriva da vazão (±5 %).
- [x] (feito: inércia e atraso em segundos reais, rampa do inversor no modelo) Dar mais atraso/ganho à planta para um PI comum passar 3 a 4 pontos do setpoint (hoje ~1,5 ponto com ganho 3 e Ti 15 s).
- [x] (BUILD 187) **Auto ajuste da bancada** (`autoajuste.js`; ainda a validar com os alunos; a previsão é do modelo ideal, o CLP real fica um pouco pior) (aba CLP): botão que faz um teste em malha aberta na própria bancada (degrau na referência da bomba, sem depender do programa do CLP), identifica o modelo (ganho K, constante de tempo T, atraso L) e calcula **Kp, Ti e Td** sugeridos (métodos de Ziegler-Nichols e Cohen-Coon, com a escolha do método). Mostra a curva do teste e as contas. O aluno digita os valores no PID do CLP dele.
- [ ] Texto didático: por que o primeiro PID é ruim (overshoot, oscilação) e como cada parâmetro muda a curva.

### Auto ajuste ao vivo (BUILD 193)

- [x] **Ensaio na planta real**: a bancada assume a bomba (`App3D.ensaioBomba(u)`), leva o nível ao ponto de operação, mede a linha de base e aplica o degrau na velocidade, com gráfico ao vivo (nível e bomba). Identifica R e o atraso por mínimos quadrados (integrador com atraso + deriva) e calcula Kp, Ti e Td (ZN PID, ZN PI, SIMC). Exige inversor selecionado (partida direta não tem velocidade). A previsão ainda usa o modelo ideal (`PLANTA`).
- [x] **Indicador do tipo de controle** (`App3D.tipoControle()`): só informativo, lê a referência de velocidade que o CLP escreve (últimos 20 s): fixa = liga/desliga, variando = analógico (PID?). Vale para qualquer marca.
- [x] **Conversão de unidades** por CLP (Kp, banda proporcional, Ti em s/ms/min/repetições por min, Ki, Kd) e a equação ISA usada.
- [x] Rampa do inversor de **3 s** (0 a 100 %, antes 10 s) e leitura da rotação da bomba atualizada a cada quadro, sem pular valores.
- [x] Programa do CLP (`3-PID.scl`) voltou a ser só o PID_Compact padrão, sem ganhos forçados.
- [ ] Validar com os alunos; conferir no manual de cada CLP as unidades reais.
- [x] (BUILD 195) **Sugestões por CLP**: os campos de endereço analógico ficam vazios, com o valor sugerido em cinza (Delta: D1110 nível, D1111 temperatura, D201 SP nível, D200 SP temperatura, D1116 referência; Siemens: HR1, HR2, HR3, HR4, HR5). O aluno escolhe o que usar; nada é preenchido sozinho. Escalas fixas: nível e SP 0..2000, temperatura 10 = 1 °C, referência da bomba 0..4000 = 0..100 %. O painel mostra "referência da bomba = 1800 → 45 %".

### Passo a passo do Siemens (BUILD 197)

- [x] Aba **Passo a passo** com seletor **Delta / Siemens** (`guia.js`): 17 passos Siemens no mesmo padrão do Delta (preparar o PC, CLP virtual, programar no TIA, conectar a bancada, extra com PID e auto ajuste), código com botão **Copiar código** e 10 problemas comuns. O código mostrado vem de `tia/guia/Main.scl` e `tia/guia/PID.scl` (o bloco Comunicacao é o mesmo de `tia/fontes/2-Programa.scl`).
- [x] **Teste final no PLCSIM** (programa do guia + ganhos do auto ajuste, ZN PI Kp 7,1 / Ti 17,5): LIGA/DESLIGA/emergência (referência 0, bomba desce em ~3 s); bomba em 100 % quando longe do setpoint; dreno 60 % → setpoint 75 com overshoot de ~2,4 pontos; dreno 100 % → bomba em 100 % e nível travado em ~64 %; dreno 30 % → overshoot ~8 pontos e descida lenta (bomba no mínimo); dreno 80 % → subida lenta, sem overshoot.
- [ ] Sem prints do TIA Portal no guia Siemens (só texto e código); os rótulos de menu foram conferidos pela API do TIA, não clicando na janela.

- (BUILD 197+) `tia/carregar.ps1 -Projeto <parte do nome>` escolhe o projeto quando há mais de um TIA aberto; `tia/trocar-pid.ps1 <arquivo.scl> [-Projeto nome]` converte o OB do PID em OB30. **PLCSIM Advanced V7.0 não simula S7-1200** (só S7-1500 e ET 200SP): projetos 1214C não carregam nele; use CPU 1511-1 PN.

### Aplicar no CLP (BUILD 205)

- [x] Botão **Aplicar no CLP** no cartão do auto ajuste: o site grava Kp × 100, Ti × 10 e Td × 10 (décimos de segundo) em três registradores mapeados (campos novos no Mapa de E/S; no Siemens são preenchidos sozinhos com HR[6], HR[7] e HR[8]). O programa de exemplo (`tia/guia/PID.scl`) lê esses registradores e atualiza `Retain.CtrlParams`. No Delta o botão grava nos registradores D mapeados, mas o programa do aluno precisa ler e converter para a instrução PID (não testado).
- [x] Ensaio agora usa um **pulso** (sobe 30 s e volta 25 s) e ajusta o modelo "integrador com atraso" com a deriva medida antes e depois; as rodadas ficaram próximas (atraso 3,0 e 3,8 s; SIMC Kp 6,7 e 5,7). Antes, o atraso variava de 0,5 a 5,3 s entre rodadas.
- Teste no PLCSIM: ganhos aplicados (Kp 5,65 / Ti 30 s), setpoint 50 → 70: bomba em 100 % até perto do valor, chegada em ~70 s, sem overshoot.

### Ajuste fino em até 3 rodadas (BUILD 207)

- [x] Cartão **Ajuste fino**: com o CLP em RUN e o PID controlando, a bancada muda o setpoint em 10 pontos, mede overshoot, variação final e tempo de subida da resposta **real do PID** e sugere Kp e Ti corrigidos (**Aplicar ganhos corrigidos no CLP**). Limite de **3 rodadas** (depois a medição não melhora mais; botão Zerar rodadas). Sem nenhuma rodada o PID fica no cenário menos eficiente (ganhos de fábrica).
- [x] Teste no PLCSIM partindo de Kp 13,5 / Ti 7,5 (agressivo): variação final **±8,3 → ±4,7 → ±1,2 pontos** em 3 rodadas (Kp 13,5 → 8,8 → 5,7; Ti 7,5 → 10,5 → 14,7 s).

## Passo a passo Siemens com prints (BUILD 209)
Guia Siemens refeito no padrao do Delta: 20 prints reais (TIA Portal V20, PLCSIM Advanced e site local) em guia/siemens-*.png (originais em guia/orig). Novo passo do Ajuste fino (3 rodadas), aviso de que o PLCSIM Advanced so simula S7-1500, problemas comuns novos e secao 3b do TUTORIAL-SIEMENS.md atualizada. Comentarios dos blocos de exemplo reimportados com UTF-8 BOM para os acentos aparecerem certos no TIA.
