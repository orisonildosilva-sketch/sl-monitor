from datetime import datetime, date, time, timezone
import logging
import hmac
import os
import json
import io
import zipfile
import base64
from decimal import Decimal
from uuid import UUID
from fastapi.responses import StreamingResponse, JSONResponse
from starlette.concurrency import run_in_threadpool
from psycopg import sql
from fastapi import FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from app.zabbix import ZabbixClient, ZabbixError
from app.network import router as network_router
from app.network_engineering import router as engineering_router
from app.radio import router as radio_router
from app.condominiums import router as condominiums_router
from app.db import apply_network_schema, connection
from app.auth import router as auth_router, user_from_token, bootstrap_admin
from psycopg.types.json import Jsonb

logger = logging.getLogger(__name__)

app = FastAPI(title="SL Monitor API", version="0.6.0",
              description="API de inventário, documentação e engenharia geográfica da rede Sem Limite Telecom.")
app.add_middleware(CORSMiddleware, allow_origins=[origin.strip() for origin in os.getenv("FRONTEND_ORIGIN", "").split(",") if origin.strip()], allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Authorization", "Content-Type", "X-Connector-Key"])
app.include_router(auth_router)
app.include_router(network_router)
app.include_router(engineering_router)
app.include_router(radio_router)
app.include_router(condominiums_router)


@app.middleware("http")
async def require_authenticated_api(request, call_next):
    path = request.url.path
    if not path.startswith("/api/v1/") or request.method == "OPTIONS":
        return await call_next(request)
    if path in ("/api/v1/auth/status", "/api/v1/auth/login", "/api/v1/connector/report"):
        return await call_next(request)
    authorization = request.headers.get("Authorization", "")
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        return JSONResponse(status_code=401, content={"detail": "Faça login para acessar o SL Monitor."})
    try:
        user = await run_in_threadpool(user_from_token, token.strip())
    except Exception as exc:
        logger.exception("Falha ao validar sessão da API: %s", type(exc).__name__)
        return JSONResponse(status_code=503, content={"detail": "Serviço de autenticação temporariamente indisponível."})
    if not user:
        return JSONResponse(status_code=401, content={"detail": "Sessão inválida ou expirada. Entre novamente."})
    if (request.method in ("POST", "PUT", "PATCH", "DELETE")
            and user["role"] == "viewer"
            and path != "/api/v1/auth/change-password"):
        return JSONResponse(status_code=403, content={"detail": "Seu perfil possui acesso somente para consulta."})
    admin_only = path.startswith("/api/v1/auth/users") or path == "/api/v1/auth/audit" or "backup" in path.lower()
    if admin_only and user["role"] != "admin":
        return JSONResponse(status_code=403, content={"detail": "Esta operação exige perfil administrador."})
    request.state.auth_user = user
    return await call_next(request)


@app.on_event("startup")
def initialize_network_database():
    global _latest_connector_report
    if os.getenv("DATABASE_URL"):
        apply_network_schema()
        try:
            bootstrap_admin()
        except Exception as exc:
            logger.exception("Falha ao preparar administrador inicial: %s", type(exc).__name__)
        try:
            # Backfill only CEO records without a code; never overwrite existing identifiers.
            with connection() as conn:
                rows = conn.execute("""
                    SELECT id FROM network_map_assets
                    WHERE asset_type='CEO' AND (code IS NULL OR btrim(code)='')
                    ORDER BY created_at, id
                """).fetchall()
                used_codes = {
                    str(row["code"]).strip().upper()
                    for row in conn.execute("SELECT code FROM network_map_assets WHERE code IS NOT NULL").fetchall()
                }
                next_number = 1
                for asset in rows:
                    while f"CEO-{next_number:03d}" in used_codes:
                        next_number += 1
                    generated_code = f"CEO-{next_number:03d}"
                    conn.execute(
                        "UPDATE network_map_assets SET code=%s, updated_at=now() WHERE id=%s",
                        (generated_code, asset["id"])
                    )
                    used_codes.add(generated_code)
                    next_number += 1
                if rows:
                    logger.info("Códigos gerados para %s caixas CEO sem identificação.", len(rows))
        except Exception as exc:
            logger.exception("Falha ao gerar códigos para caixas CEO existentes: %s", type(exc).__name__)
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
    links_total = None
    active_alerts = None
    database_status = "NOT_CONFIGURED"
    if os.getenv("DATABASE_URL"):
        try:
            with connection() as conn:
                totals = conn.execute("""
                    SELECT
                      (SELECT count(*) FROM backbone_links) +
                      (SELECT count(*) FROM fiber_optical_links) AS links_total,
                      (SELECT count(*) FROM network_events WHERE event_status IN ('OPEN','ACKNOWLEDGED')) +
                      (SELECT count(*) FROM fiber_fault_events WHERE event_status IN ('OPEN','ACKNOWLEDGED')) AS active_alerts
                """).fetchone()
            links_total = int(totals["links_total"])
            active_alerts = int(totals["active_alerts"])
            database_status = "CONNECTED"
        except Exception as exc:
            logger.exception("Falha ao consultar indicadores do dashboard: %s", type(exc).__name__)
            database_status = "ERROR"
    return {"environment": os.getenv("APP_ENV", "development"), "source_connected": bool(report),
            "source_version": report.get("zabbix_version", "unknown"), "hosts_total": len(hosts),
            "hosts_enabled": enabled_hosts, "interfaces_available": available_interfaces,
            "interfaces_unavailable": unavailable_interfaces,
            "links_total": links_total, "active_alerts": active_alerts,
            "database_status": database_status, "last_connector_seen": report.get("received_at"),
            "notice": "Dados recebidos pelo conector local." if report else "Aguardando o primeiro envio do conector local.",
            "availability_note": "Hosts habilitados e disponibilidade de interfaces são indicadores diferentes. Indicadores sem banco permanecem indisponíveis, nunca são apresentados como zero."}

@app.get("/api/v1/integrations/zabbix/status", tags=["integrations"])
async def zabbix_status():
    client = ZabbixClient()
    if not client.configured:
        return {"configured": False, "connected": bool(_latest_connector_report), "expected_version": "4.4.10",
                "mode": "local-connector", "last_connector_seen": (_latest_connector_report or {}).get("received_at"),
                "message": ("Conector local ativo. Comunicação com o Zabbix 4.4.10 estabelecida. Dados recebidos com sucesso."
                            if _latest_connector_report else
                            "Aguardando a primeira comunicação do conector instalado na rede local.")}
    try:
        version = await client.version()
        return {"configured": True, "connected": True, "version": version, "mode": "read-only"}
    except Exception:
        return {"configured": True, "connected": False, "expected_version": "4.4.10",
                "mode": "read-only", "message": "Falha de acesso direto. Utilize o conector local."}

class ZabbixDeviceImport(BaseModel):
    hostids: list[str] = Field(min_length=1, max_length=50)

class ManualZabbixDeviceImport(BaseModel):
    hostid: str = Field(min_length=1, max_length=80)
    vendor: str = Field(default="Huawei", min_length=1, max_length=60)
    model: str = Field(min_length=1, max_length=100)
    device_type: str = Field(default="SWITCH", pattern="^(ROUTER|SWITCH|OLT|DWDM|RADIO|OTHER)$")


@app.post("/api/v1/integrations/zabbix/import-device", tags=["integrations"])
def import_zabbix_device_manual(data: ManualZabbixDeviceImport):
    """Importa manualmente um host escolhido da lista recebida do conector."""
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Banco de dados não configurado.")
    report = _latest_connector_report or {}
    host = next((h for h in report.get("hosts", [])
                 if str(h.get("hostid") or "") == data.hostid), None)
    if not host:
        raise HTTPException(404, "Equipamento não encontrado no último inventário recebido do Zabbix.")
    hostname = str(host.get("host") or host.get("name") or data.hostid)[:160]
    display_name = str(host.get("name") or host.get("host") or hostname)[:160]
    interfaces = host.get("interfaces") if isinstance(host.get("interfaces"), list) else []
    ip = next((i.get("ip") for i in interfaces
               if i.get("ip") and i.get("ip") != "0.0.0.0"), None)
    try:
        with connection() as conn:
            existing = conn.execute(
                "SELECT id FROM network_devices WHERE zabbix_hostid=%s", (data.hostid,)).fetchone()
            row = conn.execute("""INSERT INTO network_devices
                (hostname,display_name,vendor,model,device_type,management_ip,zabbix_hostid,
                 monitoring_enabled,inventory_status,last_seen_at)
                VALUES(%s,%s,%s,%s,%s,%s,%s,true,'ACTIVE',now())
                ON CONFLICT(zabbix_hostid) DO UPDATE SET
                  hostname=EXCLUDED.hostname,display_name=EXCLUDED.display_name,
                  vendor=EXCLUDED.vendor,model=EXCLUDED.model,device_type=EXCLUDED.device_type,
                  management_ip=COALESCE(EXCLUDED.management_ip,network_devices.management_ip),
                  monitoring_enabled=true,inventory_status='ACTIVE',updated_at=now()
                RETURNING id""",
                (hostname, display_name, data.vendor.strip(), data.model.strip(),
                 data.device_type, ip, data.hostid)).fetchone()
    except Exception as exc:
        logger.exception("Falha na importação manual de equipamento Zabbix")
        raise HTTPException(503, f"Falha ao gravar inventário ({type(exc).__name__}).")
    return {"ok": True, "created": not bool(existing), "id": str(row["id"]),
            "hostid": data.hostid, "name": display_name,
            "message": "Equipamento importado/atualizado no inventário do SL Monitor. Zabbix somente leitura."}



def _mpls_pe_host(host: dict) -> bool:
    """Identifica PE do grupo MPLS sem descartar hosts quando o conector omite grupos."""
    import re
    names = [str(host.get("host") or ""), str(host.get("name") or "")]
    is_pe = any(re.search(r"(^|[^A-Z0-9])PE[0-9]+([^A-Z0-9]|$)", name.upper()) for name in names)
    raw_groups = host.get("groups")
    # Se o conector enviou os grupos, exige MPLS. Se não enviou esse campo,
    # usa o padrão PE<n> como fallback para a lista não ficar vazia.
    if not isinstance(raw_groups, list) or not raw_groups:
        return is_pe
    in_mpls = any(str(group.get("name", "") if isinstance(group, dict) else group).strip().casefold() == "mpls"
                  for group in raw_groups)
    return is_pe and in_mpls


@app.get("/api/v1/integrations/zabbix/mpls-pe-candidates", tags=["integrations"])
def zabbix_mpls_pe_candidates():
    """Lista somente hosts PE do grupo MPLS recebidos pelo conector local."""
    report = _latest_connector_report or {}
    hosts = [h for h in report.get("hosts", []) if _mpls_pe_host(h)]
    ids = [str(h.get("hostid")) for h in hosts if h.get("hostid")]
    registered = {}
    if ids and os.getenv("DATABASE_URL"):
        with connection() as conn:
            rows = conn.execute(
                "SELECT zabbix_hostid,id,display_name FROM network_devices WHERE zabbix_hostid = ANY(%s)",
                (ids,)).fetchall()
        registered = {str(row["zabbix_hostid"]): dict(row) for row in rows}
    items = []
    for host in hosts:
        interfaces = host.get("interfaces") if isinstance(host.get("interfaces"), list) else []
        ips = list(dict.fromkeys(str(i.get("ip")) for i in interfaces
                                 if i.get("ip") and i.get("ip") != "0.0.0.0"))
        hostid = str(host.get("hostid") or "")
        items.append({"hostid": hostid, "host": host.get("host"), "name": host.get("name"),
                      "status": host.get("status"), "management_ips": ips,
                      "groups": [g.get("name") if isinstance(g, dict) else str(g)
                                 for g in (host.get("groups") or [])],
                      "registered": hostid in registered,
                      "inventory": registered.get(hostid)})
    group_metadata_available = any(isinstance(h.get("groups"), list) and h.get("groups")
                                   for h in report.get("hosts", []))
    return {"items": items, "count": len(items), "group": "MPLS",
            "filter": "PE", "group_metadata_available": group_metadata_available,
            "source_connected": bool(report),
            "last_connector_seen": report.get("received_at")}


@app.post("/api/v1/integrations/zabbix/import-mpls-pe", tags=["integrations"])
def import_zabbix_mpls_pe(data: ZabbixDeviceImport):
    """Importa hosts PE/MPLS selecionados para o inventário; não altera o Zabbix."""
    db_guard = os.getenv("DATABASE_URL")
    if not db_guard:
        raise HTTPException(503, "Banco de dados não configurado.")
    report = _latest_connector_report or {}
    candidates = {str(h.get("hostid")): h for h in report.get("hosts", [])
                  if h.get("hostid") and _mpls_pe_host(h)}
    invalid = [hostid for hostid in data.hostids if hostid not in candidates]
    if invalid:
        raise HTTPException(422, "Um ou mais hosts não pertencem ao grupo MPLS ou não estão identificados como PE.")
    imported, updated = [], []
    try:
        with connection() as conn:
            for hostid in data.hostids:
                host = candidates[hostid]
                hostname = str(host.get("host") or host.get("name") or hostid)[:160]
                display_name = str(host.get("name") or host.get("host") or hostname)[:160]
                interfaces = host.get("interfaces") if isinstance(host.get("interfaces"), list) else []
                ip = next((i.get("ip") for i in interfaces
                           if i.get("ip") and i.get("ip") != "0.0.0.0"), None)
                existing = conn.execute(
                    "SELECT id FROM network_devices WHERE zabbix_hostid=%s", (hostid,)).fetchone()
                row = conn.execute("""INSERT INTO network_devices
                    (hostname,display_name,vendor,model,device_type,management_ip,zabbix_hostid,
                     monitoring_enabled,inventory_status,last_seen_at)
                    VALUES(%s,%s,'Huawei','CloudEngine S6730','SWITCH',%s,%s,true,'ACTIVE',now())
                    ON CONFLICT(zabbix_hostid) DO UPDATE SET
                      hostname=EXCLUDED.hostname,display_name=EXCLUDED.display_name,
                      vendor='Huawei',model='CloudEngine S6730',device_type='SWITCH',
                      management_ip=COALESCE(EXCLUDED.management_ip,network_devices.management_ip),
                      monitoring_enabled=true,inventory_status='ACTIVE',updated_at=now()
                    RETURNING id""", (hostname, display_name, ip, hostid)).fetchone()
                (updated if existing else imported).append({"hostid": hostid, "id": str(row["id"]),
                                                              "name": display_name})
    except Exception as exc:
        logger.exception("Falha ao importar hosts PE/MPLS")
        raise HTTPException(503, f"Falha ao gravar inventário ({type(exc).__name__}).")
    return {"ok": True, "imported": imported, "updated": updated,
            "imported_count": len(imported), "updated_count": len(updated),
            "message": "Inventário atualizado. O Zabbix permaneceu somente leitura."}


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
    """Candidatos ópticos do snapshot Zabbix, com associação a porta somente por ifIndex explícito."""
    report = _latest_connector_report or {}
    items = report.get("items", [])
    optical_words = (
        "sfp", "optical", "transceiver", "rx power", "tx power",
        "receive power", "transmit power", "laser", "wavelength", "dbm",
        "temperature", "voltage", "bias current", "tx bias", "module current",
        "supply voltage", "ddm", "digital diagnostic", "optical power",
    )
    candidates = []
    host_names = {
        str(host.get("hostid")): str(host.get("name") or host.get("host") or host.get("hostid"))
        for host in report.get("hosts", [])
    }
    device_by_host = {}
    ports_by_device = {}
    if os.getenv("DATABASE_URL"):
        with connection() as conn:
            rows = conn.execute("""SELECT id,zabbix_hostid,display_name FROM network_devices
                WHERE zabbix_hostid IS NOT NULL""").fetchall()
            device_by_host = {
                str(row["zabbix_hostid"]): {"id": str(row["id"]), "name": row["display_name"]}
                for row in rows
            }
            ports = conn.execute("""SELECT id,device_id,if_index,port_name
                FROM device_ports""").fetchall()
            for port in ports:
                ports_by_device.setdefault(str(port["device_id"]), []).append({
                    "id": str(port["id"]),
                    "if_index": int(port["if_index"]) if port["if_index"] is not None else None,
                    "port_name": port["port_name"],
                })
    for item in items:
        label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
        if not any(word in label for word in optical_words):
            continue
        host_id = str(item.get("hostid") or "")
        device = device_by_host.get(host_id)
        interface_index = _zabbix_interface_index(item)
        matched_port = None
        if device:
            device_ports = ports_by_device.get(device["id"], [])
            if interface_index is not None:
                matched_port = next((port for port in device_ports if port["if_index"] == interface_index), None)
            if matched_port is None:
                matches = [port for port in device_ports if _zabbix_item_matches_port(item, port["port_name"])]
                if len(matches) == 1:
                    matched_port = matches[0]
            if matched_port and interface_index is None:
                interface_index = matched_port["if_index"]
        direction = (
            "RX" if any(token in label for token in ("rx", "receive", "received")) else
            "TX" if any(token in label for token in ("tx", "transmit", "transmitted")) else
            "TEMPERATURA" if any(token in label for token in ("temperature", "temp")) else
            "TENSÃO" if any(token in label for token in ("voltage", "volt")) else
            "CORRENTE" if any(token in label for token in ("current", "bias")) else "OUTRO"
        )
        metric_type = (
            "RX_POWER" if direction == "RX" and any(token in label for token in ("power", "dbm", "optical")) else
            "TX_POWER" if direction == "TX" and any(token in label for token in ("power", "dbm", "optical")) else
            "TEMPERATURE" if direction == "TEMPERATURA" else
            "VOLTAGE" if direction == "TENSÃO" else
            "BIAS_CURRENT" if direction == "CORRENTE" else "OTHER"
        )
        candidates.append({
            **item,
            "zabbix_host": host_names.get(host_id, host_id),
            "inventory_device": device["name"] if device else None,
            "inventory_device_id": device["id"] if device else None,
            "zabbix_interfaceid": item.get("interfaceid") or None,
            "if_index": interface_index,
            "port_id": matched_port["id"] if matched_port else None,
            "port_name": matched_port["port_name"] if matched_port else None,
            "port_association": "MATCHED_BY_IFINDEX" if matched_port else "UNMATCHED",
            "port_hint": str(item.get("name") or item.get("key_") or ""),
            "metric_direction": direction,
            "metric_type": metric_type,
        })
    return {
        "connected": bool(report),
        "zabbix_version": report.get("zabbix_version", "unknown"),
        "last_connector_seen": report.get("received_at"),
        "items_total": len(candidates),
        "items": candidates[:5000],
        "notice": None if candidates else "Nenhum item óptico foi identificado no snapshot atual do Zabbix.",
        "association_note": "A associação automática à porta exige ifIndex reconhecido e correspondente no inventário. Itens sem índice permanecem sem associação.",
    }


def _zabbix_item_matches_port(item: dict, port_name: str | None) -> bool:
    """Match por nome literal de porta quando o item não expõe um ifIndex padrão."""
    import re
    name = str(port_name or "").strip()
    if not name:
        return False
    label = str(item.get("name") or "") + " " + str(item.get("key_") or "")
    return re.search(r"(?<![A-Za-z0-9])" + re.escape(name) + r"(?![A-Za-z0-9])", label, re.IGNORECASE) is not None


def _zabbix_interface_index(item: dict) -> int | None:
    """Extrai ifIndex somente de chaves SNMP de interface reconhecidas."""
    import re
    key = str(item.get("key_") or "")
    patterns = (
        r"net\.if\.(?:in|out|name|descr|status|speed|alias|physaddress)\[[^]]*?[.,](\d+)\]$",
        r"(?:ifInOctets|ifOutOctets|ifHCInOctets|ifHCOutOctets|ifDescr|ifName|ifAlias|ifOperStatus|ifAdminStatus|ifHighSpeed|ifSpeed|ifPhysAddress)\.(\d+)$",
    )
    for pattern in patterns:
        match = re.search(pattern, key, re.IGNORECASE)
        if match:
            try:
                value = int(match.group(1))
                return value if value > 0 else None
            except ValueError:
                return None
    return None


def _zabbix_counter_info(item: dict) -> dict | None:
    """Reconhece somente os contadores IF-MIB de octetos com largura conhecida."""
    key = str(item.get("key_") or "")
    lowered = key.lower()
    if "ifhcinoctets" in lowered:
        direction, bits = "RX", 64
    elif "ifhcoutoctets" in lowered:
        direction, bits = "TX", 64
    elif "ifinoctets" in lowered:
        direction, bits = "RX", 32
    elif "ifoutoctets" in lowered:
        direction, bits = "TX", 32
    else:
        return None
    index = _zabbix_interface_index(item)
    if index is None:
        return None
    return {"direction": direction, "counter_bits": bits, "if_index": index}


def _calculate_counter_rate(previous_value: int, current_value: int,
                            previous_at: datetime, current_at: datetime,
                            counter_bits: int) -> tuple[Decimal | None, str]:
    """Calcula bits/s usando delta de octetos; detecta rollover, reset e intervalos inválidos."""
    elapsed = Decimal(str((current_at - previous_at).total_seconds()))
    if elapsed <= 0:
        return None, "INVALID_INTERVAL"
    if elapsed > Decimal("300"):
        return None, "STALE"
    delta = current_value - previous_value
    if delta < 0:
        modulus = 1 << counter_bits
        near_end = previous_value >= (modulus * 3 // 4)
        near_start = current_value <= (modulus // 4)
        if not (near_end and near_start):
            return None, "RESET"
        delta = modulus - previous_value + current_value
    rate = (Decimal(delta) * Decimal(8)) / elapsed
    return rate.quantize(Decimal("0.000001")), "VALID"


def _discover_zabbix_switch_ports(conn, device_id: str, items: list[dict]) -> dict[int, str]:
    """Reconcilia portas a partir de itens SNMP já coletados pelo Zabbix; nunca acessa o switch."""
    import re
    grouped: dict[int, dict] = {}
    for item in items:
        idx = _zabbix_interface_index(item)
        if idx is None:
            continue
        row = grouped.setdefault(idx, {})
        key = str(item.get("key_") or "").lower()
        name = str(item.get("name") or "")
        value = str(item.get("lastvalue") or "").strip()
        label = (name + " " + key).lower()
        if any(token in key for token in ("ifname", "net.if.name")) and value:
            row["if_name"] = value[:100]
        elif any(token in key for token in ("ifdescr", "net.if.descr")) and value:
            row["if_descr"] = value[:100]
        elif any(token in key for token in ("ifalias", "net.if.alias")) and value:
            row["alias"] = value[:500]
        elif any(token in key for token in ("ifphysaddress", "physaddress")) and value:
            row["mac"] = value
        elif "ifadminstatus" in key and value:
            row["admin"] = value
        elif any(token in key for token in ("ifoperstatus", "net.if.status")) and value:
            row["oper"] = value
        elif any(token in key for token in ("ifhighspeed", "net.if.speed")) and value:
            row["speed"] = value
        if "net.if.in" in key or "ifhcinoctets" in key or "ifinoctets" in key:
            row["rx_item"] = str(item.get("itemid") or key)[:100]
        if "net.if.out" in key or "ifhcoutoctets" in key or "ifoutoctets" in key:
            row["tx_item"] = str(item.get("itemid") or key)[:100]
        # Compatibilidade com templates que trazem o nome da interface no título.
        if not row.get("if_name") and name:
            m = re.search(r"(?:interface|porta)\s+([^:]+)", name, re.IGNORECASE)
            if m:
                row["title_name"] = m.group(1).strip()[:100]

    discovered: dict[int, str] = {}
    for idx, data in grouped.items():
        port_name = data.get("if_name") or data.get("if_descr") or data.get("title_name") or f"ifIndex {idx}"
        description = data.get("alias") or data.get("if_descr") or data.get("title_name")
        def status(value, allow_dormant=False):
            v = str(value or "").strip().lower()
            return "UP" if v in ("1", "up", "1.0") else "DOWN" if v in ("2", "6", "7", "down", "6.0", "7.0") else "DORMANT" if allow_dormant and v in ("5", "dormant", "5.0") else "UNKNOWN"
        try:
            speed_raw = float(str(data.get("speed") or ""))
            speed_bps = int(speed_raw * (1_000_000 if speed_raw < 100000 else 1))
        except (TypeError, ValueError):
            speed_bps = None
        mac = data.get("mac")
        mac_clean = re.sub(r"[^0-9a-fA-F]", "", str(mac or ""))
        if len(mac_clean) != 12:
            mac = None
        else:
            mac = ":".join(mac_clean[i:i+2] for i in range(0, 12, 2))
        conn.execute("""INSERT INTO device_ports
            (device_id,if_index,port_name,description,admin_status,oper_status,speed_bps,
             mac_address,zabbix_item_rx,zabbix_item_tx)
            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON CONFLICT(device_id,if_index) DO UPDATE SET
              port_name=EXCLUDED.port_name,
              description=COALESCE(EXCLUDED.description,device_ports.description),
              admin_status=CASE WHEN EXCLUDED.admin_status='UNKNOWN' THEN device_ports.admin_status ELSE EXCLUDED.admin_status END,
              oper_status=CASE WHEN EXCLUDED.oper_status='UNKNOWN' THEN device_ports.oper_status ELSE EXCLUDED.oper_status END,
              speed_bps=COALESCE(EXCLUDED.speed_bps,device_ports.speed_bps),
              mac_address=COALESCE(EXCLUDED.mac_address,device_ports.mac_address),
              zabbix_item_rx=COALESCE(EXCLUDED.zabbix_item_rx,device_ports.zabbix_item_rx),
              zabbix_item_tx=COALESCE(EXCLUDED.zabbix_item_tx,device_ports.zabbix_item_tx)""",
            (device_id, idx, port_name, description, status(data.get("admin")),
             status(data.get("oper"), True), speed_bps, mac, data.get("rx_item"), data.get("tx_item")))
        discovered[idx] = port_name
    return discovered


def _resource_category(item: dict) -> str | None:
    label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
    if any(x in label for x in ("cpu", "processor", "system.cpu", "load average")):
        return "CPU"
    if any(x in label for x in ("memory", "memória", "memoria", "vm.memory", "swap")):
        return "MEMORY"
    if any(x in label for x in ("temperature", "temperatura", "temp sensor", "thermal")):
        return "TEMPERATURE"
    if any(x in label for x in ("uptime", "system.uptime", "sysuptime")):
        return "UPTIME"
    if any(x in label for x in ("icmpping", "ping", "icmp response", "icmppingsec")):
        return "PING"
    if any(x in label for x in ("sfp", "optical", "transceiver", "rx power", "tx power",
                                  "receive power", "transmit power", "dbm", "laser")):
        return "OPTICAL"
    if any(x in label for x in ("net.if", "interface", "ethernet", "if.in", "if.out",
                                  "incoming traffic", "outgoing traffic", "bits received", "bits sent",
                                  "ifinerrors", "ifouterrors", "ifindiscards", "ifoutdiscards", "crc",
                                  "interface errors", "interface discards")):
        return "INTERFACE"
    return None


@app.get("/api/v1/network/devices/{device_id}/resources", tags=["monitoring"])
def device_resource_overview(device_id: str, hours: int = Query(default=24, ge=1, le=720)):
    """Retorna métricas atuais do snapshot Zabbix e histórico já armazenado para um equipamento."""
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Banco de dados não configurado.")
    with connection() as conn:
        device = conn.execute("""SELECT id,hostname,display_name,vendor,model,device_type,
            management_ip::text AS management_ip,zabbix_hostid,site_id
            FROM network_devices WHERE id=%s""", (device_id,)).fetchone()
        if not device:
            raise HTTPException(404, "Equipamento não encontrado no inventário.")
        history = conn.execute("""SELECT ms.id,ms.metric_key,ms.metric_value,ms.unit,ms.observed_at,
            ms.port_id,p.if_index,p.port_name
            FROM monitoring_samples ms LEFT JOIN device_ports p ON p.id=ms.port_id
            WHERE ms.device_id=%s AND ms.observed_at >= now() - (%s * interval '1 hour')
            ORDER BY ms.observed_at DESC LIMIT 5000""", (device_id, hours)).fetchall()
        port_rows = conn.execute(
            "SELECT id,if_index,port_name FROM device_ports WHERE device_id=%s",
            (device_id,)
        ).fetchall()
    port_by_index = {int(row["if_index"]): row for row in port_rows if row.get("if_index") is not None}
    report = _latest_connector_report or {}
    hostid = str(device["zabbix_hostid"] or "")
    host = next((h for h in report.get("hosts", [])
                 if str(h.get("hostid") or "") == hostid), None)
    zabbix_interfaces = []
    for interface in (host or {}).get("interfaces", []):
        zabbix_interfaces.append({
            "ip": interface.get("ip") or interface.get("dns") or "",
            "available": interface.get("available"),
            "type": interface.get("type"),
            "interfaceid": interface.get("interfaceid"),
        })
    current = []
    for item in report.get("items", []):
        if str(item.get("hostid") or "") != hostid:
            continue
        category = _resource_category(item)
        if not category:
            continue
        interface_index = _zabbix_interface_index(item) if category in ("INTERFACE", "OPTICAL") else None
        matched_port = port_by_index.get(interface_index) if interface_index is not None else None
        if matched_port is None and category in ("INTERFACE", "OPTICAL"):
            matches = [port for port in port_rows if _zabbix_item_matches_port(item, port["port_name"])]
            if len(matches) == 1:
                matched_port = matches[0]
                if interface_index is None:
                    interface_index = matched_port.get("if_index")
        item_key = str(item.get("key_") or "")
        item_label = (str(item.get("name") or "") + " " + item_key).lower()
        direction = ("RX" if any(token in item_label for token in ("net.if.in", "ifhcin", "ifinoctets", "incoming", "received")) else
                     "TX" if any(token in item_label for token in ("net.if.out", "ifhcout", "ifoutoctets", "outgoing", "sent")) else None)
        current.append({
            "category": category,
            "name": str(item.get("name") or item.get("key_") or "Item Zabbix"),
            "key": item_key,
            "itemid": str(item.get("itemid") or ""),
            "lastvalue": item.get("lastvalue"),
            "units": str(item.get("units") or ""),
            "lastclock": item.get("lastclock"),
            "if_index": interface_index,
            "port_id": str(matched_port["id"]) if matched_port else None,
            "port_name": matched_port["port_name"] if matched_port else None,
            "direction": direction,
        })
    categories = {key: [item for item in current if item["category"] == key]
                  for key in ("CPU", "MEMORY", "TEMPERATURE", "INTERFACE", "OPTICAL", "UPTIME", "PING")}
    return {
        "device": dict(device),
        "current": categories,
        "history": [dict(row) for row in history],
        "current_items_count": len(current),
        "history_count": len(history),
        "zabbix_host": {"name": (host or {}).get("name") or (host or {}).get("host"),
                        "status": (host or {}).get("status")},
        "zabbix_interfaces": zabbix_interfaces,
        "last_connector_seen": report.get("received_at"),
        "source": "ZABBIX",
        "notice": "Somente valores recebidos do Zabbix são exibidos. Categorias sem itens ficam sem dados."
    }


@app.get("/api/v1/network/devices/{device_id}/traffic", tags=["monitoring"])
def device_interface_traffic(device_id: str, hours: int = Query(default=24, ge=1, le=720)):
    """Última taxa calculada por item SNMP IF-MIB; contadores sem delta válido não viram Mbps."""
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Banco de dados não configurado.")
    with connection() as conn:
        device = conn.execute("SELECT id,display_name FROM network_devices WHERE id=%s",
                              (device_id,)).fetchone()
        if not device:
            raise HTTPException(404, "Equipamento não encontrado no inventário.")
        rows = conn.execute("""SELECT latest.id,latest.port_id,p.port_name,latest.if_index,
            latest.zabbix_itemid,latest.direction,latest.counter_bits,
            latest.counter_value::text AS counter_value,
            CASE WHEN latest.observed_at < now()-interval '5 minutes' THEN NULL
                 ELSE latest.rate_bps END AS rate_bps,
            CASE WHEN latest.observed_at >= now()-interval '5 minutes' AND latest.rate_bps IS NOT NULL
              THEN latest.rate_bps/1000000 ELSE NULL END AS rate_mbps,
            CASE WHEN latest.observed_at < now()-interval '5 minutes' AND latest.rate_status='VALID'
                 THEN 'STALE' ELSE latest.rate_status END AS rate_status,
            latest.observed_at
          FROM (
            SELECT DISTINCT ON (zabbix_itemid) *
            FROM interface_traffic_samples
            WHERE device_id=%s AND observed_at >= now() - (%s * interval '1 hour')
            ORDER BY zabbix_itemid,observed_at DESC,id DESC
          ) latest
          LEFT JOIN device_ports p ON p.id=latest.port_id
          ORDER BY p.port_name NULLS LAST,latest.direction,latest.zabbix_itemid""",
          (device_id,hours)).fetchall()
        history = conn.execute("""SELECT t.id,t.port_id,p.port_name,t.if_index,t.direction,
            t.rate_bps,t.rate_bps/1000000 AS rate_mbps,t.observed_at
            FROM interface_traffic_samples t
            LEFT JOIN device_ports p ON p.id=t.port_id
            WHERE t.device_id=%s AND t.rate_status='VALID'
              AND t.observed_at >= now() - (%s * interval '1 hour')
            ORDER BY t.observed_at DESC LIMIT 2000""", (device_id,hours)).fetchall()
    items = [dict(row) for row in rows]
    history_items = [dict(row) for row in history]
    return {"device": dict(device), "items": items, "history": history_items,
            "count": len(items), "history_count": len(history_items), "hours": hours,
            "notice": "Mbps só aparece quando dois contadores SNMP consecutivos permitem calcular delta e intervalo válidos. Primeira leitura, reset ou coleta atrasada ficam sem taxa."}


@app.get("/api/v1/integrations/zabbix/olts", tags=["integrations"])
def zabbix_olts():
    """Hierarquia OLT/placa/PON/ONU derivada exclusivamente dos itens e regras LLD recebidos do Zabbix."""
    report = _latest_connector_report or {}
    hosts = report.get("hosts", [])
    items = report.get("items", [])
    rules = report.get("discovery_rules", [])
    brands = (("ZTE", ("zte",)), ("Huawei", ("huawei", "ma5800")),
              ("FiberHome", ("fiberhome", "an5516", "fd")),)
    result = []
    for host in hosts:
        host_id = str(host.get("hostid") or "")
        host_text = " ".join(str(v or "") for v in
            (host.get("name"), host.get("host"), host.get("description"))).lower()
        group_names = " ".join(str(g.get("name", "")) for g in
            (host.get("groups") or []) if isinstance(g, dict)).lower()
        text = host_text + " " + group_names
        brand = next((name for name, tokens in brands if any(t in text for t in tokens)), None)
        if not brand or not any(token in text for token in ("olt", "gpon", "epon", "pon")):
            continue
        host_items = [x for x in items if str(x.get("hostid") or "") == host_id]
        host_rules = [x for x in rules if str(x.get("hostid") or "") == host_id]
        pon_items, onu_items, board_items = [], [], []
        for item in host_items:
            label = (str(item.get("name") or "") + " " + str(item.get("key_") or "")).lower()
            entry = {"itemid": item.get("itemid"), "name": item.get("name"),
                     "key": item.get("key_"), "value": item.get("lastvalue"),
                     "units": item.get("units"), "lastclock": item.get("lastclock"),
                     "flags": item.get("flags"),
                     "item_discovery": item.get("itemDiscovery") or item.get("itemdiscovery")}
            if "onu" in label or "ont" in label or "cliente dedicado" in label:
                onu_items.append(entry)
            elif any(t in label for t in ("pon", "gpon", "epon")):
                pon_items.append(entry)
            elif any(t in label for t in ("placa", "board", "slot", "cpu")):
                board_items.append(entry)
        result.append({
            "hostid": host_id, "name": host.get("name") or host.get("host"),
            "host": host.get("host"), "brand": brand,
            "management_ips": [str(i.get("ip")) for i in (host.get("interfaces") or [])
                               if i.get("ip") and i.get("ip") != "0.0.0.0"],
            "discovery_rules": host_rules, "boards": board_items,
            "pon_items": pon_items, "onu_items": onu_items,
            "counts": {"discovery_rules": len(host_rules), "boards": len(board_items),
                       "pon_items": len(pon_items), "onu_items": len(onu_items)},
            "data_confirmed": bool(host_items or host_rules)
        })
    return {"olts": result, "count": len(result), "zabbix_version": report.get("zabbix_version", "unknown"),
            "last_connector_seen": report.get("received_at"), "connected": bool(report),
            "source": "zabbix-local-connector", "read_only": True,
            "note": "Os itens são apresentados conforme os nomes e valores efetivamente recebidos do Zabbix; contagens de ONUs online/offline só serão calculadas quando o item de estado estiver disponível."}


@app.post("/api/v1/connector/report", tags=["connector"])
def connector_report(payload: dict, x_connector_key: str | None = Header(default=None)):
    global _latest_connector_report
    _authorize_connector(x_connector_key)
    if not isinstance(payload.get("hosts"), list) or not payload.get("agent_version"):
        raise HTTPException(status_code=422, detail="Relatório do conector inválido.")
    received_at = datetime.now(timezone.utc)
    hosts = payload["hosts"][:5000]
    items = payload.get("items", [])[:20000]
    triggers = payload.get("triggers", []) if isinstance(payload.get("triggers"), list) else []
    events = payload.get("events", []) if isinstance(payload.get("events"), list) else []
    discovery_rules = payload.get("discovery_rules", []) if isinstance(payload.get("discovery_rules"), list) else []
    triggers = triggers[:10000]
    events = events[:5000]
    _latest_connector_report = {"agent_version": str(payload["agent_version"])[:40],
        "zabbix_version": str(payload.get("zabbix_version", "unknown"))[:40],
        "hosts": hosts, "items": items, "discovery_rules": discovery_rules[:10000], "triggers": triggers, "events": events,
        "received_at": received_at.isoformat()}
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

                # Sincroniza eventos do Zabbix por eventid/triggerid. Eventos de recuperação
                # encerram somente alarmes abertos do mesmo trigger; reenvios são idempotentes.
                trigger_by_id = {
                    str(trigger.get("triggerid")): trigger
                    for trigger in triggers if trigger.get("triggerid") is not None
                }
                trigger_device = {}
                for trigger_id, trigger in trigger_by_id.items():
                    trigger_hosts = trigger.get("hosts") if isinstance(trigger.get("hosts"), list) else []
                    mapped_devices = {
                        host_to_device[str(host.get("hostid"))]
                        for host in trigger_hosts
                        if isinstance(host, dict) and host.get("hostid") is not None
                        and str(host.get("hostid")) in host_to_device
                    }
                    if len(mapped_devices) == 1:
                        trigger_device[trigger_id] = next(iter(mapped_devices))
                severity_map = {"0": "INFO", "1": "INFO", "2": "WARNING",
                                "3": "WARNING", "4": "CRITICAL", "5": "CRITICAL"}
                ordered_events = sorted(
                    (event for event in events if isinstance(event, dict)),
                    key=lambda event: int(event.get("clock") or 0)
                )
                for event in ordered_events:
                    event_id = str(event.get("eventid") or "")
                    trigger_id = str(event.get("objectid") or "")
                    event_value = str(event.get("value") or "")
                    if not event_id or not trigger_id:
                        continue
                    try:
                        event_time = datetime.fromtimestamp(
                            int(event.get("clock") or received_at.timestamp()), tz=timezone.utc
                        )
                    except (TypeError, ValueError, OSError, OverflowError):
                        event_time = received_at
                    trigger = trigger_by_id.get(trigger_id, {})
                    title = str(trigger.get("description") or event.get("name") or
                                f"Alarme Zabbix {trigger_id}")[:240]
                    if event_value == "0":
                        conn.execute("""UPDATE network_events
                            SET event_status='RESOLVED', recovered_at=%s,
                                details=COALESCE(details,'') || %s
                            WHERE zabbix_triggerid=%s
                              AND event_status IN ('OPEN','ACKNOWLEDGED')""",
                            (event_time, f" | Recuperado pelo evento Zabbix {event_id}.", trigger_id))
                        continue
                    if event_value != "1":
                        continue
                    acknowledged = str(event.get("acknowledged") or "0") == "1"
                    event_status = "ACKNOWLEDGED" if acknowledged else "OPEN"
                    severity = severity_map.get(str(event.get("severity") or "0"), "INFO")
                    details = json.dumps({
                        "zabbix_eventid": event_id,
                        "zabbix_triggerid": trigger_id,
                        "acknowledged": acknowledged,
                        "zabbix_severity": event.get("severity"),
                        "trigger_status": trigger.get("status"),
                    }, ensure_ascii=False)
                    event_hosts = event.get("hosts") if isinstance(event.get("hosts"), list) else []
                    event_devices = {
                        host_to_device[str(host.get("hostid"))]
                        for host in event_hosts
                        if isinstance(host, dict) and host.get("hostid") is not None
                        and str(host.get("hostid")) in host_to_device
                    }
                    event_device_id = trigger_device.get(trigger_id)
                    if not event_device_id and len(event_devices) == 1:
                        event_device_id = next(iter(event_devices))
                    conn.execute("""INSERT INTO network_events
                        (zabbix_eventid,zabbix_triggerid,device_id,severity,event_status,
                         title,details,occurred_at)
                        VALUES(%s,%s,%s,%s,%s,%s,%s,%s)
                        ON CONFLICT(zabbix_eventid) DO UPDATE SET
                          zabbix_triggerid=EXCLUDED.zabbix_triggerid,
                          device_id=COALESCE(EXCLUDED.device_id,network_events.device_id),
                          severity=EXCLUDED.severity,title=EXCLUDED.title,
                          details=EXCLUDED.details,
                          event_status=CASE WHEN network_events.event_status='RESOLVED'
                            THEN 'RESOLVED' ELSE EXCLUDED.event_status END""",
                        (event_id, trigger_id, event_device_id, severity,
                         event_status, title, details, event_time))

                sample_rows = []
                # Descoberta automática de portas baseada nos itens SNMP já monitorados no Zabbix.
                port_indexes_by_device = {}
                items_by_host = {}
                for zitem in items:
                    items_by_host.setdefault(str(zitem.get("hostid") or ""), []).append(zitem)
                for zhostid, zdevice_id in host_to_device.items():
                    is_switch = conn.execute(
                        "SELECT device_type FROM network_devices WHERE id=%s", (zdevice_id,)
                    ).fetchone()
                    if is_switch and is_switch["device_type"] == "SWITCH":
                        port_indexes_by_device[zdevice_id] = _discover_zabbix_switch_ports(
                            conn, zdevice_id, items_by_host.get(zhostid, [])
                        )
                history_terms = ("sfp", "optical", "transceiver", "rx power", "tx power",
                    "receive power", "transmit power", "dbm", "ddm", "digital diagnostic", "laser",
                    "temperature", "voltage", "bias current", "cpu", "processor", "memory",
                    "memória", "memoria", "vm.memory", "swap", "net.if.in", "net.if.out",
                    "incoming traffic", "outgoing traffic", "bits received", "bits sent", "interface traffic",
                    "ifinerrors", "ifouterrors", "ifindiscards", "ifoutdiscards", "crc",
                    "interface errors", "interface discards")
                for item in items:
                    device_id = host_to_device.get(str(item.get("hostid", "")))
                    counter_info = _zabbix_counter_info(item)
                    if counter_info and device_id:
                        raw_counter = item.get("lastvalue")
                        item_id = str(item.get("itemid") or item.get("key_") or "")[:100]
                        try:
                            decimal_counter = Decimal(str(raw_counter).strip())
                            if not decimal_counter.is_finite() or decimal_counter != decimal_counter.to_integral_value():
                                continue
                            counter_value = int(decimal_counter)
                        except (TypeError, ValueError, ArithmeticError):
                            continue
                        counter_bits = int(counter_info["counter_bits"])
                        if counter_value < 0 or counter_value >= (1 << counter_bits) or not item_id:
                            continue
                        try:
                            counter_time = datetime.fromtimestamp(
                                int(item.get("lastclock") or received_at.timestamp()), tz=timezone.utc
                            )
                        except (TypeError, ValueError, OSError, OverflowError):
                            counter_time = received_at
                        port_row = conn.execute(
                            "SELECT id FROM device_ports WHERE device_id=%s AND if_index=%s",
                            (device_id, counter_info["if_index"])
                        ).fetchone()
                        previous = conn.execute("""SELECT counter_value,counter_bits,observed_at
                            FROM interface_traffic_samples
                            WHERE device_id=%s AND zabbix_itemid=%s
                            ORDER BY observed_at DESC,id DESC LIMIT 1""",
                            (device_id, item_id)).fetchone()
                        rate_bps = None
                        rate_status = "WARMUP"
                        if previous:
                            if int(previous["counter_bits"]) != counter_bits:
                                rate_status = "RESET"
                            else:
                                rate_bps, rate_status = _calculate_counter_rate(
                                    int(previous["counter_value"]), counter_value,
                                    previous["observed_at"], counter_time, counter_bits
                                )
                        conn.execute("""INSERT INTO interface_traffic_samples
                            (device_id,port_id,zabbix_itemid,if_index,direction,counter_bits,
                             counter_value,rate_bps,rate_status,observed_at)
                            VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                            ON CONFLICT(device_id,zabbix_itemid,observed_at) DO NOTHING""",
                            (device_id, str(port_row["id"]) if port_row else None, item_id,
                             counter_info["if_index"], counter_info["direction"], counter_bits,
                             counter_value, rate_bps, rate_status, counter_time))
                        # Contadores brutos são guardados na tabela exata; não converter para float.
                        continue

                    label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
                    if not any(term in label for term in history_terms):
                        continue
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
                    if device_id in port_indexes_by_device:
                        port_index = _zabbix_interface_index(item)
                        port_row = None
                        if port_index is not None:
                            port_row = conn.execute(
                                "SELECT id FROM device_ports WHERE device_id=%s AND if_index=%s",
                                (device_id, port_index)
                            ).fetchone()
                        if port_row is None:
                            candidates = conn.execute(
                                "SELECT id,port_name FROM device_ports WHERE device_id=%s",
                                (device_id,)
                            ).fetchall()
                            matches = [port for port in candidates if _zabbix_item_matches_port(item, port["port_name"])]
                            if len(matches) == 1:
                                port_row = matches[0]
                        if port_row:
                            sample_rows.append((device_id, str(item.get("key_") or item.get("name") or "zabbix_item")[:100],
                                numeric_value, str(item.get("units") or "")[:20], observed_at, port_row["id"]))
                            continue
                    sample_rows.append((device_id, str(item.get("key_") or item.get("name") or "zabbix_item")[:100],
                        numeric_value, str(item.get("units") or "")[:20], observed_at, None))
                if sample_rows:
                    # Psycopg 3 expõe executemany no Cursor, não em Connection.
                    # Mantém inserção em lote e evita descartar o histórico recebido.
                    with conn.cursor() as cursor:
                        cursor.executemany("""INSERT INTO monitoring_samples
                            (device_id, metric_key, metric_value, unit, observed_at, source, port_id)
                            VALUES (%s,%s,%s,%s,%s,'ZABBIX',%s)""", sample_rows)
        except Exception as exc:
            # O heartbeat já foi recebido; falha no histórico fica registrada para diagnóstico.
            logger.exception("Falha ao persistir amostras do Zabbix: %s", type(exc).__name__)
    return {"accepted": True, "received_at": _latest_connector_report["received_at"]}


def _backup_json_value(value, _seen=None, _depth=0):
    """Converte valores do PostgreSQL para JSON sem permitir referências circulares."""
    if _seen is None:
        _seen = set()
    if value is None or isinstance(value, (str, int, float, bool)):
        return value
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, (Decimal, UUID)):
        return str(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return {"__type__": "bytea_base64", "value": base64.b64encode(bytes(value)).decode("ascii")}
    if _depth > 40:
        return "[MAX_DEPTH_REACHED]"
    if isinstance(value, (dict, list, tuple)):
        marker = id(value)
        if marker in _seen:
            return "[CIRCULAR_REFERENCE]"
        _seen.add(marker)
        try:
            if isinstance(value, dict):
                return {str(k): _backup_json_value(v, _seen, _depth + 1) for k, v in value.items()}
            return [_backup_json_value(v, _seen, _depth + 1) for v in value]
        finally:
            _seen.remove(marker)
    # Tipos especiais do driver ou extensões são preservados como texto,
    # em vez de provocar falha na exportação inteira.
    return str(value)



def _ensure_backup_history(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS public.sl_monitor_backup_history (
            id BIGSERIAL PRIMARY KEY,
            filename TEXT NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            archive_data BYTEA NOT NULL,
            archive_size BIGINT NOT NULL,
            checksum_sha256 TEXT NOT NULL,
            tables_count INTEGER NOT NULL,
            total_rows BIGINT NOT NULL
        )
    """)


def _backup_has_active_admin(backup_tables: dict) -> bool:
    users_backup = backup_tables.get("app_users")
    return bool(users_backup and any(
        row.get("role") == "admin" and row.get("active") is True
        for row in users_backup.get("rows", [])
    ))


def _read_backup_archive(contents: bytes):
    if len(contents) > 500 * 1024 * 1024:
        raise HTTPException(413, "Arquivo maior que o limite de 500 MB.")
    try:
        with zipfile.ZipFile(io.BytesIO(contents), "r") as archive:
            bad = archive.testzip()
            if bad:
                raise ValueError("Falha de integridade no ZIP.")
            if "sl-monitor-backup.json" not in archive.namelist():
                raise ValueError("O ZIP não contém sl-monitor-backup.json.")
            raw = archive.read("sl-monitor-backup.json")
        payload = json.loads(raw.decode("utf-8"))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(422, f"Arquivo ZIP inválido ou corrompido ({type(exc).__name__}).")
    if not isinstance(payload, dict) or payload.get("format") != "sl-monitor-manual-backup" or payload.get("format_version") != 1:
        raise HTTPException(422, "Formato de backup não reconhecido ou versão incompatível.")
    tables = payload.get("tables")
    if not isinstance(tables, list) or not tables:
        raise HTTPException(422, "O backup não contém uma lista válida de tabelas.")
    names = []
    for table in tables:
        if not isinstance(table, dict) or not isinstance(table.get("name"), str):
            raise HTTPException(422, "Estrutura de tabela inválida no backup.")
        if table["name"] in names:
            raise HTTPException(422, "O backup contém nomes de tabela duplicados.")
        names.append(table["name"])
        if not isinstance(table.get("columns"), list) or not isinstance(table.get("rows"), list):
            raise HTTPException(422, f"Estrutura incompleta na tabela {table['name']}.")
        expected_columns = {col.get("name") for col in table["columns"] if isinstance(col, dict)}
        for row in table["rows"]:
            if not isinstance(row, dict) or set(row.keys()) != expected_columns:
                raise HTTPException(422, f"Registros ou colunas inconsistentes na tabela {table['name']}.")
    return payload


@app.get("/api/v1/admin/backup/history", tags=["backup"])
def list_manual_backups():
    with connection() as conn:
        _ensure_backup_history(conn)
        rows = conn.execute("""
            SELECT id, filename, created_at, archive_size, checksum_sha256,
                   tables_count, total_rows
            FROM public.sl_monitor_backup_history ORDER BY created_at DESC LIMIT 100
        """).fetchall()
    return {"items": [dict(row) for row in rows], "count": len(rows)}


@app.get("/api/v1/admin/backup/history/{backup_id}/download", tags=["backup"])
def download_historical_backup(backup_id: int):
    with connection() as conn:
        _ensure_backup_history(conn)
        row = conn.execute("""
            SELECT filename, archive_data FROM public.sl_monitor_backup_history WHERE id=%s
        """, (backup_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Backup não encontrado no histórico.")
    return StreamingResponse(io.BytesIO(bytes(row["archive_data"])), media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{row["filename"]}"', "Cache-Control": "no-store"})


@app.post("/api/v1/admin/backup/validate", tags=["backup"])
def validate_manual_backup(file: UploadFile = File(...)):
    payload = _read_backup_archive(file.file.read())
    return {
        "valid": True,
        "format_version": payload["format_version"],
        "created_at": payload.get("created_at"),
        "environment": payload.get("environment"),
        "tables_count": len(payload["tables"]),
        "total_rows": sum(len(table["rows"]) for table in payload["tables"]),
        "tables": [{"name": table["name"], "rows": len(table["rows"])} for table in payload["tables"]],
        "message": "Arquivo ZIP íntegro e estrutura do backup reconhecida. A compatibilidade com o banco será verificada antes da restauração."
    }


@app.post("/api/v1/admin/backup/restore", tags=["backup"])
def restore_manual_backup(
    file: UploadFile = File(...),
    confirm: bool = Form(default=False),
):
    if not confirm:
        raise HTTPException(400, "Confirme explicitamente a substituição dos dados atuais.")
    payload = _read_backup_archive(file.file.read())
    backup_tables = {table["name"]: table for table in payload["tables"]}
    if not _backup_has_active_admin(backup_tables):
        raise HTTPException(422, "Backup rejeitado: precisa conter pelo menos um administrador ativo para evitar bloqueio de acesso.")
    try:
        with connection() as conn:
            _ensure_backup_history(conn)
            current_rows = conn.execute("""
                SELECT table_name FROM information_schema.tables
                WHERE table_schema='public' AND table_type='BASE TABLE'
                  AND table_name <> 'sl_monitor_backup_history'
                ORDER BY table_name
            """).fetchall()
            current_names = {row["table_name"] for row in current_rows}
            if current_names != set(backup_tables):
                missing = sorted(current_names - set(backup_tables))
                extra = sorted(set(backup_tables) - current_names)
                raise HTTPException(422, detail={"message": "O backup não corresponde ao esquema atual. Restauração cancelada.", "missing_tables": missing, "unknown_tables": extra})
            column_metadata = {}
            for table_name in sorted(current_names):
                cols = conn.execute("""
                    SELECT column_name, data_type, udt_name
                    FROM information_schema.columns
                    WHERE table_schema='public' AND table_name=%s
                    ORDER BY ordinal_position
                """, (table_name,)).fetchall()
                current_cols = {col["column_name"]: col for col in cols}
                saved_cols = {col["name"]: col for col in backup_tables[table_name]["columns"]}
                if set(current_cols) != set(saved_cols):
                    raise HTTPException(422, f"Colunas incompatíveis na tabela {table_name}. Restauração cancelada.")
                column_metadata[table_name] = current_cols

            # Restaurar primeiro as tabelas-pai e depois as tabelas-filhas,
            # respeitando as dependências de chaves estrangeiras do PostgreSQL.
            fk_rows = conn.execute("""
                SELECT child.relname AS child_table, parent.relname AS parent_table
                FROM pg_constraint fk
                JOIN pg_class child ON child.oid = fk.conrelid
                JOIN pg_namespace child_ns ON child_ns.oid = child.relnamespace
                JOIN pg_class parent ON parent.oid = fk.confrelid
                JOIN pg_namespace parent_ns ON parent_ns.oid = parent.relnamespace
                WHERE fk.contype = 'f'
                  AND child_ns.nspname = 'public'
                  AND parent_ns.nspname = 'public'
            """).fetchall()
            parents = {name: set() for name in current_names}
            children = {name: set() for name in current_names}
            for fk in fk_rows:
                child, parent = fk["child_table"], fk["parent_table"]
                if child in current_names and parent in current_names and child != parent:
                    parents[child].add(parent)
                    children[parent].add(child)
            ready = sorted(name for name in current_names if not parents[name])
            restore_order = []
            while ready:
                name = ready.pop(0)
                restore_order.append(name)
                for child in sorted(children[name]):
                    parents[child].discard(name)
                    if not parents[child] and child not in restore_order and child not in ready:
                        ready.append(child)
                ready.sort()
            if len(restore_order) != len(current_names):
                cyclic = sorted(name for name in current_names if name not in restore_order)
                raise HTTPException(422, detail={"message": "Existem dependências circulares entre tabelas. Restauração cancelada com segurança.", "tables": cyclic})

            truncate = sql.SQL("TRUNCATE TABLE {} RESTART IDENTITY CASCADE").format(
                sql.SQL(", ").join(sql.SQL("{}.{}").format(sql.Identifier("public"), sql.Identifier(name))
                                   for name in sorted(current_names))
            )
            conn.execute(truncate)
            restored_rows = 0
            for table_name in restore_order:
                table = backup_tables[table_name]
                cols = column_metadata[table_name]
                for row in table["rows"]:
                    names = list(row.keys())
                    expressions = []
                    values = []
                    for name in names:
                        col = cols[name]
                        value = row[name]
                        if col["data_type"] == "bytea" and isinstance(value, str):
                            expressions.append(sql.SQL("decode(%s, 'base64')"))
                            values.append(value)
                        elif col["data_type"] == "USER-DEFINED" and col["udt_name"] in ("geometry", "geography") and isinstance(value, str):
                            fn = "ST_GeomFromEWKT" if col["udt_name"] == "geometry" else "ST_GeogFromText"
                            expressions.append(sql.SQL("{}(%s)").format(sql.SQL(fn)))
                            values.append(value)
                        elif col["data_type"] in ("json", "jsonb") and value is not None:
                            expressions.append(sql.Placeholder())
                            values.append(Jsonb(value))
                        else:
                            expressions.append(sql.Placeholder())
                            values.append(value)
                    statement = sql.SQL("INSERT INTO {}.{} ({}) VALUES ({})").format(
                        sql.Identifier("public"), sql.Identifier(table_name),
                        sql.SQL(", ").join(sql.Identifier(name) for name in names),
                        sql.SQL(", ").join(expressions)
                    )
                    conn.execute(statement, values)
                    restored_rows += 1
        return {"ok": True, "restored_tables": len(backup_tables), "restored_rows": restored_rows,
                "created_at": payload.get("created_at"),
                "message": "Restauração concluída. Os dados atuais foram substituídos pelos dados do backup."}
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Falha ao restaurar backup manual")
        raise HTTPException(500, f"Não foi possível restaurar o backup ({type(exc).__name__}).")


@app.get("/api/v1/admin/backup", tags=["backup"])
def download_manual_backup():
    """Gera e registra uma cópia lógica de todas as tabelas públicas do SL Monitor."""
    if not os.getenv("DATABASE_URL"):
        raise HTTPException(503, "Banco de dados não configurado.")
    try:
        tables = []
        with connection() as conn:
            _ensure_backup_history(conn)
            table_rows = conn.execute("""
                SELECT table_name FROM information_schema.tables
                WHERE table_schema='public' AND table_type='BASE TABLE'
                  AND table_name <> 'sl_monitor_backup_history'
                ORDER BY table_name
            """).fetchall()
            for table_row in table_rows:
                table_name = table_row["table_name"]
                columns = conn.execute("""
                    SELECT column_name, data_type, udt_name, ordinal_position
                    FROM information_schema.columns
                    WHERE table_schema='public' AND table_name=%s
                    ORDER BY ordinal_position
                """, (table_name,)).fetchall()
                select_parts = []
                for column in columns:
                    name, data_type = column["column_name"], column["data_type"]
                    ident = sql.Identifier(name)
                    if data_type == "USER-DEFINED" and column["udt_name"] in ("geometry", "geography"):
                        expression = sql.SQL("ST_AsEWKT({})").format(ident)
                    elif data_type == "bytea":
                        expression = sql.SQL("encode({}, 'base64')").format(ident)
                    else:
                        expression = ident
                    select_parts.append(sql.SQL("{} AS {}").format(expression, ident))
                statement = sql.SQL("SELECT {} FROM {}.{}").format(
                    sql.SQL(", ").join(select_parts), sql.Identifier("public"), sql.Identifier(table_name))
                rows = conn.execute(statement).fetchall()
                tables.append({
                    "name": table_name,
                    "columns": [{"name": col["column_name"], "data_type": col["data_type"],
                                 "database_type": col["udt_name"]} for col in columns],
                    "row_count": len(rows),
                    "rows": [_backup_json_value(dict(row)) for row in rows],
                })
        created_at = datetime.now(timezone.utc)
        payload = {
            "format": "sl-monitor-manual-backup", "format_version": 1,
            "created_at": created_at.isoformat(), "environment": "development",
            "database_schema": "public", "tables_count": len(tables),
            "total_rows": sum(table["row_count"] for table in tables), "tables": tables,
        }
        raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"), default=_backup_json_value).encode("utf-8")
        memory_file = io.BytesIO()
        with zipfile.ZipFile(memory_file, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("sl-monitor-backup.json", raw)
            archive.writestr("LEIA-ME.txt",
                "Backup lógico manual do SL Monitor.\\n"
                "Contém os registros de todas as tabelas do schema public e metadados das colunas.\\n"
                "Guarde este ZIP em local seguro. Ele pode conter informações internas da rede.\\n")
        archive_bytes = memory_file.getvalue()
        filename = "sl-monitor-backup-" + created_at.strftime("%Y%m%d-%H%M%S") + ".zip"
        checksum = __import__("hashlib").sha256(archive_bytes).hexdigest()
        with connection() as conn:
            _ensure_backup_history(conn)
            conn.execute("""
                INSERT INTO public.sl_monitor_backup_history
                    (filename, archive_data, archive_size, checksum_sha256, tables_count, total_rows)
                VALUES (%s,%s,%s,%s,%s,%s)
            """, (filename, archive_bytes, len(archive_bytes), checksum, len(tables), payload["total_rows"]))
        return StreamingResponse(io.BytesIO(archive_bytes), media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="{filename}"',
                     "Cache-Control": "no-store", "X-Backup-Id": checksum})
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Falha ao gerar backup manual")
        raise HTTPException(500, f"Não foi possível gerar o backup ({type(exc).__name__}).")
