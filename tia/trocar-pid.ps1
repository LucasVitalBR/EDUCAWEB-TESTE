param($arq, [string]$Projeto = "")   # troca o OB do PID por um OB30 (interrupção cíclica): importa o SCL, exporta, ajusta o XML e reimporta
[void][Reflection.Assembly]::LoadFrom("C:\Program Files\Siemens\Automation\Portal V20\PublicAPI\V20\Siemens.Engineering.dll")
function Servico($obj,[Type]$t){[Siemens.Engineering.IEngineeringServiceProvider].GetMethod("GetService").MakeGenericMethod($t).Invoke($obj,$null)}
$p=[Siemens.Engineering.TiaPortal]::GetProcesses()|Where-Object{ $_.ProjectPath -and $_.ProjectPath.Name -like ("*" + $Projeto + "*") }|Select-Object -First 1
$tia=$p.Attach(); $pr=$tia.Projects|select -First 1
$cpu=$null; foreach($d in $pr.Devices){foreach($it in $d.DeviceItems){if($it.Classification -eq [Siemens.Engineering.HW.DeviceItemClassifications]::CPU){$cpu=$it}}}
$sw=(Servico $cpu ([Siemens.Engineering.HW.Features.SoftwareContainer])).Software
($sw.BlockGroup.Blocks|?{$_.Name -eq "PID_Ciclico"}).Delete()
foreach($e in @($sw.ExternalSourceGroup.ExternalSources)){ if($e.Name -like "*PID*"){ $e.Delete() } }
$es=$sw.ExternalSourceGroup.ExternalSources.CreateFromFile("PID-teste",$arq); $es.GenerateBlocksFromSource()
$b=$sw.BlockGroup.Blocks|?{$_.Name -eq "PID_Ciclico"}
[void]((Servico $b ([Siemens.Engineering.Compiler.ICompilable])).Compile())
$xml="$env:TEMP\ob-novo.xml"; if(Test-Path $xml){Remove-Item $xml}
$b.Export((New-Object IO.FileInfo $xml),[Siemens.Engineering.ExportOptions]::WithDefaults)
$x=[IO.File]::ReadAllText($xml)
$x=$x.Replace("<SecondaryType>ProgramCycle</SecondaryType>","<SecondaryType>CyclicInterrupt</SecondaryType>").Replace("<Number>123</Number>","<Number>30</Number>").Replace("<AutoNumber>true</AutoNumber>","<AutoNumber>false</AutoNumber>")
$x=[regex]::Replace($x,'<Member Name="Remanence"[\s\S]*?</Member>','<Member Name="Event_Count" Datatype="Int" Accessibility="Public" Informative="true"><Comment><MultiLanguageText Lang="en-US">Number of lost events</MultiLanguageText></Comment></Member>')
[IO.File]::WriteAllText($xml,$x,(New-Object Text.UTF8Encoding $false))
$b.Delete()
$sw.BlockGroup.Blocks.Import((New-Object IO.FileInfo $xml),[Siemens.Engineering.ImportOptions]::Override) | Out-Null
$b=$sw.BlockGroup.Blocks|?{$_.Name -eq "PID_Ciclico"}
"final: $($b.Number) $($b.GetAttribute('EventClass'))"
$r=(Servico $b ([Siemens.Engineering.Compiler.ICompilable])).Compile()
function M($m,$n){foreach($x in $m){ if($x.State -ne 'Success'){("  "*$n)+"$($x.State): $($x.Path) $($x.Description)"}; M $x.Messages ($n+1)}}
M $r.Messages 0

