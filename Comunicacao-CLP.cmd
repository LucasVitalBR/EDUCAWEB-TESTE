@echo off
title Comunicacao - CLP - EducaWEB
set "EDUCAWEB_INSTALADOR=%~f0"
powershell -NoProfile -Command "$t=[IO.File]::ReadAllText($env:EDUCAWEB_INSTALADOR,[Text.Encoding]::UTF8); $a=$t.IndexOf(([char]35)+'PS-INICIO'); $b=$t.IndexOf(([char]35)+'PONTE-INICIO'); Invoke-Expression $t.Substring($a,$b-$a)"
echo.
pause
exit /b
#PS-INICIO
# Instala a ponte so para o usuario atual (sem administrador). Nao configura inicio com o Windows.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try {
  if (-not [Environment]::Is64BitOperatingSystem) { throw 'Este instalador precisa de Windows 64 bits.' }
  $dir = Join-Path $env:LOCALAPPDATA 'EducaWEB\Ponte'
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  Write-Host "Instalando em $dir"

  # encerra uma ponte antiga (somente node.exe rodando ponte.js ou ocupando a porta 8765)
  foreach ($linha in (netstat -ano | Select-String ':8765\s.*LISTENING')) {
    $id = [int](($linha.ToString().Trim() -split '\s+')[-1])
    $proc = Get-Process -Id $id -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -eq 'node') { Stop-Process -Id $id -Force; Start-Sleep -Seconds 1 }
  }

  # programa da ponte (vem dentro deste instalador)
  $texto = [IO.File]::ReadAllText($env:EDUCAWEB_INSTALADOR, [Text.Encoding]::UTF8)
  $marca = ([char]35) + 'PONTE-INICIO'
  $ponte = $texto.Substring($texto.IndexOf($marca) + $marca.Length).TrimStart()
  [IO.File]::WriteAllText((Join-Path $dir 'ponte.js'), $ponte, (New-Object Text.UTF8Encoding($false)))

  # Node.js: reaproveita o que ja existe; senao baixa do site oficial e confere o SHA-256
  $node = Join-Path $dir 'node.exe'
  if (-not (Test-Path $node)) {
    $instalado = Get-Command node.exe -ErrorAction SilentlyContinue
    $padrao = Join-Path $env:ProgramFiles 'nodejs\node.exe'
    if (-not $instalado -and (Test-Path $padrao)) { $instalado = Get-Item $padrao | Select-Object @{n='Source';e={$_.FullName}} }
    if ($instalado) { Copy-Item $instalado.Source $node }
    else {
      Write-Host 'Baixando o Node.js do site oficial (nodejs.org)...'
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      $base = 'https://nodejs.org/dist/latest-v24.x/'
      $somas = (Invoke-WebRequest -UseBasicParsing ($base + 'SHASUMS256.txt')).Content
      $m = [regex]::Match($somas, '(?m)^([0-9a-f]{64})\s+(node-v[0-9.]+-win-x64\.zip)\s*$')
      if (-not $m.Success) { throw 'Nao encontrei o pacote do Node.js na lista oficial.' }
      $zip = Join-Path $env:TEMP $m.Groups[2].Value
      Invoke-WebRequest -UseBasicParsing ($base + $m.Groups[2].Value) -OutFile $zip
      if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $m.Groups[1].Value) { Remove-Item $zip; throw 'O arquivo baixado nao confere (SHA-256).' }
      Add-Type -AssemblyName System.IO.Compression.FileSystem
      $z = [IO.Compression.ZipFile]::OpenRead($zip)
      try {
        $item = $z.Entries | Where-Object { $_.FullName -like '*/node.exe' } | Select-Object -First 1
        [IO.Compression.ZipFileExtensions]::ExtractToFile($item, $node, $true)
      } finally { $z.Dispose() }
      Remove-Item $zip
    }
  }

  # iniciador sem janela e parada
  $vbs = @(
    'Set fso = CreateObject("Scripting.FileSystemObject")',
    'Set sh = CreateObject("WScript.Shell")',
    'pasta = fso.GetParentFolderName(WScript.ScriptFullName)',
    'sh.CurrentDirectory = pasta',
    'sh.Run """" & pasta & "\node.exe"" ponte.js", 0, False'
  )
  Set-Content -Path (Join-Path $dir 'INICIAR-OCULTO.vbs') -Value $vbs -Encoding ASCII
  $parar = @(
    '@echo off',
    'for /f "tokens=5" %%p in (''netstat -ano ^| findstr /R /C:":8765 .*LISTENING"'') do tasklist /FI "PID eq %%p" | findstr /I "node.exe" >nul && taskkill /F /PID %%p >nul',
    'echo Ponte encerrada.',
    'timeout /t 2 >nul'
  )
  Set-Content -Path (Join-Path $dir 'PARAR-PONTE.bat') -Value $parar -Encoding ASCII

  # atalho nivelponte: usado pelo botao do site
  $chave = 'HKCU:\Software\Classes\nivelponte'
  New-Item -Path "$chave\shell\open\command" -Force | Out-Null
  Set-ItemProperty -Path $chave -Name '(default)' -Value 'URL:Ponte Controle de Nivel'
  Set-ItemProperty -Path $chave -Name 'URL Protocol' -Value ''
  $vbsPath = Join-Path $dir 'INICIAR-OCULTO.vbs'
  Set-ItemProperty -Path "$chave\shell\open\command" -Name '(default)' -Value ('wscript.exe "' + $vbsPath + '"')

  # plano B (janela visivel): se o atalho nivelponte: for bloqueado no computador (navegador ou politica do Windows), o atalho "Ponte do CLP" na Area de Trabalho inicia a ponte
  try {
    $vis = @('@echo off', 'title Ponte de comunicacao com o CLP', 'cd /d "%~dp0"', 'echo Ponte de comunicacao com o CLP. Deixe esta janela aberta durante a aula.', 'echo.', '"%~dp0node.exe" ponte.js', 'echo.', 'echo A ponte parou. Se apareceu um erro acima, tire uma foto desta tela.', 'pause')
    Set-Content -Path (Join-Path $dir 'INICIAR-PONTE-VISIVEL.bat') -Value $vis -Encoding ASCII
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Ponte do CLP.lnk'))
    $lnk.TargetPath = (Join-Path $dir 'INICIAR-PONTE-VISIVEL.bat'); $lnk.WorkingDirectory = $dir; $lnk.Save()
  } catch { Write-Host 'Aviso: nao consegui criar o atalho na Area de Trabalho.' -ForegroundColor Yellow }

  # teste: liga a ponte, confere a resposta e desliga (no uso normal quem liga e o botao do site)
  $teste = Start-Process -FilePath $node -ArgumentList 'ponte.js' -WorkingDirectory $dir -WindowStyle Hidden -PassThru
  $ok = $false
  for ($i = 0; $i -lt 20 -and -not $ok; $i++) {
    Start-Sleep -Milliseconds 500
    try { $ok = (Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8765/api/ping' -TimeoutSec 2).ok } catch { }
  }
  if (-not $teste.HasExited) { Stop-Process -Id $teste.Id -Force }
  if (-not $ok) { throw 'Os arquivos foram copiados, mas a ponte nao respondeu no teste.' }

  Write-Host ''
  Write-Host 'Comunicacao - CLP instalada. Volte ao simulador e clique em Conectar ao software do CLP.' -ForegroundColor Green
  Write-Host 'Se a ponte nao iniciar sozinha, de dois cliques no atalho Ponte do CLP na Area de Trabalho e deixe a janela aberta.'
} catch {
  Write-Host ''
  Write-Host ('ERRO: ' + $_.Exception.Message) -ForegroundColor Red
  Write-Host 'Se o erro foi no download do Node.js: use o botao Baixar Node.js no site, instale e abra este arquivo de novo.'
  Write-Host 'Se continuar, tire uma foto desta tela e chame o professor.'
}
#PONTE-INICIO
/* Ponte CLP ⇄ simulador web.
   Uso: node ponte.js   (ou dois cliques em INICIAR-PONTE.bat) e abra http://localhost:8765
   Drivers: "delta" = Modbus ASCII sobre TCP com o simulador do software do CLP (porta do driver "Simulator", padrão 10004);
            "modbus-tcp" = CLP na rede (bloco servidor Modbus TCP do CLP, porta 502): entradas no registrador 0 (bytes na ordem de %IW0: %I0.0…%I1.7), saídas nas coils (%Q0.0…), D = registradores.
   Endpoints: POST /api/connect {driver, host, port} · POST /api/xchg {x:{n:bool}, d:{n:valor}, ry:8, rd:[n]} · POST /api/disconnect · POST /api/ping */
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), net = require("net");
const PORT = +process.env.PORTA || 8765, ROOT = __dirname, UNIT = 1;
const MIME = { ".html": "text/html;charset=utf-8", ".js": "text/javascript;charset=utf-8", ".svg": "image/svg+xml", ".css": "text/css", ".json": "application/json" };
const DRIVERS = ["delta", "modbus-tcp"];

