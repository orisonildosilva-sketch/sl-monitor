from datetime import datetime, timezone
import logging
import hmac
import os
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from app.zabbix import ZabbixClient, ZabbixError
from app.network import router as network_router
from app.network_engineering import router as engineering_router
from app.db import apply_network_schema, connection
from psycopg.types.json import Jsonb

logger = logging.getLogger(__name__)

app = FastAPI(title="SL Monitor API", version="0.5.0",
              description="API de inventário, documentação e engenharia geográfica da rede Sem Limite Telecom.")
app.add_middleware(CORSMiddleware, allow_origins=[origin.strip() for origin in os.getenv("FRONTEND_ORIGIN", "").split(",") if origin.strip()], allow_credentials=True,
                   allow_methods=["GET", "POST"], allow_headers=["Authorization", "Content-Type", "X-Connector-Key"])
app.include_router(network_router)
app.include_router(engineering_router)

@app.on_event("startup")
def initialize_network_database():
    global _latest_connector_report
    if os.getenv("DATABASE_URL"):
        apply_network_schema()
        try:
            with connection() as conn:
                row = conn.execute("SELECT report FROM connector_state WHERE id=1").fetchone()
                if row and isinstance(row.get("report"), dict):
                    _latest_connector_report = row["report"]
        except Exception as exc:
            logger.exception("Falha ao recuperar estado persistido do conector: %s", type(exc).__name__)

_latest_connector_report: dict | None = None

def _authorize_connector(candidate: str | None) -> None:
    expected = os.getenv("CONNECTOR_SHARED_SECRET", "")
    if not expected or not candidate or not hmac.compare_digest(candidate, expected):
        raise HTTPException(status_code=401, detail="Conector não autorizado.")

@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "sl-monitor-api", "timestamp": datetime.now(timezone.utc)}

@app.get("/api/v1/dashboard/summary", tags=["dashboard"])
def dashboard_summary():
    report = _latest_connector_report or {}
    hosts = report.get("hosts", [])
    enabled_hosts = sum(1 for h in hosts if str(h.get("status")) == "0")
    available_interfaces = sum(
        1 for h in hosts for interface in (h.get("interfaces") or [])
        if str(interface.get("available")) == "1"
    )
    unavailable_interfaces = sum(
        1 for h in hosts for interface in (h.get("interfaces") or [])
        if str(interface.get("available")) == "2"
    )
    return {"environment": "development", "source_connected": bool(report),
            "source_version": report.get("zabbix_version", "unknown"), "hosts_total": len(hosts),
            "hosts_enabled": enabled_hosts, "interfaces_available": available_interfaces,
            "interfaces_unavailable": unavailable_interfaces,
            "links_total": 0, "active_alerts": 0, "last_connector_seen": report.get("received_at"),
            "notice": "Dados recebidos pelo conector local." if report else "Aguardando o primeiro envio do conector local.",
            "availability_note": "Hosts habilitados e disponibilidade de interfaces são indicadores diferentes."}

@app.get("/api/v1/integrations/zabbix/status", tags=["integrations"])
async def zabbix_status():
    client = ZabbixClient()
    if not client.configured:
        return {"configured": False, "connected": bool(_latest_connector_report), "expected_version": "4.4.10",
                "mode": "local-connector", "last_connector_seen": (_latest_connector_report or {}).get("received_at"),
                "message": "Aguardando comunicação do conector instalado na rede local."}
    try:
        version = await client.version()
        return {"configured": True, "connected": True, "version": version, "mode": "read-only"}
    except Exception:
        return {"configured": True, "connected": False, "expected_version": "4.4.10",
                "mode": "read-only", "message": "Falha de acesso direto. Utilize o conector local."}

@app.get("/api/v1/integrations/zabbix/hosts", tags=["integrations"])
def zabbix_hosts():
    report = _latest_connector_report or {}
    hosts = report.get("hosts", [])
    # Só classifica UP/DOWN quando o Zabbix entrega um item ICMP explícito.
    # Host habilitado no cadastro não significa que esteja alcançável.
    ping_by_host = {}
    for item in report.get("items", []):
        key = str(item.get("key_", "")).lower()
        name = str(item.get("name", "")).lower()
        if key.startswith("icmpping") or "icmpping" in name or "icmp ping" in name:
            ping_by_host[str(item.get("hostid"))] = str(item.get("lastvalue", "")).strip()
    enriched = []
    for host in hosts:
        host_id = str(host.get("hostid", ""))
        ping = ping_by_host.get(host_id)
        reachability = "UP" if ping == "1" else "DOWN" if ping == "0" else "UNKNOWN"
        interfaces = host.get("interfaces") if isinstance(host.get("interfaces"), list) else []
        ips = list(dict.fromkeys(str(i.get("ip") or i.get("dns")) for i in interfaces
                                  if i.get("ip") and i.get("ip") != "0.0.0.0" or i.get("dns")))
        enriched.append({**host, "management_ips": ips, "reachability": reachability,
                         "ping_value": ping})
    return {"count": len(enriched), "hosts": enriched, "source": "local-connector", "connected": bool(report),
            "zabbix_version": report.get("zabbix_version", "unknown"), "last_connector_seen": report.get("received_at"),
            "message": None if report else "Aguardando o próximo envio do conector local.",
            "monitoring_note": "UP/DOWN usa somente item ICMP do Zabbix. Sem item ICMP, o estado fica sem confirmação."}


