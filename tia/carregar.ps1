# Carrega no CLP virtual (PLCSIM Advanced) o projeto EducaWEB_Bancada* que já está aberto no TIA Portal.
# Só usa o "Siemens PLCSIM Virtual Ethernet Adapter"; não toca em CLP real nem na rede do PC.
param([string]$Projeto = "")   # parte do nome do projeto, quando há mais de um aberto
$ErrorActionPreference = "Stop"
[void][Reflection.Assembly]::LoadFrom("C:\Program Files\Siemens\Automation\Portal V20\PublicAPI\V20\Siemens.Engineering.dll")
function Servico($obj, [Type]$tipo) { [Siemens.Engineering.IEngineeringServiceProvider].GetMethod("GetService").MakeGenericMethod($tipo).Invoke($obj, $null) }
$proc = [Siemens.Engineering.TiaPortal]::GetProcesses() | Where-Object { $_.ProjectPath -and ($Projeto -eq "" -or $_.ProjectPath.Name -like ("*" + $Projeto + "*")) } | Select-Object -First 1
if (-not $proc) { throw "nenhum TIA com projeto aberto" }
$tia = $proc.Attach()
$proj = $tia.Projects | Select-Object -First 1
Write-Host "Projeto: $($proj.Name)"
$cpu = $null
foreach ($d in $proj.Devices) { foreach ($it in $d.DeviceItems) { if ($it.Classification -eq [Siemens.Engineering.HW.DeviceItemClassifications]::CPU) { $cpu = $it } } }
$dp = Servico $cpu ([Siemens.Engineering.Download.DownloadProvider])
foreach ($m in $dp.Configuration.Modes) { Write-Host "modo: $($m.Name)"; foreach ($p in $m.PcInterfaces) { Write-Host "   PC: $($p.Name) -> $(($p.TargetInterfaces | % Name) -join ', ')" } }
$pc = $dp.Configuration.Modes.Find("PN/IE").PcInterfaces | Where-Object { $_.Name -match "PLCSIM" } | Select-Object -First 1
$alvo = $pc.TargetInterfaces | Select-Object -First 1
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
for ($t = 1; $t -le 3; $t++) {
  try { $res = $dp.Download($alvo, $antes, $depois, $opc); Write-Host "Carregamento: $($res.State) (erros: $($res.ErrorCount))"; break }
  catch { Write-Host "tentativa ${t}: $($_.Exception.InnerException.Message)"; Start-Sleep 5 }
}
