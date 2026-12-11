$ErrorActionPreference = "Stop"
$connectorRoot = $PSScriptRoot
$project = Join-Path $connectorRoot "src/SLMonitor.Connector.csproj"
$output = Join-Path $connectorRoot "artifacts/win-x64"

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    throw ".NET 8 SDK não encontrado. Instale o SDK .NET 8 e execute novamente."
}

$version = dotnet --version
if ($LASTEXITCODE -ne 0) { throw "Não foi possível consultar o SDK .NET." }
Write-Host "SDK .NET: $version" -ForegroundColor Cyan

if (Test-Path $output) { Remove-Item $output -Recurse -Force }
New-Item -ItemType Directory -Path $output -Force | Out-Null

dotnet publish $project -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -p:DebugType=None -o $output
if ($LASTEXITCODE -ne 0) { throw "Falha ao compilar o conector Windows." }

$example = Join-Path $connectorRoot "config/appsettings.example.json"
if (Test-Path $example) { Copy-Item $example (Join-Path $output "appsettings.example.json") -Force }

Write-Host "Conector publicado em: $output" -ForegroundColor Green
Write-Host "Copie appsettings.example.json para appsettings.json e configure os segredos localmente." -ForegroundColor Yellow