@app.get("/api/v1/integrations/zabbix/optical-items", tags=["integrations"])
def zabbix_optical_items():
    """Candidatos de telemetria óptica coletados pelo conector; não estima valores."""
    report = _latest_connector_report or {}
    items = report.get("items", [])
    optical_words = ("sfp", "optical", "transceiver", "rx power", "tx power",
                     "receive power", "transmit power", "laser", "wavelength", "dbm",
                     "temperature", "voltage", "bias current", "tx bias", "module current",
                     "supply voltage")
    candidates = []
    host_names = {str(h.get("hostid")): str(h.get("name") or h.get("host") or h.get("hostid"))
                  for h in report.get("hosts", [])}
    device_names = {}
    if os.getenv("DATABASE_URL"):
        with connection() as conn:
            rows = conn.execute("SELECT zabbix_hostid, display_name FROM network_devices WHERE zabbix_hostid IS NOT NULL").fetchall()
            device_names = {str(row["zabbix_hostid"]): row["display_name"] for row in rows}
    for item in items:
        label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
        if any(word.lower() in label for word in optical_words):
            candidates.append({**item,
                "zabbix_host": host_names.get(str(item.get("hostid")), str(item.get("hostid", ""))),
                "inventory_device": device_names.get(str(item.get("hostid"))),
                "zabbix_interfaceid": item.get("interfaceid") or None,
                "interface_context": next(({"interfaceid": interface.get("interfaceid"), "ip": interface.get("ip"), "dns": interface.get("dns"), "type": interface.get("type"), "available": interface.get("available"), "main": interface.get("main"), "port": interface.get("port")} for host in report.get("hosts", []) if str(host.get("hostid")) == str(item.get("hostid")) for interface in (host.get("interfaces") or []) if item.get("interfaceid") and str(interface.get("interfaceid")) == str(item.get("interfaceid"))), None),
                "port_hint": str(item.get("name") or item.get("key_") or ""),
                "metric_direction": ("RX" if any(x in label for x in ("rx", "receive", "received")) else
                                     "TX" if any(x in label for x in ("tx", "transmit", "transmitted")) else
                                     "TEMPERATURA" if "temp" in label else
                                     "TENSÃO" if "voltage" in label else
                                     "CORRENTE" if any(x in label for x in ("current", "bias")) else "OUTRO")})
    return {"connected": bool(report), "zabbix_version": report.get("zabbix_version", "unknown"),
            "last_connector_seen": report.get("received_at"), "items_total": len(candidates),
            "items": candidates[:5000],
            "notice": None if candidates else "Nenhum item identificado como óptico. Verifique os itens SNMP configurados no Zabbix para os equipamentos."}

@app.post("/api/v1/connector/report", tags=["connector"])
def connector_report(payload: dict, x_connector_key: str | None = Header(default=None)):
    global _latest_connector_report
    _authorize_connector(x_connector_key)
    if not isinstance(payload.get("hosts"), list) or not payload.get("agent_version"):
        raise HTTPException(status_code=422, detail="Relatório do conector inválido.")
    received_at = datetime.now(timezone.utc)
    hosts = payload["hosts"][:5000]
    items = payload.get("items", [])[:20000]
    _latest_connector_report = {"agent_version": str(payload["agent_version"])[:40],
        "zabbix_version": str(payload.get("zabbix_version", "unknown"))[:40],
        "hosts": hosts, "items": items, "received_at": received_at.isoformat()}
    # Persist connector heartbeat and current snapshot so API restarts do not erase monitoring state.
    if os.getenv("DATABASE_URL"):
        try:
            with connection() as conn:
                conn.execute("""INSERT INTO connector_state(id, report, updated_at)
                    VALUES (1, %s, now())
                    ON CONFLICT (id) DO UPDATE SET report=EXCLUDED.report, updated_at=now()""",
                    (Jsonb(_latest_connector_report),))
        except Exception as exc:
            logger.exception("Falha ao persistir estado do conector: %s", type(exc).__name__)
    # Persist numeric samples linked to the inventory device by Zabbix host ID.
    # The connector is the source of truth; no values are estimated or synthesized.
    if os.getenv("DATABASE_URL"):
        try:
            host_to_device = {}
            with connection() as conn:
                rows = conn.execute("SELECT id, zabbix_hostid FROM network_devices WHERE zabbix_hostid IS NOT NULL").fetchall()
                host_to_device = {str(row["zabbix_hostid"]): str(row["id"]) for row in rows}
                sample_rows = []
                history_terms = ("sfp", "optical", "transceiver", "rx power", "tx power",
                    "receive power", "transmit power", "dbm", "temperature", "voltage",
                    "bias current", "net.if.in", "net.if.out", "incoming traffic",
                    "outgoing traffic", "bits received", "bits sent", "interface traffic")
                for item in items:
                    label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
                    if not any(term in label for term in history_terms):
                        continue
                    device_id = host_to_device.get(str(item.get("hostid", "")))
                    raw_value = item.get("lastvalue")
                    if not device_id or raw_value is None or raw_value == "":
                        continue
                    try:
                        numeric_value = float(str(raw_value).replace(",", "."))
                    except (TypeError, ValueError):
                        continue
                    try:
                        observed_at = datetime.fromtimestamp(int(item.get("lastclock") or received_at.timestamp()), tz=timezone.utc)
                    except (TypeError, ValueError, OSError, OverflowError):
                        observed_at = received_at
                    sample_rows.append((device_id, str(item.get("key_") or item.get("name") or "zabbix_item")[:100],
                        numeric_value, str(item.get("units") or "")[:20], observed_at))
                if sample_rows:
                    conn.executemany("""INSERT INTO monitoring_samples
                        (device_id, metric_key, metric_value, unit, observed_at, source)
                        VALUES (%s,%s,%s,%s,%s,'ZABBIX')""", sample_rows)
        except Exception as exc:
            # Do not reject a valid connector heartbeat because historical persistence failed.
            logger.exception("Falha ao persistir amostras do Zabbix: %s", type(exc).__name__)
    return {"accepted": True, "received_at": _latest_connector_report["received_at"]}
