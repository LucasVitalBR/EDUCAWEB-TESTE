# Cria no TIA Portal V20 o projeto da bancada NívelWEB (CPU 1511-1 PN, Modbus TCP, PID do nível),
# compila e carrega no CLP virtual do PLCSIM Advanced (plcsim-ligar.ps1 aberto). Não toca em CLP real:
# o carregamento só usa o "Siemens PLCSIM Virtual Ethernet Adapter".
# Requer o usuário no grupo local "Siemens TIA Openness".
# Uso: powershell -ExecutionPolicy Bypass -File criar-projeto.ps1 [-Pasta C:\...\TIA] [-SemCarregar]
param([string]$Pasta = (Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Automation"),
      [string]$Nome = "EducaWEB_Bancada", [string]$Ip = "169.254.124.10", [string]$Mascara = "255.255.0.0",
      [switch]$SemCarregar, [switch]$SemJanela)
$ErrorActionPreference = "Stop"
$fontes = Join-Path $PSScriptRoot "fontes"
[void][Reflection.Assembly]::LoadFrom("C:\Program Files\Siemens\Automation\Portal V20\PublicAPI\V20\Siemens.Engineering.dll")

function Servico($obj, [Type]$tipo) {   # obj.GetService<T>() (PowerShell 5.1 não chama genéricos direto)
  $m = [Siemens.Engineering.IEngineeringServiceProvider].GetMethod("GetService").MakeGenericMethod($tipo)
  return $m.Invoke($obj, $null)
}
function Passo($t) { Write-Host ("[" + (Get-Date -Format "HH:mm:ss") + "] " + $t) -ForegroundColor Cyan }

$modo = if ($SemJanela) { [Siemens.Engineering.TiaPortalMode]::WithoutUserInterface } else { [Siemens.Engineering.TiaPortalMode]::WithUserInterface }
Passo "Abrindo o TIA Portal V20"
$tia = New-Object Siemens.Engineering.TiaPortal($modo)

$dirProj = Join-Path $Pasta $Nome
if (Test-Path $dirProj) { $dirProj = Join-Path $Pasta ($Nome + "_" + (Get-Date -Format "yyyyMMdd_HHmmss")); $Nome = Split-Path $dirProj -Leaf }
Passo "Criando o projeto $Nome em $Pasta"
$proj = $tia.Projects.Create((New-Object IO.DirectoryInfo $Pasta), $Nome)

Passo "Inserindo a CPU 1511-1 PN"
$dev = $proj.Devices.CreateWithItem("OrderNumber:6ES7 511-1AK02-0AB0/V3.1", "PLC_Bancada", "PLC_Bancada")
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
try { $proj.SetAttribute("SimulationDuringBlockCompilationEnabled", $true) } catch { Write-Host "  (aviso: $($_.Exception.Message))" }

$sc = Servico $cpu ([Siemens.Engineering.HW.Features.SoftwareContainer])
$plc = $sc.Software

Passo "Objeto tecnológico PID_Compact 'PID_Nivel'"
$tos = $plc.TechnologicalObjectGroup.TechnologicalObjects
$pid = $null
foreach ($v in "3.0", "2.4", "2.3") { try { $pid = $tos.Create("PID_Compact", "PID_Nivel", [Version]$v); Write-Host "  PID_Compact V$v"; break } catch { } }
if (-not $pid) { throw "não consegui criar o PID_Compact" }
foreach ($p in @(@("Retain.CtrlParams.Gain", [double]2.0), @("Retain.CtrlParams.Ti", [double]8.0), @("Retain.CtrlParams.Td", [double]0.0),
                 @("Config.OutputUpperLimit", [double]100.0), @("Config.OutputLowerLimit", [double]0.0),
                 @("Config.InputUpperLimit", [double]110.0), @("Config.InputLowerLimit", [double]-5.0))) {
  try { $pid.Parameters.Find($p[0]).Value = $p[1] } catch { Write-Host "  (parâmetro $($p[0]) não ajustado: $($_.Exception.Message))" }
}

Passo "Importando os blocos (fontes SCL)"
foreach ($f in Get-ChildItem $fontes -File | Sort-Object Name) {
  $src = $plc.ExternalSourceGroup.ExternalSources.CreateFromFile($f.BaseName, $f.FullName)
  $src.GenerateBlocksFromSource()
  Write-Host "  $($f.Name)"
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
  $alvo = $pc.TargetInterfaces | Select-Object -First 1
  $antes = [Siemens.Engineering.Download.DownloadConfigurationDelegate]{ param($c)
    if ($c -is [Siemens.Engineering.Download.Configurations.StopModules]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.StopModulesSelections]::StopAll }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.OverwriteSystemData]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.OverwriteSystemDataSelections]::Overwrite }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.ConsistentBlocksDownload]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.ConsistentBlocksDownloadSelections]::ConsistentDownload }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.AlarmTextLibrariesDownload]) { $c.CurrentSelection = [Siemens.Engineering.Download.Configurations.AlarmTextLibrariesDownloadSelections]::ConsistentDownload }
    elseif ($c -is [Siemens.Engineering.Download.Configurations.OverwriteTargetLanguages]) { $c.Checked = $true }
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
