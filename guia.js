/* Aba "Passo a passo": guia para instalar o software do CLP (ISPSoft + COMMGR), a ponte de comunicação
   e conectar a bancada. Texto curto em cima, prints embaixo. Os prints ficam em guia/ e foram feitos no
   ISPSoft 3.24 e no COMMGR 2.11 (CLP simulado DVP-SX2). O passo 2 usa ilustração (instalação).
   Progresso salvo no navegador (localStorage). */
(function () {
  "use strict";
  const KEY = "nivel-guia-v3";
  const LINK_DOWN = "https://www.deltaww.com/en-US/service-support/download-center?sectionId=2&query=ispsoft";

  // ---------- ilustração do passo sem print (instalação) ----------
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const t = (x, y, s, o) => `<text x="${x}" y="${y}" font-size="${(o && o.s) || 12.5}" ${(o && o.b) ? 'font-weight="700"' : ""} fill="${(o && o.c) || "#0F2236"}"${(o && o.a) ? ` text-anchor="${o.a}"` : ""}>${esc(s)}</text>`;
  const btn = (x, y, w, h, s, pri) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${pri ? "#EE7A10" : "#fff"}" stroke="${pri ? "#EE7A10" : "#0F2236"}" stroke-width="1.5"/>${t(x + w / 2, y + h / 2 + 4.5, s, { a: "middle", b: 1, c: pri ? "#fff" : "#0F2236" })}`;
  const linha = (x, y, w) => `<rect x="${x}" y="${y}" width="${w}" height="8" rx="4" fill="#D5DDE8"/>`;
  const ILU = {
    instalar: () => `<svg viewBox="0 0 560 230" role="img" aria-label="Instalação em sequência" xmlns="http://www.w3.org/2000/svg" font-family="IBM Plex Sans,Segoe UI,sans-serif">
      <rect x="1" y="1" width="558" height="228" rx="8" fill="#fff" stroke="#8FA3BC" stroke-width="1.5"/>
      <path d="M1 9a8 8 0 0 1 8-8h542a8 8 0 0 1 8 8v22H1z" fill="#0F2236"/>${t(14, 21, "Instalação · ISPSoft e COMMGR", { c: "#fff", b: 1 })}
      ${t(30, 62, "ISPSoft", { b: 1, s: 15 })}${linha(30, 72, 300)}${btn(30, 88, 110, 30, "Next >")}${btn(150, 88, 110, 30, "Install", 1)}
      ${t(30, 160, "COMMGR (se não veio junto)", { b: 1, s: 15 })}${linha(30, 170, 300)}${btn(30, 186, 110, 30, "Next >")}${btn(150, 186, 110, 30, "Install", 1)}</svg>`,
  };

  // ---------- passos: frases curtas; imgs = [arquivo em guia/, legenda curta] ----------
  const PARTES_DELTA = [
    { id: "A", titulo: "Preparar o computador", passos: [
      { id: "baixar", t: "Baixar o ISPSoft",
        txt: ["Abra a Central de Downloads da Delta.", "Busque por <b>ISPSoft</b> e baixe o arquivo (cerca de 1,5 GB)."],
        links: [["Abrir a Central de Downloads", LINK_DOWN]],
        imgs: [["delta-1-central.jpg", "Central de Downloads, busca por ISPSoft."]],
        dica: "O arquivo vem em <b>.7z</b>. Use o 7-Zip (gratuito) para extrair. Baixe só do site oficial." },
      { id: "instalar", t: "Instalar ISPSoft e COMMGR", ilu: "instalar",
        txt: ["Extraia o arquivo e abra o instalador.", "Clique em <b>Next</b> até concluir.", "Instale também o <b>COMMGR</b>, se o instalador oferecer.", "Confira no menu Iniciar: <b>Delta Industrial Automation</b>."],
        dica: "Se o Windows pedir permissão, aceite." },
      { id: "ponte", t: "Instalar a ponte do EducaWEB", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Baixe o arquivo abaixo e abra com dois cliques.", "Espere a mensagem verde de instalada.", "Depois abra o atalho <b>Ponte do CLP</b> (Área de Trabalho).", "<b>Deixe essa janela aberta</b> durante o uso."],
        botao: ["Baixar Comunicacao-CLP.cmd", "Comunicacao-CLP.cmd"],
        imgs: [["ponte-1-instalada.png", "Ponte instalada."], ["ponte-2-rodando.png", "Ponte rodando. Não feche."]],
        dica: "Se o Windows avisar \"protegeu o computador\": <b>Mais informações → Executar assim mesmo</b>." },
    ] },
    { id: "B", titulo: "Criar o CLP simulado (COMMGR)", passos: [
      { id: "commgrNovo", t: "Novo driver",
        txt: ["Abra o <b>COMMGR</b>.", "Clique em <b>New Driver</b>."],
        imgs: [["commgr-1-inicial.png", "COMMGR aberto."], ["commgr-2-novo.png", "Formulário do novo driver."]] },
      { id: "commgrTipo", t: "Tipo Simulator",
        txt: ["Em <b>Type</b>, escolha <b>Simulator</b>."],
        imgs: [["commgr-3-tipo.png", "Type → Simulator."]] },
      { id: "commgrConfig", t: "Configurar e salvar",
        txt: ["<b>Driver Name:</b> Simulador", "<b>Device Type:</b> DVP ES2/EX2/SA2/SX2/MC/EC5", "<b>Port Number:</b> 10004 (troque o 10002)", "Clique em <b>Save</b>."],
        imgs: [["commgr-4-preenchido.png", "Campos preenchidos."], ["commgr-5-salvo.png", "Driver salvo (STOP)."]],
        dica: "Outra porta? Use o mesmo número na aba CLP do NívelWEB." },
      { id: "commgrStart", t: "Iniciar o simulador",
        txt: ["Clique no botão <b>Simulator</b> da barra.", "No Firewall, clique em <b>Permitir</b>.", "A lista deve mostrar <b>START</b>."],
        imgs: [["commgr-6-firewall.png", "Aviso do Firewall: Permitir."], ["commgr-7-rodando.png", "Simulador em START."]],
        dica: "Deixe o COMMGR aberto (pode minimizar)." },
    ] },
    { id: "C", titulo: "Programar e rodar o CLP (ISPSoft)", passos: [
      { id: "ispNovo", t: "Novo projeto",
        txt: ["<b>File → New → New</b>.", "<b>Project Name:</b> Nivel_Tanque", "<b>PLC Type:</b> SX2", "Clique em <b>OK</b>."],
        imgs: [["isp-01-inicial.png", "ISPSoft aberto."], ["isp-02-menu-novo.png", "File → New → New."], ["isp-03-novo-projeto.png", "Nome e PLC Type SX2."], ["isp-04-projeto.png", "Projeto criado."]] },
      { id: "ispLadder", t: "Criar o ladder",
        txt: ["Botão direito em <b>Programs → New</b>.", "Nome <b>Principal</b>, Ladder (LD), <b>OK</b>.", "Dois cliques na célula, digite <b>LD X0</b>, Enter.", "Próxima célula: <b>OUT Y0</b>, Enter."],
        imgs: [["isp-05-programs-new.png", "Programs → New."], ["isp-06-criar-programa.png", "Create Program."], ["isp-07-ladder.png", "X0 liga Y0."]],
        dica: "Endereços X/Y são em octal (X0–X7, X10–X17)." },
      { id: "ispCompilar", t: "Compilar",
        txt: ["<b>Compile → Compile</b> (Ctrl+F7).", "Confira <b>0 Errors</b> e <b>0 Warning</b>."],
        imgs: [["isp-08-menu-compile.png", "Menu Compile."], ["isp-09-compilado.png", "Sem erros."]] },
      { id: "ispCom", t: "Escolher o driver",
        txt: ["<b>Tools → Communication Settings</b>.", "<b>Driver:</b> Simulador. Clique em <b>OK</b>.", "A barra de status mostra <b>Simulador</b>."],
        imgs: [["isp-10-tools.png", "Tools → Communication Settings."], ["isp-11-driver-lista.png", "Lista de drivers."], ["isp-12-driver-escolhido.png", "Driver escolhido."], ["isp-13-driver-ok.png", "Status: Simulador."]],
        dica: "Lista vazia? Salve o driver no COMMGR e deixe em START." },
      { id: "ispDownload", t: "Baixar para o CLP",
        txt: ["<b>PLC → Transfer → Download</b>.", "Clique em <b>Transfer</b>.", "Nos avisos, clique em <b>OK</b>.", "Com 100%, clique em <b>Close</b>."],
        imgs: [["isp-14-transfer.png", "PLC → Transfer → Download."], ["isp-15-download.png", "Clique em Transfer."], ["isp-16-aviso.png", "Aviso 1: OK."], ["isp-16b-aviso.png", "Aviso 2: OK."], ["isp-17-download-ok.png", "100%. Close."]] },
      { id: "ispRun", t: "Colocar em RUN",
        txt: ["<b>PLC → Run</b> (Ctrl+F11).", "Clique em <b>Sim</b>.", "Quadrado verde = <b>RUN</b>."],
        imgs: [["isp-18-menu-plc.png", "PLC → Run."], ["isp-19-run-confirma.png", "Confirme: Sim."], ["isp-20-run-status.png", "Verde na barra: RUN."]],
        dica: "Sem RUN, o NívelWEB não conecta." },
    ] },
    { id: "D", titulo: "Conectar a bancada (NívelWEB)", passos: [
      { id: "nivel", t: "Conectar na aba CLP", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Abra o NívelWEB em <b>educaweb.online</b>, aba <b>CLP</b>.", "Porta <b>10004</b>. Clique em <b>Conectar ao software do CLP</b>.", "No aviso do Chrome, clique em <b>Permitir</b>.", "Pronto: <b>CLP comunicando</b>."],
        imgs: [["nivel-1-permissao.png", "Aviso do Chrome: Permitir."], ["nivel-2-conectado.jpg", "Conectado."]],
        dica: "Clicou em Bloquear? Ícone à esquerda do endereço → configurações do site → permita o acesso a apps e serviços do dispositivo. Recarregue." },
      { id: "mapa", t: "Mapa de E/S",
        txt: ["<b>Botão LIGA</b> → <b>X0</b> (contato NA).", "<b>Bomba / marcha do inversor</b> → <b>Y0</b>."],
        imgs: [["nivel-3-liga.jpg", "Entrada: LIGA = X0."], ["nivel-4-bomba.jpg", "Saída: Bomba = Y0."]],
        dica: "Endereços em octal e iguais aos do ladder." },
      { id: "teste", t: "Testar", irPara: ["bancada3d", "Abrir a Bancada 3D"],
        txt: ["Na Bancada 3D, acione o <b>LIGA</b>.", "X0 = 1 liga o Y0. X0 = 0 desliga.", "No ISPSoft: <b>PLC → Online Mode</b> (Ctrl+F4)."],
        dica: "Algo falhou? Veja \"Problemas comuns\"." },
      { id: "nivelSp", t: "Extra: controle de nível com setpoint", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["No Mapa de E/S, preencha os D: <b>Nível → D1110</b>, <b>Setpoint de nível → D201</b>, <b>Referência de velocidade → D1116</b>.",
          "No ladder, compare <b>D1110</b> (nível) com <b>D201</b> (setpoint) e escreva o resultado em <b>D1116</b> (0 a 4000).",
          "Ligue Y0 (bomba) e Y1 (VY-01). Mude o setpoint no <b>Painel do processo</b> e a abertura do dreno.",
          "A caixinha sobre a bomba mostra a % de rotação."],
        dica: "No ISPSoft escreva constantes sem K (ex.: 4000). Com K (K4000) a compilação dá erro. O inversor sobe e desce em rampa de 10 s (padrão de fábrica do CFW500); com D1116 = 0 ele fica a 3 Hz (frequência mínima)." },
    ] },
  ];

  const PROBLEMAS_DELTA = [
    ["\"O simulador não atendeu na porta…\"", "O driver não está em START no COMMGR, ou a porta é diferente nos dois lados (padrão 10004). Veja o passo 7."],
    ["\"O simulador não respondeu (RUN ligado?)\"", "O CLP não está em RUN. Baixe o programa e use PLC → Run (passos 12 e 13)."],
    ["Fica em \"Conectando…\" / \"ponte desligada\"", "O Chrome espera sua resposta ao aviso \"quer acessar outros apps e serviços\" (perto da barra de endereço): clique em Permitir. Confira também se a janela da ponte está aberta."],
    ["\"A ponte não iniciou\"", "Rode o Comunicacao-CLP.cmd de novo ou abra o atalho \"Ponte do CLP\"."],
    ["ISPSoft: \"Undefined Driver\" / \"Please select a driver\"", "Escolha o driver em Tools → Communication Settings (passo 11). Lista vazia: salve o driver no COMMGR e deixe em START."],
    ["O Firewall bloqueou o simulador", "No COMMGR, pare e inicie o simulador de novo e clique em Permitir. Ou libere o dvpsimulator_es2.exe no Firewall do Windows."],
    ["O ladder não mexe na bancada", "Os endereços X/Y não batem com o Mapa de E/S (são em octal) ou o CLP não está em RUN."],
    ["Aberto de outro endereço", "Abra o NívelWEB por educaweb.online."],
  ];


  // ---------- Siemens (TIA Portal, Modbus TCP) ----------
  const COD_COM = "#Servidor(DISCONNECT := FALSE,\n          MB_HOLD_REG := \"Bancada\".HR,\n          CONNECT := \"Bancada\".Conexao);\n\n// o registrador 0 vira a palavra de entradas %IW0 (%I0.0 a %I1.7)\n%IW0 := \"Bancada\".HR[0];";
  const COD_MAIN = "\"Comunicacao_DB\"();   // comunicação com a bancada (também copia HR[0] para %IW0)\n\n// LIGA (%I0.1) liga com selo; DESLIGA (%I0.2) e emergência (%I0.0) desligam\n%Q0.0 := (%I0.1 OR %Q0.0) AND NOT %I0.2 AND NOT %I0.0;   // bomba (marcha do inversor)\n%Q0.1 := %Q0.0;                                          // solenoide VY-01 abre com a bomba";
  const COD_PID = "// ganhos enviados pelo botão \"Aplicar no CLP\" da bancada: HR[6] = Kp × 100, HR[7] = Ti × 10 s, HR[8] = Td × 10 s (0 = ainda não aplicado)\nIF WORD_TO_INT(\"Bancada\".HR[6]) > 0 AND WORD_TO_INT(\"Bancada\".HR[7]) > 0 THEN\n    \"PID_Nivel\".Retain.CtrlParams.Gain := INT_TO_REAL(WORD_TO_INT(\"Bancada\".HR[6])) / 100.0;\n    \"PID_Nivel\".Retain.CtrlParams.Ti := INT_TO_REAL(WORD_TO_INT(\"Bancada\".HR[7])) / 10.0;\n    \"PID_Nivel\".Retain.CtrlParams.Td := INT_TO_REAL(WORD_TO_INT(\"Bancada\".HR[8])) / 10.0;\nEND_IF;\n\n#Modo := 3;                                   // 3 = automático\n\"PID_Nivel\".Config.InputPerOn := FALSE;       // lê o parâmetro Input (em %), não a entrada analógica\n\"PID_Nivel\"(Setpoint := INT_TO_REAL(WORD_TO_INT(\"Bancada\".HR[3])) / 20.0,\n            Input := INT_TO_REAL(WORD_TO_INT(\"Bancada\".HR[1])) / 20.0,\n            Reset := NOT %Q0.0,\n            Mode := #Modo,\n            ModeActivate := %Q0.0 AND \"PID_Nivel\".State <> 3,\n            Output => #Saida);\n\n// saída do PID (0 a 100 %) vira a referência da bomba (0 a 4000); bomba parada = 0\nIF %Q0.0 THEN\n    \"Bancada\".HR[5] := INT_TO_WORD(REAL_TO_INT(#Saida * 40.0));\nELSE\n    \"Bancada\".HR[5] := 0;\nEND_IF;";
  const PARTES_SIEMENS = [
    { id: "A", titulo: "Preparar o computador", passos: [
      { id: "sTia", t: "Instalar o TIA Portal",
        txt: ["Você precisa do <b>TIA Portal</b> (STEP 7) V17 ou mais novo.", "Use a licença da escola ou a versão de avaliação da Siemens.", "Instale o <b>STEP 7 Professional</b> e reinicie o computador."],
        dica: "Baixe só do site oficial da Siemens. A instalação é grande: reserve tempo." },
      { id: "sSim", t: "Instalar o CLP virtual (PLCSIM Advanced)",
        txt: ["Instale o <b>SIMATIC S7-PLCSIM Advanced</b> (V4 ou mais novo).", "Ele cria um CLP virtual, sem CLP físico. <b>Atenção:</b> o PLCSIM Advanced simula só <b>S7-1500</b> e ET200SP, <b>não o S7-1200</b>; por isso o projeto usa a CPU 1511-1 PN.", "Tem CLP físico S7-1200/1500? Pule a parte B e use o IP dele."],
        dica: "O CLP virtual usa o adaptador \"Siemens PLCSIM Virtual Ethernet Adapter\" (faixa 169.254.x.x). Ele não mexe na rede do seu computador." },
      { id: "sPonte", t: "Instalar a ponte do EducaWEB", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Baixe o arquivo abaixo e abra com dois cliques.", "Espere a mensagem verde de instalada.", "Depois abra o atalho <b>Ponte do CLP</b> (Área de Trabalho).", "<b>Deixe essa janela aberta</b> durante o uso."],
        botao: ["Baixar Comunicacao-CLP.cmd", "Comunicacao-CLP.cmd"],
        imgs: [["ponte-1-instalada.png", "Ponte instalada."], ["ponte-2-rodando.png", "Ponte rodando. Não feche."]],
        dica: "Se o Windows avisar \"protegeu o computador\": <b>Mais informações → Executar assim mesmo</b>." },
    ] },
    { id: "B", titulo: "Ligar o CLP virtual (PLCSIM Advanced)", passos: [
      { id: "sLigar", t: "Criar e ligar o CLP virtual",
        txt: ["Baixe o script abaixo.", "Clique com o botão direito → <b>Executar com o PowerShell</b>.", "Ele cria o CLP <b>EducaWEB_Bancada</b> com o IP <b>169.254.124.10</b> e o coloca ligado.", "<b>Deixe essa janela aberta</b>: fechar desliga o CLP virtual."],
        botao: ["Baixar plcsim-ligar.ps1", "tia/plcsim-ligar.ps1"],
        imgs: [["siemens-13-plcsim.png","PLCSIM Advanced: instância EducaWEB_Bancada em RUN (verde), IP 169.254.124.10."]],
        dica: "O script usa a API do PLCSIM Advanced V7. Em outra versão, crie a instância no painel do PLCSIM Advanced: modo <b>TCP/IP Single Adapter</b>, IP 169.254.124.10, máscara 255.255.0.0." },
    ] },
    { id: "C", titulo: "Programar e rodar o CLP (TIA Portal)", passos: [
      { id: "sProj", t: "Novo projeto e CPU",
        txt: ["No TIA Portal: <b>Create new project</b>, nome <b>Nivel_Tanque</b>.", "<b>Add new device → Controllers → SIMATIC S7-1500 → CPU 1511-1 PN</b>.", "Na <b>Device configuration</b>, abra a interface PROFINET da CPU.", "<b>IP address:</b> 169.254.124.10 · <b>Subnet mask:</b> 255.255.0.0.", "Em <b>Project → Properties → Protection</b>, marque <b>Support simulation during block compilation</b>."],
        imgs: [["siemens-01-arvore.png","Árvore do projeto: PLC_Bancada [CPU 1511-1 PN]."],["siemens-02-dispositivo.png","Device configuration: a CPU no slot 1."],["siemens-03-ip.png","PROFINET interface → Ethernet addresses: IP 169.254.124.10, máscara 255.255.0.0."]],
        dica: "Com CLP físico, use o IP dele (na mesma faixa do computador) e desligue a simulação." },
      { id: "sDb", t: "Bloco de dados Bancada",
        txt: ["<b>Program blocks → Add new block → Data block</b>, nome <b>Bancada</b>.", "Botão direito no bloco → <b>Properties → Attributes</b>: <b>desmarque \"Optimized block access\"</b>.", "Declare as duas variáveis:", "<b>HR</b> do tipo <b>Array[0..9] of Word</b> (os registradores).", "<b>Conexao</b> do tipo <b>TCON_IP_v4</b> (a conexão Modbus).", "Em <b>Conexao</b> (valores iniciais): <b>InterfaceId</b> = ID da interface PROFINET, <b>ID</b> = 1, <b>ConnectionType</b> = 11, <b>ActiveEstablished</b> = FALSE, <b>LocalPort</b> = 502."],
        imgs: [["siemens-04-blocos.png","Program blocks: Main, PID_Ciclico, Comunicacao e os DBs."],["siemens-05-db.png","DB Bancada: HR (Array[0..9] of Word) e Conexao (TCON_IP_v4)."]],
        dica: "O ID da interface está em Device configuration → interface PROFINET → <b>System constants</b> (nome \"Local~PROFINET_interface_1\")." },
      { id: "sCom", t: "Bloco Comunicacao (servidor Modbus)",
        txt: ["<b>Add new block → Function block</b>, nome <b>Comunicacao</b>, linguagem <b>SCL</b>.", "Em <b>Static</b>, crie <b>Servidor</b> do tipo <b>MB_SERVER</b>.", "Cole o código abaixo no corpo do bloco."],
        codigo: [["Comunicacao (SCL)", COD_COM]],
        imgs: [["siemens-06-comunicacao.png","Bloco Comunicacao em SCL."]],
        dica: "O servidor Modbus TCP (porta 502) aceita <b>uma conexão por vez</b>." },
      { id: "sMain", t: "Programa principal (Main)",
        txt: ["Abra o <b>Main [OB1]</b> e mude a linguagem para <b>SCL</b> (botão direito → Switch programming language).", "Arraste o bloco <b>Comunicacao</b> para dentro do Main e aceite criar o <b>Comunicacao_DB</b>.", "Cole o código abaixo."],
        codigo: [["Main (SCL)", COD_MAIN]],
        imgs: [["siemens-07-main.png","Main [OB1] em SCL: chama a comunicação e liga a bomba."]],
        dica: "LIGA = %I0.1, DESLIGA = %I0.2, emergência = %I0.0. A bomba é %Q0.0 e a VY-01 é %Q0.1." },
      { id: "sCompilar", t: "Compilar",
        txt: ["Selecione a CPU e use <b>Compile → Hardware and software (only changes)</b> (Ctrl+B).", "Confira <b>0 errors</b>."],
        imgs: [["siemens-08-compilar.png","Compilação sem erros (0 errors)."]],
        dica: "Um aviso sobre entradas/saídas fora do hardware configurado é normal: usamos %I0.0 a %I1.7 e %Q0.0 a %Q0.4 sem módulos." },
      { id: "sBaixar", t: "Carregar e colocar em RUN",
        txt: ["<b>Online → Download to device</b> (Ctrl+L).", "<b>PG/PC interface:</b> Siemens PLCSIM Virtual Ethernet Adapter. Clique em <b>Start search</b>.", "Selecione o CLP encontrado e clique em <b>Load</b>.", "Nos avisos, aceite e deixe <b>Start module</b> marcado. Clique em <b>Finish</b>.", "A CPU fica em <b>RUN</b> (luz verde)."],
        imgs: [["siemens-09-download.png","Extended download: interface PLCSIM Virtual Ethernet Adapter e o CLP encontrado."],["siemens-10-prever.png","Load preview: confira e clique em Load."],["siemens-11-resultado.png","Load results: download sem erro. Finish."],["siemens-12-carregado.png","Todos os blocos carregados com sucesso."]],
        dica: "Primeira vez: o TIA pode avisar de certificado do dispositivo. Aceite para o CLP virtual." },
    ] },
    { id: "D", titulo: "Conectar a bancada (NívelWEB)", passos: [
      { id: "sNivel", t: "Conectar na aba CLP", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Abra o NívelWEB em <b>educaweb.online</b>, aba <b>CLP</b>.", "Em <b>CLP / software</b>, escolha <b>Siemens (TIA Portal)</b>.", "<b>IP do CLP:</b> 169.254.124.10 · <b>Porta:</b> 502.", "Clique em <b>Conectar ao CLP Siemens</b> e, no aviso do Chrome, em <b>Permitir</b>.", "Pronto: <b>CLP comunicando</b>."],
        imgs: [["siemens-18-conectado.png","Aba CLP: Siemens (TIA Portal), IP 169.254.124.10, status Conectado."]],
        dica: "Clicou em Bloquear? Ícone à esquerda do endereço → configurações do site → permita o acesso a apps e serviços do dispositivo. Recarregue." },
      { id: "sMapa", t: "Mapa de E/S",
        txt: ["Entradas (contato <b>NA</b>): <b>Emergência</b> %I0.0 · <b>LIGA</b> %I0.1 · <b>DESLIGA</b> %I0.2.", "Saídas: <b>Bomba / marcha do inversor</b> %Q0.0 · <b>VY-01</b> %Q0.1.", "Deixe os valores analógicos em branco por enquanto."],
        imgs: [["siemens-19-mapa.png","Mapa de E/S preenchido (e os registradores HR[1], HR[3], HR[5]…)."]],
        dica: "Endereços Siemens: %I0.0 a %I1.7 (entradas) e %Q0.0 a %Q1.7 (saídas). Os valores sugeridos aparecem em cinza nos campos." },
      { id: "sTeste", t: "Testar", irPara: ["bancada3d", "Abrir a Bancada 3D"],
        txt: ["Na Bancada 3D, acione o <b>LIGA</b>: %I0.1 = 1 e o CLP liga a bomba (%Q0.0).", "Acione o <b>DESLIGA</b> ou a emergência: a bomba para.", "Sem referência de velocidade, o inversor vai a 100 % (60 Hz).", "No TIA: <b>Go online</b> e veja os valores ao vivo."],
        imgs: [["siemens-20-bancada.png","Bancada 3D com o CLP comunicando: bomba ligada."]],
        dica: "A bomba sobe e desce em rampa de 3 s (0 a 100 %). Algo falhou? Veja \"Problemas comuns\"." },
    ] },
    { id: "E", titulo: "Extra: controle de nível com PID", passos: [
      { id: "sPidObj", t: "Objeto PID_Compact",
        txt: ["<b>Technology objects → Add new object → Control → PID_Compact</b>.", "Nome <b>PID_Nivel</b>. Clique em <b>OK</b>.", "Em <b>Configuration → Basic settings</b>: <b>Controller type</b> = %, e Input/Output = <b>Input</b> / <b>Output</b> (parâmetros, não as entradas analógicas)."],
        imgs: [["siemens-14-pid-objeto.png","PID_Nivel [DB1] em Technology objects."],["siemens-15-pid-config.png","Configuration → Controller type: General, %."],["siemens-16-pid-parametros.png","PID Parameters: valores de fábrica (ganho 1,0 · Ti 20 s)."]],
        dica: "No código, <b>Config.InputPerOn := FALSE</b> também força o uso do parâmetro Input." },
      { id: "sPidOb", t: "Interrupção cíclica (OB30)",
        txt: ["<b>Add new block → Organization block → Cyclic interrupt</b>.", "Nome <b>PID_Ciclico</b>, linguagem <b>SCL</b>, ciclo <b>100 ms</b>.", "Em <b>Temp</b>, crie <b>Saida</b> (Real) e <b>Modo</b> (Int).", "Cole o código abaixo."],
        codigo: [["PID_Ciclico (SCL)", COD_PID]],
        imgs: [["siemens-17-ob30.png","PID_Ciclico [OB30] (Cyclic interrupt): lê HR[6..8] e chama o PID_Nivel."]],
        dica: "O PID precisa rodar numa <b>interrupção cíclica</b>, não no OB1. O nível e o setpoint vêm em 0 a 2000 (÷ 20 = %). A saída 0 a 100 % vira a referência 0 a 4000 (× 40)." },
      { id: "sPidMapa", t: "Valores analógicos na aba CLP", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Compile e carregue de novo (passos 9 e 10).", "No Mapa de E/S, escolha: <b>Nível atual</b> = HR[1] · <b>Setpoint de nível</b> = HR[3] · <b>Referência de velocidade da bomba</b> = HR[5].", "Acione o LIGA e mude o setpoint no <b>Painel do processo</b>."],
        dica: "Longe do setpoint, o PID leva a bomba a 100 % e ela reduz perto do valor, com um pequeno overshoot." },
      { id: "sAuto", t: "Ajustar os ganhos com o auto ajuste", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Na aba CLP, abra o cartão <b>Auto ajuste do PID</b> e clique em <b>Executar auto ajuste</b>.", "A bancada assume a bomba por cerca de 2 minutos, mede a planta e sugere <b>Kp, Ti e Td</b>.", "Escolha uma linha da tabela (o método Moderado é o mais suave) e clique em <b>Aplicar no CLP</b>.", "A bancada grava Kp × 100 em <b>HR[6]</b>, Ti × 10 em <b>HR[7]</b> e Td × 10 em <b>HR[8]</b>; o código do passo anterior lê esses registradores e atualiza o PID sozinho.", "Mude o setpoint e compare a curva com a de antes.", "Prefere digitar à mão? No TIA: <b>PID_Nivel → Configuration → Advanced settings → PID parameters</b> (<b>Enable manual entry</b>): Proportional gain = Kp, Integral action time = Ti (s) e Derivative action time = Td (s)."],
        dica: "Os valores de fábrica (ganho 1, Ti 20 s) são lentos: use o auto ajuste. Se quiser que o seu próprio programa leia os ganhos, use os registradores HR[6], HR[7] e HR[8] (Kp × 100, Ti e Td × 10). Com o dreno em 100 % a bomba nunca alcança 80 % de nível: é da planta, igual em qualquer CLP." },
      { id: "sFino", t: "Ajuste fino (até 3 rodadas)", irPara: ["clpcfg", "Abrir a aba CLP"],
        txt: ["Com o CLP em RUN, a bomba ligada (LIGA) e o PID controlando, abra o cartão <b>Auto ajuste do PID</b> → <b>Ajuste fino</b>.", "Clique em <b>Medir resposta do CLP</b>: a bancada muda o setpoint em 10 pontos e mede por cerca de 75 s o overshoot, a variação final e o tempo de subida.", "Se a resposta não estiver boa, clique em <b>Aplicar ganhos corrigidos no CLP</b> e meça de novo. São no máximo <b>3 rodadas</b>.", "Depois de 3 rodadas a melhora para: use o resultado final. Quem não ajusta nada roda com o ajuste menos eficiente.", "<b>Zerar rodadas</b> recomeça a contagem."],
        dica: "Precisa de CLP em RUN, LIGA acionado e o PID controlando; senão o ajuste fino avisa. Cada rodada corrige Kp e Ti com base na medição anterior." },
    ] },
  ];
  const PROBLEMAS_SIEMENS = [
    ["\"CLP não respondeu\" ou \"ECONNRESET\" com o CLP em RUN", "Uma conexão antiga ficou presa (página recarregada sem desconectar). Na aba CLP clique em <b>Desconectar</b>, espere uns segundos e conecte de novo. Se persistir, feche e abra a ponte, ou ponha o CLP em STOP e RUN."],
    ["O servidor Modbus aceita uma conexão por vez", "Feche outros clientes Modbus antes de conectar. Se a primeira tentativa falhar, clique em Conectar de novo."],
    ["Não conecta", "CLP em STOP; IP errado; firewall bloqueando a porta 502; ou o Main não chama o Comunicacao_DB."],
    ["Entradas não mudam", "O DB Bancada está com \"Optimized block access\" ligado, ou falta o %IW0 := \"Bancada\".HR[0] no bloco Comunicacao."],
    ["Fica em \"Conectando…\" / \"ponte desligada\"", "O Chrome espera sua resposta ao aviso \"quer acessar outros apps e serviços\": clique em Permitir. Confira também se a janela da ponte está aberta."],
    ["Erro ao compilar o PID", "O PID_Compact precisa estar em uma interrupção cíclica (OB30), e o parâmetro Mode não aceita constante: use a variável Modo."],
    ["O PID não sai do zero", "A bomba está parada (o PID fica em Reset até o LIGA) ou o setpoint HR[3] está em 0: confira o Setpoint de nível no mapa."],
    ["A bomba vai a 100 % e não segue o setpoint", "O PID está lendo a entrada analógica (falta Config.InputPerOn := FALSE) ou está no OB1 em vez da interrupção cíclica."],
    ["A bomba demora a chegar ao setpoint", "Ganhos de fábrica são lentos. Use o auto ajuste e digite Kp, Ti e Td no PID_Compact."],
    ["\"Aplicar no CLP\" não muda nada", "O programa do CLP precisa ler HR[6], HR[7] e HR[8] (veja o código do passo do OB30) e o Mapa de E/S precisa ter esses registradores. Confira também se o CLP está em RUN."],
    ["O ajuste fino pede LIGA / PID controlando", "Acione o LIGA, deixe a bomba rodando e o PID em automático (Mapa com Nível, Setpoint e Referência da bomba) antes de medir."],
    ["O PLCSIM Advanced não aceita S7-1200", "O PLCSIM Advanced simula só S7-1500 e ET200SP. Use a CPU 1511-1 PN no projeto."],
    ["Aberto de outro endereço", "Abra o NívelWEB por educaweb.online."],
  ];
  const CLPS = { delta: { nome: "Delta (ISPSoft)", partes: PARTES_DELTA, problemas: PROBLEMAS_DELTA }, siemens: { nome: "Siemens (TIA Portal)", partes: PARTES_SIEMENS, problemas: PROBLEMAS_SIEMENS } };
  let clp = "delta"; try { const v = localStorage.getItem("nivel-guia-clp"); if (CLPS[v]) clp = v; } catch (e) {}
  const P = () => CLPS[clp];

  // ---------- estilo ----------
  const CSS = `
  .gd-top{display:grid;grid-template-columns:1fr auto;gap:14px;align-items:end;margin-bottom:14px}
  .gd-prog{min-width:240px}.gd-prog .barra{height:10px;border-radius:99px;background:var(--line);overflow:hidden;margin-top:6px}
  .gd-prog .barra i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--teal),var(--orange));transition:width .3s}
  .gd-map{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 18px}
  .gd-map a{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--card);border:1px solid var(--line);color:var(--navy);font-weight:600;font-size:14px;text-decoration:none}
  .gd-map a:hover{border-color:var(--orange)}
  .gd-parte{margin:26px 0 10px;display:flex;align-items:center;gap:10px}
  .gd-parte .L{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:var(--navy);color:#fff;font:800 15px "Bricolage Grotesque",sans-serif}
  .gd-parte h2{margin:0}
  .gd-passo{margin-bottom:16px;border-left:5px solid var(--orange);scroll-margin-top:12px}
  .gd-passo.feito{border-left-color:var(--teal)}
  .gd-passo h3{margin:0 0 6px}
  .gd-passo .num{display:inline-grid;place-items:center;min-width:30px;height:30px;padding:0 8px;border-radius:9px;background:var(--orange);color:#fff;font:800 15px "Bricolage Grotesque",sans-serif;margin-right:8px;vertical-align:2px}
  .gd-passo.feito .num{background:var(--teal)}
  .gd-passo ol{margin:8px 0 4px;padding-left:24px;font-size:16px;line-height:1.5}
  .gd-passo ol li{margin:3px 0;padding-left:2px}
  .gd-passo .msg{margin:10px 0 0}
  .gd-ilu{display:flex;flex-direction:column;align-items:center;gap:26px;margin:18px 0 6px}
  .gd-ilu figure{margin:0;width:100%;max-width:860px;display:grid;gap:8px}
  .gd-ilu figure a,.gd-ilu .fr{display:block;border:2px solid #B4C1D0;border-radius:12px;overflow:hidden;background:#EAF0F6;box-shadow:0 2px 8px rgba(15,34,54,.12)}
  .gd-ilu figure a{cursor:zoom-in}
  .gd-ilu img{width:100%;aspect-ratio:1000/560;height:auto;display:block}
  .gd-ilu .fr{aspect-ratio:1000/560;display:grid;place-items:center}
  .gd-ilu .fr svg{width:64%;height:auto;display:block;border-radius:8px;box-shadow:0 1px 4px rgba(15,34,54,.18)}
  .gd-ilu figcaption{font-size:15px;color:var(--navy);font-weight:600;text-align:center}
  .gd-ilu figcaption span{display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 7px;margin-right:8px;border-radius:7px;background:var(--orange);color:#fff;font-size:12.5px;font-weight:800}
  .gd-links{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
  .gd-links a.btn{text-decoration:none;display:inline-block}
  .gd-ok{display:flex;align-items:center;gap:8px;margin-top:14px;font-weight:600;color:var(--navy);cursor:pointer;user-select:none}
  .gd-ok input{width:18px;height:18px;accent-color:var(--teal)}
  .gd-pb{display:grid;gap:8px;margin-top:8px}
  .gd-pb details{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:10px 14px}
  .gd-pb summary{cursor:pointer;font-weight:700;color:var(--navy)}
  .gd-pb details p{margin:8px 0 0;color:var(--muted)}
  .gd-pre{background:var(--navy);color:#fff;border-top:4px solid var(--orange);border-radius:var(--r);padding:14px 16px;margin-bottom:16px}
  .gd-pre b{color:#FFD3AE}.gd-pre ul{margin:6px 0 0;padding-left:20px}
  .gd-sel{display:flex;gap:8px;margin:0 0 14px}
  .gd-sel button{padding:9px 18px;border-radius:999px;border:2px solid var(--line);background:var(--card);color:var(--navy);font-weight:700;font-size:15px;cursor:pointer}
  .gd-sel button.on{border-color:var(--orange);background:var(--orange);color:#fff}
  .gd-cod{margin:12px 0 0;border-radius:10px;overflow:hidden;border:1px solid #24405c}
  .gd-cod .cab{display:flex;justify-content:space-between;align-items:center;background:#16314a;color:#fff;padding:6px 10px;font-size:13px;font-weight:700}
  .gd-cod .cab button{padding:3px 10px;border-radius:6px;border:1px solid #8FA3BC;background:transparent;color:#fff;cursor:pointer;font-size:12.5px}
  .gd-cod pre{margin:0;padding:12px 14px;background:#0B1624;color:#E8EEF6;font:13px/1.5 Consolas,"IBM Plex Mono",monospace;overflow:auto;white-space:pre}
  @media (max-width:900px){.gd-top{grid-template-columns:1fr}}`;

  let feitos = {};
  try { feitos = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
  const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(feitos)); } catch (e) {} };
  const todos = () => P().partes.flatMap(p => p.passos);

  function figuras(s, n) {
    // guia/<nome>.png = print padronizado (mesmo quadro, centralizado); guia/orig/<arquivo> = original, aberto ao clicar
    if (s.imgs) return s.imgs.map((im, i) => `<figure><a href="guia/orig/${im[0]}" target="_blank" rel="noopener" title="Clique para ver em tamanho original"><img src="guia/${im[0].replace(/\.(png|jpg)$/, ".png")}" alt="Passo ${n}, imagem ${i + 1}: ${esc(im[1])}" loading="lazy"></a><figcaption><span>${n}.${i + 1}</span>${im[1]}</figcaption></figure>`).join("");
    return `<figure><div class="fr">${ILU[s.ilu]()}</div><figcaption><span>${n}.1</span>Instalador: Next até concluir.</figcaption></figure>`;
  }

  function render(box) {
    if (!document.getElementById("gd-css")) { const st = document.createElement("style"); st.id = "gd-css"; st.textContent = CSS; document.head.appendChild(st); }
    let n = 0;
    const mapa = P().partes.map(p => `<a href="#guia-${p.id}">${p.id} · ${p.titulo}</a>`).join("");
    const corpo = P().partes.map(p => `<div class="gd-parte" id="guia-${p.id}"><span class="L">${p.id}</span><h2>${p.titulo}</h2></div>` + p.passos.map(s => {
      n++;
      const links = (s.links || []).map(l => `<a class="btn pri" href="${l[1]}" target="_blank" rel="noopener noreferrer">${l[0]} ↗</a>`).join("") +
        (s.botao ? `<a class="btn pri" href="${s.botao[1]}" download="${s.botao[1].split("/").pop()}">${s.botao[0]}</a>` : "") +
        (s.irPara ? `<button class="btn" data-ir="${s.irPara[0]}">${s.irPara[1]}</button>` : "");
      const fig = (s.imgs || s.ilu) ? `<div class="gd-ilu">${figuras(s, n)}</div>` : "";
      return `<article class="card gd-passo${feitos[s.id] ? " feito" : ""}" id="passo-${s.id}">
        <h3><span class="num">${n}</span>${s.t}</h3>
        <ol>${s.txt.map(x => `<li>${x}</li>`).join("")}</ol>
        ${(s.codigo || []).map((c, i) => `<div class="gd-cod"><div class="cab"><span>${c[0]}</span><button type="button" data-copiar="${s.id}:${i}">Copiar código</button></div><pre>${esc(c[1])}</pre></div>`).join("")}
        ${links ? `<div class="gd-links">${links}</div>` : ""}
        ${s.dica ? `<div class="msg warn"><b>Dica:</b> ${s.dica}</div>` : ""}
        ${fig}
        <label class="gd-ok"><input type="checkbox" data-id="${s.id}" ${feitos[s.id] ? "checked" : ""}> Passo concluído</label>
      </article>`;
    }).join("")).join("");
    const pre = clp === "siemens"
      ? `<li>Windows 10 ou 11 (64 bits) e internet.</li><li>TIA Portal V17 ou mais novo e o PLCSIM Advanced (ou um CLP S7-1200/1500).</li><li>Chrome ou Edge, em <b>educaweb.online</b>.</li><li>Cerca de 1 hora. Não precisa de CLP físico.</li>`
      : `<li>Windows 10 ou 11 (64 bits) e internet.</li><li>Chrome ou Edge, em <b>educaweb.online</b>.</li><li>Cerca de 30 minutos. Não precisa de CLP físico.</li>`;
    box.innerHTML = `<div class="kicker">Do zero até a bancada comunicando com o CLP</div>
      <div class="gd-sel" role="group" aria-label="Marca do CLP">${Object.keys(CLPS).map(k => `<button type="button" data-clp="${k}" class="${k === clp ? "on" : ""}">${CLPS[k].nome}</button>`).join("")}</div>
      <div class="gd-top"><div><h1>Passo a passo: conectar o CLP ${CLPS[clp].nome.split(" ")[0]} à bancada</h1>
        <p class="lead" style="margin:0">Siga na ordem. Marque cada passo concluído: o progresso fica salvo neste navegador.</p></div>
        <div class="gd-prog card"><b id="gdTxt"></b><div class="barra"><i id="gdBar"></i></div></div></div>
      <div class="gd-pre"><b>Você vai precisar de:</b><ul>${pre}</ul></div>
      <div class="gd-map">${mapa}<a href="#guia-pb">Problemas comuns</a></div>${corpo}
      <div class="gd-parte" id="guia-pb"><span class="L">?</span><h2>Problemas comuns</h2></div>
      <div class="gd-pb">${P().problemas.map(p => `<details><summary>${p[0]}</summary><p>${p[1]}</p></details>`).join("")}</div>`;
    box.querySelectorAll("input[data-id]").forEach(c => c.onchange = () => {
      feitos[c.dataset.id] = c.checked; if (!c.checked) delete feitos[c.dataset.id]; salvar();
      c.closest(".gd-passo").classList.toggle("feito", c.checked); progresso();
    });
    box.querySelectorAll("[data-clp]").forEach(b => b.onclick = () => { clp = b.dataset.clp; try { localStorage.setItem("nivel-guia-clp", clp); } catch (e) {} render(box); });
    box.querySelectorAll("[data-copiar]").forEach(b => b.onclick = () => { const [id, i] = b.dataset.copiar.split(":"), st = todos().find(x => x.id === id), tx = st.codigo[+i][1]; const ok = () => { b.textContent = "Copiado!"; setTimeout(() => b.textContent = "Copiar código", 1500); }; if (navigator.clipboard) navigator.clipboard.writeText(tx).then(ok, () => {}); else { const ta = document.createElement("textarea"); ta.value = tx; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); ok(); } });
    box.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => { if (typeof show === "function") show(b.dataset.ir); });
    box.querySelectorAll(".gd-map a").forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById(a.getAttribute("href").slice(1)); if (el) el.scrollIntoView({ behavior: "smooth" }); });
    progresso();
  }
  function progresso() {
    const T = todos(), f = T.filter(s => feitos[s.id]).length, tx = document.getElementById("gdTxt"), br = document.getElementById("gdBar");
    if (tx) tx.textContent = f === T.length ? "Tudo pronto! 🎉" : `${f} de ${T.length} passos concluídos`;
    if (br) br.style.width = (100 * f / T.length) + "%";
  }
  window.Guia = { render };
})();
