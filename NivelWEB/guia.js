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
  const PARTES = [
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

  const PROBLEMAS = [
    ["\"O simulador não atendeu na porta…\"", "O driver não está em START no COMMGR, ou a porta é diferente nos dois lados (padrão 10004). Veja o passo 7."],
    ["\"O simulador não respondeu (RUN ligado?)\"", "O CLP não está em RUN. Baixe o programa e use PLC → Run (passos 12 e 13)."],
    ["Fica em \"Conectando…\" / \"ponte desligada\"", "O Chrome espera sua resposta ao aviso \"quer acessar outros apps e serviços\" (perto da barra de endereço): clique em Permitir. Confira também se a janela da ponte está aberta."],
    ["\"A ponte não iniciou\"", "Rode o Comunicacao-CLP.cmd de novo ou abra o atalho \"Ponte do CLP\"."],
    ["ISPSoft: \"Undefined Driver\" / \"Please select a driver\"", "Escolha o driver em Tools → Communication Settings (passo 11). Lista vazia: salve o driver no COMMGR e deixe em START."],
    ["O Firewall bloqueou o simulador", "No COMMGR, pare e inicie o simulador de novo e clique em Permitir. Ou libere o dvpsimulator_es2.exe no Firewall do Windows."],
    ["O ladder não mexe na bancada", "Os endereços X/Y não batem com o Mapa de E/S (são em octal) ou o CLP não está em RUN."],
    ["Aberto de outro endereço", "Abra o NívelWEB por educaweb.online."],
  ];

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
  @media (max-width:900px){.gd-top{grid-template-columns:1fr}}`;

  let feitos = {};
  try { feitos = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch (e) {}
  const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify(feitos)); } catch (e) {} };
  const todos = PARTES.flatMap(p => p.passos);

  function figuras(s, n) {
    // guia/<nome>.png = print padronizado (mesmo quadro, centralizado); guia/orig/<arquivo> = original, aberto ao clicar
    if (s.imgs) return s.imgs.map((im, i) => `<figure><a href="guia/orig/${im[0]}" target="_blank" rel="noopener" title="Clique para ver em tamanho original"><img src="guia/${im[0].replace(/\.(png|jpg)$/, ".png")}" alt="Passo ${n}, imagem ${i + 1}: ${esc(im[1])}" loading="lazy"></a><figcaption><span>${n}.${i + 1}</span>${im[1]}</figcaption></figure>`).join("");
    return `<figure><div class="fr">${ILU[s.ilu]()}</div><figcaption><span>${n}.1</span>Instalador: Next até concluir.</figcaption></figure>`;
  }

  function render(box) {
    if (!document.getElementById("gd-css")) { const st = document.createElement("style"); st.id = "gd-css"; st.textContent = CSS; document.head.appendChild(st); }
    let n = 0;
    const mapa = PARTES.map(p => `<a href="#guia-${p.id}">${p.id} · ${p.titulo}</a>`).join("");
    const corpo = PARTES.map(p => `<div class="gd-parte" id="guia-${p.id}"><span class="L">${p.id}</span><h2>${p.titulo}</h2></div>` + p.passos.map(s => {
      n++;
      const links = (s.links || []).map(l => `<a class="btn pri" href="${l[1]}" target="_blank" rel="noopener noreferrer">${l[0]} ↗</a>`).join("") +
        (s.botao ? `<a class="btn pri" href="${s.botao[1]}" download="${s.botao[1]}">${s.botao[0]}</a>` : "") +
        (s.irPara ? `<button class="btn" data-ir="${s.irPara[0]}">${s.irPara[1]}</button>` : "");
      const fig = (s.imgs || s.ilu) ? `<div class="gd-ilu">${figuras(s, n)}</div>` : "";
      return `<article class="card gd-passo${feitos[s.id] ? " feito" : ""}" id="passo-${s.id}">
        <h3><span class="num">${n}</span>${s.t}</h3>
        <ol>${s.txt.map(x => `<li>${x}</li>`).join("")}</ol>
        ${links ? `<div class="gd-links">${links}</div>` : ""}
        ${s.dica ? `<div class="msg warn"><b>Dica:</b> ${s.dica}</div>` : ""}
        ${fig}
        <label class="gd-ok"><input type="checkbox" data-id="${s.id}" ${feitos[s.id] ? "checked" : ""}> Passo concluído</label>
      </article>`;
    }).join("")).join("");
    box.innerHTML = `<div class="kicker">Do zero até a bancada comunicando com o CLP</div>
      <div class="gd-top"><div><h1>Passo a passo: conectar o CLP à bancada</h1>
        <p class="lead" style="margin:0">Siga na ordem. Marque cada passo concluído: o progresso fica salvo neste navegador.</p></div>
        <div class="gd-prog card"><b id="gdTxt"></b><div class="barra"><i id="gdBar"></i></div></div></div>
      <div class="gd-pre"><b>Você vai precisar de:</b><ul>
        <li>Windows 10 ou 11 (64 bits) e internet.</li>
        <li>Chrome ou Edge, em <b>educaweb.online</b>.</li>
        <li>Cerca de 30 minutos. Não precisa de CLP físico.</li></ul></div>
      <div class="gd-map">${mapa}<a href="#guia-pb">Problemas comuns</a></div>${corpo}
      <div class="gd-parte" id="guia-pb"><span class="L">?</span><h2>Problemas comuns</h2></div>
      <div class="gd-pb">${PROBLEMAS.map(p => `<details><summary>${p[0]}</summary><p>${p[1]}</p></details>`).join("")}</div>`;
    box.querySelectorAll("input[data-id]").forEach(c => c.onchange = () => {
      feitos[c.dataset.id] = c.checked; if (!c.checked) delete feitos[c.dataset.id]; salvar();
      c.closest(".gd-passo").classList.toggle("feito", c.checked); progresso();
    });
    box.querySelectorAll("[data-ir]").forEach(b => b.onclick = () => { if (typeof show === "function") show(b.dataset.ir); });
    box.querySelectorAll(".gd-map a").forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById(a.getAttribute("href").slice(1)); if (el) el.scrollIntoView({ behavior: "smooth" }); });
    progresso();
  }
  function progresso() {
    const f = todos.filter(s => feitos[s.id]).length, tx = document.getElementById("gdTxt"), br = document.getElementById("gdBar");
    if (tx) tx.textContent = f === todos.length ? "Tudo pronto! 🎉" : `${f} de ${todos.length} passos concluídos`;
    if (br) br.style.width = (100 * f / todos.length) + "%";
  }
  window.Guia = { render };
})();
