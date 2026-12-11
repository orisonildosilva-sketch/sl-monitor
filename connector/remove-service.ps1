#Requires -RunAsAdministrator
$ErrorActionPreference = "Stop"
$serviceName = "SLMonitorConnector"
$service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if (-not $service) { Write-Host "Serviço $serviceName não está instalado."; exit 0 }
if ($service.Status -ne "Stopped") { Stop-Service -Name $serviceName -Force }
sc.exe delete $serviceName | Out-Null
Write-Host "Serviço $serviceName removido. Os arquivos e configurações locais foram preservados." -ForegroundColor Green