// ---- Modbus ASCII (simulador local)
const lrc = b => { let s = 0; for (const x of b) s = (s + x) & 255; return (256 - s) & 255; };
const frame = a => { const b = Buffer.from(a); return Buffer.from(":" + Buffer.concat([b, Buffer.from([lrc(b)])]).toString("hex").toUpperCase() + "\r\n"); };
const parse = s => { const t = s.trim(); if (t[0] !== ":") throw new Error("resposta inválida"); const b = Buffer.from(t.slice(1), "hex"); if (b.length < 3) throw new Error("resposta curta"); if (b[1] & 0x80) throw new Error("exceção Modbus " + b[2] + " (endereço não aceito?)"); return b.slice(1, b.length - 1); };
// ---- Modbus TCP (CLP na rede): cabeçalho MBAP (transação, protocolo 0, tamanho, unidade) + PDU
let tid = 0;
const frameTcp = a => { tid = (tid + 1) & 0xFFFF; return Buffer.from([tid >> 8, tid & 255, 0, 0, a.length >> 8, a.length & 255, ...a]); };
const parseTcp = b => { const p = b.slice(7); if (p.length < 2) throw new Error("resposta curta"); if (p[0] & 0x80) throw new Error("exceção Modbus " + p[1] + (p[1] === 2 ? " (endereço fora da área do CLP: o DB dos registradores do servidor Modbus tem palavras suficientes?)" : "")); return p; };

