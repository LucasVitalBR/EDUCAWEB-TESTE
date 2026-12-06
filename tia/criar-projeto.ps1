# Cria no TIA Portal V20 o projeto da bancada NívelWEB (CPU 1511-1 PN, Modbus TCP, PID do nível),
# compila e carrega no CLP virtual do PLCSIM Advanced (plcsim-ligar.ps1 aberto). Não toca em CLP real:
# o carregamento só usa o "Siemens PLCSIM Virtual Ethernet Adapter".
# Requer o usuário no grupo local "Siemens TIA Openness".
# Uso: powershell -ExecutionPolicy Bypass -File criar-projeto.ps1 [-Pasta C:\...\TIA] [-SemCarregar]
param([string]$Pasta = (Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Automation"),
      [string]$Nome = "EducaWEB_Bancada", [string]$Ip = "169.254.124.10", [string]$Mascara = "255.255.0.0",
      [switch]$SemCarregar, [switch]$SemJanela, [switch]$Existente)
$ErrorActionPreference = "Stop"
$fontes = Join-Path $PSScriptRoot "fontes"
[void][Reflection.Assembly]::LoadFrom("C:\Program Files\Siemens\Automation\Portal V20\PublicAPI\V20\Siemens.Engineering.dll")

function Servico($obj, [Type]$tipo) {   # obj.GetService<T>() (PowerShell 5.1 não chama genéricos direto)
  $m = [Siemens.Engineering.IEngineeringServiceProvider].GetMethod("GetService").MakeGenericMethod($tipo)
  return $m.Invoke($obj, $null)
}
function Passo($t) { Write-Host ("[" + (Get-Date -Format "HH:mm:ss") + "] " + $t) -ForegroundColor Cyan }

if ($Existente) {   # usa o projeto que já está aberto no TIA (o primeiro encontrado)
  $proc = [Siemens.Engineering.TiaPortal]::GetProcesses() | Where-Object { $_.ProjectPath } | Select-Object -First 1
  if (-not $proc) { throw "nenhum TIA com projeto aberto" }
  $tia = $proc.Attach(); $proj = $tia.Projects | Select-Object -First 1; $dirProj = $proj.Path.DirectoryName
  Passo "Usando o projeto aberto: $($proj.Name)"
}
$modo = if ($SemJanela) { [Siemens.Engineering.TiaPortalMode]::WithoutUserInterface } else { [Siemens.Engineering.TiaPortalMode]::WithUserInterface }
if (-not $Existente) { $proc = [Siemens.Engineering.TiaPortal]::GetProcesses() | Where-Object { -not $_.ProjectPath -or $_.ProjectPath.Name -like "EducaWEB_Bancada*" } | Select-Object -First 1 }
if ($Existente) { }
elseif ($proc) {
  Passo "Usando o TIA Portal já aberto (processo $($proc.Id))"; $tia = $proc.Attach()
  foreach ($p in @($tia.Projects)) { if ($p.Name -like "EducaWEB_Bancada*") { Write-Host "  fechando a tentativa anterior: $($p.Name)"; $p.Close() } }
}
else { Passo "Abrindo o TIA Portal V20"; $tia = New-Object Siemens.Engineering.TiaPortal($modo) }

if (-not $Existente) {
  $dirProj = Join-Path $Pasta $Nome
  if (Test-Path $dirProj) { $dirProj = Join-Path $Pasta ($Nome + "_" + (Get-Date -Format "yyyyMMdd_HHmmss")); $Nome = Split-Path $dirProj -Leaf }
  Passo "Criando o projeto $Nome em $Pasta"
  $proj = $tia.Projects.Create((New-Object IO.DirectoryInfo $Pasta), $Nome)
}

Passo "Inserindo a CPU 1511-1 PN"
$dev = $null
foreach ($cpuId in "6ES7 511-1AK03-0AB0/V3.1", "6ES7 511-1AK02-0AB0/V3.0", "6ES7 511-1AK03-0AB0/V3.0", "6ES7 511-1AK02-0AB0/V2.9", "6ES7 511-1AK02-0AB0/V2.8", "6ES7 511-1AK01-0AB0/V2.6") {
  try { $dev = $proj.Devices.CreateWithItem("OrderNumber:" + $cpuId, "PLC_Bancada", "PLC_Bancada"); Write-Host "  CPU $cpuId"; break } catch { Write-Host "  (sem $cpuId no catálogo)" }
}
if (-not $dev) { throw "nenhuma CPU 1511-1 PN encontrada no catálogo" }
$cpu = $dev.DeviceItems | Where-Object { $_.Classification -eq [Siemens.Engineering.HW.DeviceItemClassifications]::CPU } | Select-Object -First 1
if (-not $cpu) { $cpu = $dev.DeviceItems[1] }

Passo "IP da CPU: $Ip / $Mascara"
$todos = New-Object System.Collections.ArrayList
function Varre($itens) { foreach ($d in $itens) { [void]$todos.Add($d); Varre $d.DeviceItems } }
Varre $dev.DeviceItems
$ni = $null
foreach ($d in $todos) { $s = Servico $d ([Siemens.Engineering.HW.Features.NetworkInterface]); if ($s -and $s.Nodes.Count -gt 0) { $ni = $s; break } }
$no = $ni.Nodes[0]
$no.SetAttribute("Address", $Ip); $no.SetAttribute("SubnetMask", $Mascara)
$sub = $proj.Subnets.Create("System:Subnet.Ethernet", "PN/IE_1"); $no.ConnectToSubnet($sub)
# PLCSIM Advanced: liberar a simulação de blocos (proteção "Support simulation during block compilation")
$attSim = $proj.GetAttributeInfos() | Where-Object { $_.Name -match "Simulation" }
foreach ($a in $attSim) { try { $proj.SetAttribute($a.Name, $true); Write-Host "  $($a.Name) = True" } catch { Write-Host "  (aviso $($a.Name): $($_.Exception.InnerException.Message))" } }
if (-not $attSim) { Write-Host "  (atributos do projeto: $(($proj.GetAttributeInfos() | ForEach-Object Name) -join ', '))" }

Passo "Segurança da CPU (simulação em sala: sem senha)"
foreach ($cand in @($cpu) + @($todos)) {
  $al = Servico $cand ([Siemens.Engineering.HW.Features.PlcAccessLevelProvider])
  if ($al) { try { $al.PlcProtectionAccessLevel = [Siemens.Engineering.HW.PlcProtectionAccessLevel]::FullAccess; Write-Host "  nível de acesso: Full access" } catch { Write-Host "  (nível de acesso: $($_.Exception.InnerException.Message))" } }
  $ac = Servico $cand ([Siemens.Engineering.HW.Features.PlcAccessControlConfigurationProvider])
  if ($ac) { try { $ac.PlcAccessControlConfiguration = [Siemens.Engineering.HW.PlcAccessControlConfiguration]::Disabled; Write-Host "  controle de acesso: desligado" } catch { Write-Host "  (controle de acesso: $($_.Exception.InnerException.Message))" } }
  $ms = Servico $cand ([Siemens.Engineering.HW.Features.PlcMasterSecretConfigurator])
  if ($ms) { try { $ms.Unprotect(); Write-Host "  dados confidenciais: $($ms.MasterSecretConfiguration)" } catch { Write-Host "  (dados confidenciais: $($_.Exception.InnerException.Message)) estado: $($ms.MasterSecretConfiguration)" } }
  if ($al -or $ac -or $ms) { break }
}
foreach ($a in $cpu.GetAttributeInfos() | Where-Object { $_.Name -match "Secure|Certificate|Protection|PutGet|Legacy" }) {
  Write-Host "  atributo $($a.Name) = $(try { $cpu.GetAttribute($a.Name) } catch { '?' })"
  if ($a.Name -match "SecurePGHMI|OnlySecure|SecureCommunication" ) { try { $cpu.SetAttribute($a.Name, $false); Write-Host "    -> False" } catch { Write-Host "    (não mudou: $($_.Exception.InnerException.Message))" } }
}

$sc = Servico $cpu ([Siemens.Engineering.HW.Features.SoftwareContainer])
$plc = $sc.Software

Passo "Objeto tecnológico PID_Compact 'PID_Nivel'"
$tos = $plc.TechnologicalObjectGroup.TechnologicalObjects
$toPid = $null
foreach ($v in "3.0", "2.4", "2.3", "2.2", "2.0", "1.2") {
  try { $toPid = $tos.Create("PID_Nivel", "PID_Compact", [Version]$v); Write-Host "  PID_Compact V$v"; break }
  catch { Write-Host "  (PID_Compact V${v}: $($_.Exception.InnerException.Message -replace '\s+', ' '))" }
}
if (-not $toPid) { Write-Host "  AVISO: sem PID_Compact; o 3-PID.scl vai falhar" -ForegroundColor Yellow }
else { foreach ($p in @(@("Retain.CtrlParams.Gain", [double]2.0), @("Retain.CtrlParams.Ti", [double]8.0), @("Retain.CtrlParams.Td", [double]0.0),
                 @("Config.OutputUpperLimit", [double]100.0), @("Config.OutputLowerLimit", [double]0.0),
                 @("Config.InputUpperLimit", [double]110.0), @("Config.InputLowerLimit", [double]-5.0))) {
  try { $toPid.Parameters.Find($p[0]).Value = $p[1] } catch { Write-Host "  (parâmetro $($p[0]) não ajustado: $($_.Exception.InnerException.Message))" }
} }

Passo "Importando os blocos (fontes SCL)"
foreach ($f in Get-ChildItem $fontes -File | Sort-Object Name) {
  $src = $plc.ExternalSourceGroup.ExternalSources.CreateFromFile($f.BaseName, $f.FullName)
  try { $src.GenerateBlocksFromSource(); Write-Host "  $($f.Name): blocos gerados" }
  catch { Write-Host "  ERRO em $($f.Name): $(($_.Exception.InnerException, $_.Exception | Where-Object { $_ } | Select-Object -First 1).Message)" -ForegroundColor Red }
}
# OB do PID: interrupção cíclica de 100 ms
$ob = $plc.BlockGroup.Blocks.Find("PID_Ciclico")
if ($ob) { try { $ob.SetAttribute("CyclicTime", 100000) } catch { Write-Host "  (tempo do OB30: $($_.Exception.Message))" } }

Passo "Compilando"
$comp = Servico $cpu ([Siemens.Engineering.Compiler.ICompilable])
$r = $comp.Compile()
function Msgs($m, $n) { foreach ($x in $m) { if ($x.State -ne "Success" -or $n -lt 2) { Write-Host ("  " + ("  " * $n) + $x.State + ": " + $x.Path + " " + $x.Description) }; Msgs $x.Messages ($n + 1) } }
Msgs $r.Messages 0
Write-Host "  Resultado: $($r.State) (erros: $($r.ErrorCount), avisos: $($r.WarningCount))"
$proj.Save()
if ($r.ErrorCount -gt 0) { throw "A compilação tem erros; o projeto foi salvo em $dirProj para conferir." }

if (-not $SemCarregar) {
  Passo "Carregando no CLP virtual (PLCSIM Advanced, $Ip)"
  $dp = Servico $cpu ([Siemens.Engineering.Download.DownloadProvider])
  $modoPN = $dp.Configuration.Modes.Find("PN/IE")
  $pc = $modoPN.PcInterfaces | Where-Object { $_.Name -match "PLCSIM" } | Select-Object -First 1
  if (-not $pc) { throw "interface do PLCSIM não encontrada: " + (($modoPN.PcInterfaces | ForEach-Object Name) -join ", ") }
  Write-Host "  interface do PC: $($pc.Name)"
  Write-Host "  interfaces de destino: $(($pc.TargetInterfaces | ForEach-Object Name) -join ', ')"
  $alvo = ($pc.TargetInterfaces | Where-Object { $_.Name -match "X1" } | Select-Object -First 1)
  if (-not $alvo) { $alvo = $pc.TargetInterfaces | Select-Object -First 1 }
  Write-Host "  destino: $($alvo.Name)"
  $antes = [Siemens.Engineering.Download.DownloadConfigurationDelegate]{ param($c)
    if ($c -is [Siemens.Engineering.Download.Configurations.StopModules]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.StopModulesSelections]::StopAll }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.OverwriteSystemData]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.OverwriteSystemDataSelections]::Overwrite }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.ConsistentBlocksDownload]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.ConsistentBlocksDownloadSelections]::ConsistentDownload }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.AlarmTextLibrariesDownload]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.AlarmTextLibrariesDownloadSelections]::ConsistentDownload }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.OverwriteTargetLanguages]) { $c.Checked = $true }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.ProtectionLevelChanged]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.ProtectionLevelChangedSelections]::ContinueDownloading }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.ResetModule]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.ResetModuleSelections]::DeleteAll }
    elseif ($c.PSObject.Properties["Checked"]) { $c.Checked = $true }
    Write-Host "  antes: $($c.GetType().Name) $($c.Message)" }
  $depois = [Siemens.Engineering.Download.DownloadConfigurationDelegate]{ param($c)
    if ($c -is [Siemens.Engineering.Download.Configurations.StartModules]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.StartModulesSelections]::StartModule }
    Write-Host "  depois: $($c.GetType().Name) $($c.Message)" }
  $opc = [Siemens.Engineering.Download.DownloadOptions]::Hardware -bor [Siemens.Engineering.Download.DownloadOptions]::Software
  $res = $dp.Download($alvo, $antes, $depois, $opc)
  Write-Host "  Carregamento: $($res.State) (erros: $($res.ErrorCount), avisos: $($res.WarningCount))"
  Msgs $res.Messages 0
}
$proj.Save()
Passo "Pronto. Projeto em $dirProj"
if ($SemJanela) { $tia.Dispose() }
