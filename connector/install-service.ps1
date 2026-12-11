$ErrorActionPreference = "Stop"
#Requires -RunAsAdministrator
$base = $PSScriptRoot
$exe = Join-Path $base "SLMonitor.Connector.exe"
$settings = Join-Path $base "appsettings.json"
$example = Join-Path $base "appsettings.example.json"
$serviceName = "SLMonitorConnector"

if (-not (Test-Path $exe)) { throw "SLMonitor.Connector.exe não encontrado. Compile primeiro com build-windows.ps1." }
if (-not (Test-Path $settings)) {
    if (Test-Path $example) { Copy-Item $example $settings -Force }
    throw "Arquivo appsettings.json criado a partir do exemplo. Configure Zabbix, API DEV e CONNECTOR_KEY; depois execute novamente."
}

$existing = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($existing) {
    if ($existing.Status -ne "Stopped") { Stop-Service -Name $serviceName -Force }
    sc.exe delete $serviceName | Out-Null
    Start-Sleep -Seconds 2
}
New-Service -Name $serviceName -BinaryPathName "`"$exe`"" -DisplayName "SL Monitor - Conector Zabbix" -StartupType Automatic | Out-Null
sc.exe description $serviceName "Coleta somente leitura do Zabbix para o SL Monitor." | Out-Null
Start-Service -Name $serviceName
Write-Host "Serviço $serviceName instalado e iniciado." -ForegroundColor Green
Write-Host "Confira o Event Viewer e os logs do conector para validar a primeira comunicação." -ForegroundColor Yellow