let sock = null, buf = "", bbuf = Buffer.alloc(0), waiter = null, chain = Promise.resolve(), cur = { driver: "delta", host: "127.0.0.1", port: 0, connected: false };
const cache = { x: {}, d: {}, w: null, t: 0 };   // t: último reenvio completo · w: palavra das entradas (modbus-tcp)
const tcp = () => cur.driver === "modbus-tcp";
const quem = () => tcp() ? "o CLP" : "o simulador";
const dica = () => tcp() ? "(CLP ligado, na mesma rede, com o servidor Modbus TCP rodando no programa?)" : "(simulador em RUN no software do CLP?)";
process.on("uncaughtException", e => console.error("Erro inesperado (a ponte continua):", e && e.message));
function tx(a) { // envia um quadro e espera a resposta; devolve a PDU sem a unidade: [função, dados…]
  return new Promise((res, rej) => {
    if (!sock) return rej(new Error("não conectado"));
    const s = sock, viaTcp = tcp();
    const t = setTimeout(() => { waiter = null; try { s.destroy(); } catch (e) { } if (sock === s) { sock = null; cur.connected = false; } rej(new Error(quem() + " não respondeu " + dica())); }, 3000);   // descarta o socket: uma resposta tardia não pode ir para o pedido seguinte
    const f = viaTcp ? frameTcp(a) : frame(a), meu = tid;
    waiter = (msg, err) => { clearTimeout(t); if (err) return rej(err); try { if (viaTcp && msg.readUInt16BE(0) !== meu) throw new Error("resposta trocada"); res(viaTcp ? parseTcp(msg) : parse(msg)); } catch (e) { rej(e); } };
    s.write(f);
  });
}
const q = fn => (chain = chain.then(fn, fn));
const okHost = h => typeof h === "string" && h.length <= 253 && /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(h);
function connect(o) {
  const driver = DRIVERS.includes(o.driver) ? o.driver : "delta";
  const viaTcp = driver === "modbus-tcp", host = viaTcp ? String(o.host || "").trim() : "127.0.0.1";
  const port = Number.isInteger(+o.port) && +o.port > 0 && +o.port < 65536 ? +o.port : (viaTcp ? 502 : 10004);
  if (viaTcp && !okHost(host)) return Promise.reject(new Error("informe o IP do CLP (ex.: 192.168.0.1)"));
  return new Promise((res, rej) => {
    disconnect();
    cur = { driver, host, port, connected: false };
    const alvo = viaTcp ? host + ":" + port : "a porta " + port;
    const s = net.connect(port, host);
    s.setNoDelay(true); s.setKeepAlive(true, 10000);
    const lim = setTimeout(() => { if (sock !== s) { try { s.destroy(); } catch (e) { } rej(new Error(quem() + " não atendeu em " + alvo + " " + dica())); } }, 4000);
    s.once("connect", () => {
      sock = s; cur.connected = true; cache.x = {}; cache.d = {}; cache.w = null; clearTimeout(lim);
      tx([UNIT, 1, ...(viaTcp ? addr(0, 0) : addr(0x0500, 0)), 0, 8]).then(() => res(), e => { disconnect(); rej(e); });   // só diz "conectado" se o outro lado respondeu de verdade
    });
    s.on("data", d => {
      if (viaTcp) {   // quadros binários: 6 bytes + tamanho
        bbuf = Buffer.concat([bbuf, d]);
        while (bbuf.length >= 6) { const n = 6 + bbuf.readUInt16BE(4); if (bbuf.length < n) break; const m = bbuf.slice(0, n); bbuf = bbuf.slice(n); if (waiter) { const w = waiter; waiter = null; w(m); } }
      } else { buf += d.toString(); let i; while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (waiter) { const w = waiter; waiter = null; w(line); } } }
    });
    s.on("error", e => { clearTimeout(lim); if (sock === s) { sock = null; cur.connected = false; } rej(new Error("não foi possível abrir " + alvo + ": " + e.message + " " + dica())); });
    s.on("close", () => { clearTimeout(lim); if (sock === s) { sock = null; cur.connected = false; if (waiter) { const w = waiter; waiter = null; w(null, new Error(quem() + " encerrou a conexão (foi reiniciado?)")); } } });
  });
}
function disconnect() { if (waiter) { const w = waiter; waiter = null; w(null, new Error("desconectado")); } if (sock) { try { sock.destroy(); } catch (e) { } sock = null; } cur.connected = false; buf = ""; bbuf = Buffer.alloc(0); }
const addr = (base, n) => [(base + n) >> 8, (base + n) & 255];
async function xchg(b) {
  const out = { ok: true, y: [], d: {} }, viaTcp = tcp();
  // o CLP perde os valores ao receber um programa novo (Download) ou ao parar/rodar: a cada 2 s reenvia tudo, não só o que mudou
  if (Date.now() - cache.t > 2000) { cache.x = {}; cache.d = {}; cache.w = null; cache.t = Date.now(); }
  const B = viaTcp ? { y: 0, d: 0 } : { x: 0x0400, y: 0x0500, d: 0x1000 };
  if (viaTcp) {   // entradas no registrador 0 (FC06), com os bytes na ordem do CLP: copiado para a palavra de entradas (MOVE para %IW0), n 0–7 = %I0.0–%I0.7 (byte alto) e n 8–15 = %I1.0–%I1.7 (byte baixo)
    let w = 0; for (const k in (b.x || {})) { const n = +k; if (n >= 0 && n < 16 && b.x[k]) w |= 1 << (n < 8 ? n + 8 : n - 8); }
    if (cache.w !== w) { await tx([UNIT, 6, 0, 0, w >> 8, w & 255]); cache.w = w; }
  } else for (const k in (b.x || {})) { const v = !!b.x[k]; if (cache.x[k] !== v) { await tx([UNIT, 5, ...addr(B.x, +k), v ? 0xFF : 0, 0]); cache.x[k] = v; } }   // X (FC05)
  for (const k in (b.d || {})) { if (viaTcp && +k === 0) continue; const v = b.d[k] & 0xFFFF; if (cache.d[k] !== v) { await tx([UNIT, 6, ...addr(B.d, +k), v >> 8, v & 255]); cache.d[k] = v; } }   // D / registradores (FC06); o 0 é das entradas
  const n = b.ry || 8, r = await tx([UNIT, 1, ...addr(B.y, 0), 0, n]);   // saídas Y / coils (Q0.0…)
  for (let i = 0; i < n; i++) out.y.push(!!((r[2 + (i >> 3)] >> (i & 7)) & 1));
  for (const k of (b.rd || [])) { const r2 = await tx([UNIT, 3, ...addr(B.d, +k), 0, 1]); out.d[k] = (r2[2] << 8) | r2[3]; }
  return out;
}

