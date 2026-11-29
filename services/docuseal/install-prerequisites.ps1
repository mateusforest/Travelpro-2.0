$ErrorActionPreference = 'Stop'
$logPath = Join-Path $PSScriptRoot 'prerequisites.log'
Start-Transcript -Path $logPath -Append
try {
  $p = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
  if (-not $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { throw 'Execute este instalador como administrador.' }
  winget install --id Microsoft.WSL --exact --source winget --silent --accept-source-agreements --accept-package-agreements --disable-interactivity
  if ($LASTEXITCODE -ne 0) { throw "Falha na instalacao WSL: $LASTEXITCODE" }
  foreach ($feature in @('VirtualMachinePlatform','Microsoft-Windows-Subsystem-Linux')) {
    $result = Enable-WindowsOptionalFeature -Online -FeatureName $feature -All -NoRestart
    Write-Output "$feature RestartNeeded=$($result.RestartNeeded)"
  }
  Write-Output 'Preparacao concluida. Nenhuma reinicializacao automatica foi solicitada.'
} finally { Stop-Transcript }
