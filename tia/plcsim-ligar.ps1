# Liga o CLP virtual "EducaWEB_Bancada" no PLCSIM Advanced (modo TCP/IP no adaptador virtual do PLCSIM)
# e o mantém ligado enquanto esta janela estiver aberta. Não muda nada no Windows: o IP é do CLP virtual,
# na faixa do "Siemens PLCSIM Virtual Ethernet Adapter" (169.254.x.x).
# Uso: powershell -ExecutionPolicy Bypass -File plcsim-ligar.ps1 [-Ip 169.254.124.10]
param([string]$Ip = "169.254.124.10", [string]$Mascara = "255.255.0.0", [string]$Nome = "EducaWEB_Bancada")
$ErrorActionPreference = "Stop"
$dll = "C:\Program Files (x86)\Common Files\Siemens\PLCSIMADV\API\7.0\Siemens.Simatic.Simulation.Runtime.Api.x64.dll"
[void][Reflection.Assembly]::LoadFrom($dll)
$M = [Siemens.Simatic.Simulation.Runtime.SimulationRuntimeManager]
if ($M::NetworkMode -ne [Siemens.Simatic.Simulation.Runtime.ENetworkMode]::TCPIPSingleAdapter) {
  $M::NetworkMode = [Siemens.Simatic.Simulation.Runtime.ENetworkMode]::TCPIPSingleAdapter
}
if ($M::RegisteredInstanceInfo | Where-Object { $_.Name -eq $Nome }) { $inst = $M::CreateInterface($Nome) } else { $inst = $M::RegisterInstance($Nome) }
if ($inst.OperatingState -eq [Siemens.Simatic.Simulation.Runtime.EOperatingState]::Off) { $inst.PowerOn(90000) }
$inst.SetIPSuite(0, (New-Object Siemens.Simatic.Simulation.Runtime.SIPSuite4($Ip, $Mascara, "0.0.0.0")), $true)
Write-Host "CLP virtual '$Nome' ligado em $Ip ($($inst.OperatingState)). Deixe esta janela aberta; Ctrl+C desliga."
$arqParar = Join-Path $PSScriptRoot "plcsim-parar.txt"
$arqRun = Join-Path $PSScriptRoot "plcsim-run.txt"
try {
  while (-not (Test-Path $arqParar)) {
    if (Test-Path $arqRun) { Remove-Item $arqRun; try { $inst.Run(30000) } catch { Write-Host "RUN: $($_.Exception.Message)" } }
    $estado = "" + $inst.OperatingState
    if ($estado -ne $ultimo) { Write-Host (Get-Date -Format "HH:mm:ss") "estado:" $estado; $ultimo = $estado }
    Start-Sleep -Seconds 1
  }
  Remove-Item $arqParar
} finally {
  try { $inst.PowerOff(30000) } catch {}
  Write-Host "CLP virtual desligado."
}
