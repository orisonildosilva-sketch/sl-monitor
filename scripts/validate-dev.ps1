$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot

Write-Host "SL Monitor DEV - validação local" -ForegroundColor Cyan
Write-Host "Python:"
python --version
if ($LASTEXITCODE -ne 0) { throw "Python não encontrado no PATH." }

Write-Host "Node:"
node --version
if ($LASTEXITCODE -ne 0) { throw "Node.js não encontrado no PATH." }

# Evita que credenciais de produção ou bancos locais sejam usados pelos testes.
$env:DATABASE_URL = ""
$env:SLM_AUTH_SECRET = ""
$env:SLM_ADMIN_USERNAME = ""
$env:SLM_ADMIN_PASSWORD = ""

Push-Location (Join-Path $root "backend")
try {
    Write-Host "Instalando dependências Python..." -ForegroundColor Yellow
    python -m pip install -r requirements.txt
    if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar dependências Python." }

    Write-Host "Executando testes do backend..." -ForegroundColor Yellow
    python -m pytest tests -q
    if ($LASTEXITCODE -ne 0) { throw "Os testes do backend falharam." }
}
finally { Pop-Location }

Push-Location (Join-Path $root "frontend")
try {
    Write-Host "Instalando dependências do frontend..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) { throw "Falha ao instalar dependências do frontend." }

    Write-Host "Gerando build de produção do frontend..." -ForegroundColor Yellow
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Build do frontend falhou." }
}
finally { Pop-Location }

Write-Host "Validação local concluída com sucesso." -ForegroundColor Green
