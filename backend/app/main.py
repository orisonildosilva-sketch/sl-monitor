from datetime import datetime, timezone
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.zabbix import ZabbixClient, ZabbixError

app = FastAPI(
    title="SL Monitor API",
    version="0.2.0",
    description="API de inventário e monitoramento da rede Sem Limite Telecom.",
)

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
    return {
        "environment": "development",
        "source_connected": False,
        "source_version": "4.4.10",
        "hosts_total": 0,
        "hosts_available": 0,
        "links_total": 0,
        "active_alerts": 0,
        "notice": "Aguardando autenticação segura com o Zabbix.",
    }

@app.get("/api/v1/integrations/zabbix/status", tags=["integrations"])
async def zabbix_status():
    client = ZabbixClient()
    if not client.configured:
        return {
            "configured": False,
            "connected": False,
            "expected_version": "4.4.10",
            "mode": "read-only",
            "message": "Defina ZABBIX_USERNAME e ZABBIX_PASSWORD como variáveis secretas no Railway.",
        }
    try:
        version = await client.version()
        return {
            "configured": True,
            "connected": True,
            "version": version,
            "mode": "read-only",
        }
    except Exception:
        return {
            "configured": True,
            "connected": False,
            "expected_version": "4.4.10",
            "mode": "read-only",
            "message": "Não foi possível alcançar a API Zabbix a partir deste serviço. Verifique VPN/rede privada e credenciais.",
        }

@app.get("/api/v1/integrations/zabbix/hosts", tags=["integrations"])
async def zabbix_hosts():
    client = ZabbixClient()
    try:
        hosts = await client.host_summary()
        return {"count": len(hosts), "hosts": hosts}
    except ZabbixError as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except Exception:
        raise HTTPException(status_code=502, detail="Falha ao consultar Zabbix. Verifique conectividade e configuração.")
