from datetime import datetime, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="SL Monitor API",
    version="0.1.0",
    description="API de inventário e monitoramento da rede Sem Limite Telecom.",
)

# Restrinja as origens aos domínios DEV/PROD quando forem definidos.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["Authorization", "Content-Type"],
)

@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "sl-monitor-api", "timestamp": datetime.now(timezone.utc)}

@app.get("/api/v1/dashboard/summary", tags=["dashboard"])
def dashboard_summary():
    # Dados demonstrativos até a conexão com o Zabbix e o banco ser configurada.
    return {
        "environment": "development",
        "source_connected": False,
        "source_version": "4.4.10",
        "hosts_total": 0,
        "hosts_available": 0,
        "links_total": 0,
        "active_alerts": 0,
        "notice": "Integração Zabbix ainda não configurada; nenhum dado operacional está sendo apresentado.",
    }

@app.get("/api/v1/integrations/zabbix/status", tags=["integrations"])
def zabbix_status():
    return {
        "configured": False,
        "connected": False,
        "expected_version": "4.4.10",
        "mode": "read-only",
        "message": "Configure o conector privado para habilitar a leitura do Zabbix.",
    }