// ---- quem pode usar a ponte: os sites do projeto, a propria ponte e os enderecos listados em origens.txt (um por linha)
const ORIGENS = new Set(["https://bancada-instrumentacao.vercel.app", "https://educaweb.online", "https://www.educaweb.online", "http://localhost:" + PORT, "http://127.0.0.1:" + PORT]);
try { for (const l of fs.readFileSync(path.join(ROOT, "origens.txt"), "utf8").split(/\r?\n/)) { const o = l.trim().replace(/\/+$/, ""); if (/^https:\/\/[a-z0-9.-]+$/i.test(o)) ORIGENS.add(o.toLowerCase()); } } catch (e) { }
const HOSTS = new Set(["localhost:" + PORT, "127.0.0.1:" + PORT]);

const srv = http.createServer((req, res) => {
  const origem = req.headers.origin;
  // recusa antes de executar qualquer comando (o CORS sozinho nao impede a execucao); o Host barra DNS rebinding
  if (!HOSTS.has(String(req.headers.host || "").toLowerCase()) || (origem !== undefined && !ORIGENS.has(origem))) { res.writeHead(403); return res.end("origem não autorizada"); }
  const cors = origem ? { "Access-Control-Allow-Origin": origem, "Vary": "Origin" } : {};
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json", ...cors }); res.end(JSON.stringify(obj)); };
  if (req.method === "OPTIONS") { res.writeHead(204, { ...cors, "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Private-Network": "true" }); return res.end(); }
  if (req.url.startsWith("/api/")) {
    let body = ""; req.on("data", d => body += d); req.on("end", () => {
      let b = {}; try { b = body ? JSON.parse(body) : {}; } catch (e) { }
      const u = req.url.split("?")[0];
      if (u === "/api/ping") return send(200, { ok: true, ponte: true, drivers: DRIVERS, driver: cur.driver, host: cur.host, connected: cur.connected, port: cur.port });
      if (u === "/api/connect") return q(() => connect(b)).then(() => send(200, { ok: true, port: cur.port }), e => send(200, { ok: false, error: e.message }));
      if (u === "/api/disconnect") { disconnect(); return send(200, { ok: true }); }
      if (u === "/api/xchg") return q(() => xchg(b)).then(r => send(200, r), e => send(200, { ok: false, error: e.message }));
      send(404, { ok: false });
    });
    return;
  }
  let p; try { p = decodeURIComponent(req.url.split("?")[0]); } catch (e) { res.writeHead(400); return res.end("endereço inválido"); }
  if (p.includes("\0")) { res.writeHead(400); return res.end("endereço inválido"); }
  if (p === "/") p = "/index.html";
  const f = path.join(ROOT, path.normalize(p).replace(/^(\.\.[\/])+/, ""));
  if (!f.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); return res.end("não encontrado"); } res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(d); });
});
srv.on("error", e => { if (e.code === "EADDRINUSE") console.error("\nERRO: a porta " + PORT + " já está em uso por outra ponte (de outra pasta?). Feche a janela da ponte antiga ou use o INICIAR-PONTE.bat, que a fecha sozinho."); else console.error("\nERRO:", e.message); process.exit(1); });
srv.listen(PORT, "127.0.0.1", () => {
  let b = "?"; try { b = (fs.readFileSync(path.join(ROOT, "index.html"), "utf8").match(/const BUILD = "([^"]*)"/) || [])[1] || "?"; } catch (e) { }
  console.log("Ponte do CLP pronta.\n  Pasta : " + ROOT + "\n  Versão: build " + b + "\n  Abra  : http://localhost:" + PORT + "\n(Deixe esta janela aberta. Ctrl+C para sair.)");
});
