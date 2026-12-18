"""SL Rádio API: wireless inventory, links, documentation and telemetry history."""
from __future__ import annotations
import ipaddress
import logging
import ipaddress
from decimal import Decimal
from datetime import date, datetime
from typing import Literal
from uuid import UUID
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from psycopg.types.json import Jsonb
from app.db import connection

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/radio", tags=["SL Rádio"])

class SiteIn(BaseModel):
    code: str = Field(min_length=1,max_length=50)
    name: str = Field(min_length=1,max_length=160)
    address: str | None = None
    latitude: float | None = Field(default=None,ge=-90,le=90)
    longitude: float | None = Field(default=None,ge=-180,le=180)
    tower_height_m: float | None = Field(default=None,ge=0,le=500)
    notes: str | None = None
    status: Literal["ACTIVE","MAINTENANCE","INACTIVE"] = "ACTIVE"

class DeviceIn(BaseModel):
    site_id: UUID | None = None
    code: str = Field(min_length=1,max_length=60)
    name: str = Field(min_length=1,max_length=160)
    vendor: Literal["MIMOSA","CAMBIUM","UBIQUITI"]
    model: str = Field(min_length=1,max_length=100)
    family: str | None = Field(default=None,max_length=60)
    variant: str | None = Field(default=None,max_length=100)
    management_protocol: Literal["SNMP","SSH","HTTP_API","HTTPS_API","LOCAL_AGENT","MANUAL"] | None = None
    role: Literal["PTP","AP","SM","CPE"] = "PTP"
    management_ip: str | None = None
    mac_address: str | None = None
    serial_number: str | None = None
    firmware: str | None = None
    latitude: float | None = Field(default=None,ge=-90,le=90)
    longitude: float | None = Field(default=None,ge=-180,le=180)
    antenna_height_m: float | None = Field(default=None,ge=0,le=500)
    azimuth_deg: float | None = Field(default=None,ge=0,le=360)
    frequency_mhz: float | None = Field(default=None,gt=0)
    channel_width_mhz: float | None = Field(default=None,gt=0)
    polarization: str | None = None
    notes: str | None = None

    @field_validator("management_ip")
    @classmethod
    def valid_ip(cls,v):
        if v:
            try: ipaddress.ip_address(v)
            except ValueError: raise ValueError("IP de gerenciamento inválido.")
        return v

class LinkIn(BaseModel):
    code: str = Field(min_length=1,max_length=60)
    name: str = Field(min_length=1,max_length=180)
    technology: Literal["PTP","PTMP"]
    device_a_id: UUID
    device_b_id: UUID | None = None
    ap_device_id: UUID | None = None
    distance_km: float | None = Field(default=None,ge=0)
    capacity_mbps: float | None = Field(default=None,gt=0)
    frequency_mhz: float | None = Field(default=None,gt=0)
    channel_width_mhz: float | None = Field(default=None,gt=0)
    notes: str | None = None

class DocumentIn(BaseModel):
    site_id: UUID | None = None
    device_id: UUID | None = None
    link_id: UUID | None = None
    document_type: str = Field(min_length=1,max_length=50)
    title: str = Field(min_length=1,max_length=180)
    reference: str | None = None
    notes: str | None = None

class RadioConfigDraftIn(BaseModel):
    device_id: UUID
    title: str = Field(min_length=1,max_length=140)
    settings: dict = Field(default_factory=dict)
    notes: str | None = None

    @field_validator("settings")
    @classmethod
    def reject_secrets(cls, value):
        forbidden = {"password","passwd","secret","token","community","private_key","api_key"}
        def walk(obj):
            if isinstance(obj, dict):
                for key, item in obj.items():
                    if str(key).lower() in forbidden:
                        raise ValueError("Não armazene senhas, tokens ou comunidades SNMP no perfil.")
                    walk(item)
            elif isinstance(obj, list):
                for item in obj: walk(item)
        walk(value)
        return value

class IntegrationIn(BaseModel):
    vendor: Literal["MIMOSA","CAMBIUM","UBIQUITI"]
    integration_type: Literal["MIMOSA_LOCAL_REST","CNMAESTRO_OAUTH2","UBIQUITI_LOCAL_READONLY"]
    name: str = Field(min_length=1,max_length=120)
    base_url: str | None = None
    client_id: str | None = None
    enabled: bool = False

def _clean(value):
    if isinstance(value,(UUID,Decimal,ipaddress.IPv4Address,ipaddress.IPv6Address)):
        return str(value)
    if isinstance(value,(datetime,date)):
        return value.isoformat()
    if isinstance(value,dict):
        return {k:_clean(v) for k,v in value.items()}
    if isinstance(value,(list,tuple)):
        return [_clean(v) for v in value]
    return value

def _rows(query,params=()):
    with connection() as conn:
        return [_clean(dict(r)) for r in conn.execute(query,params).fetchall()]

def _one(query,params=()):
    with connection() as conn:
        row=conn.execute(query,params).fetchone()
        return _clean(dict(row)) if row else None

def _json(row):
    return _clean(row)

@router.get("/dashboard")
def dashboard():
    counts=_one("""SELECT
      (SELECT count(*) FROM radio_sites) sites,
      (SELECT count(*) FROM radio_devices) devices,
      (SELECT count(*) FROM radio_links) links,
      (SELECT count(*) FROM radio_links WHERE status='ONLINE') online_links,
      (SELECT count(*) FROM radio_links WHERE status='DEGRADED') degraded_links,
      (SELECT count(*) FROM radio_links WHERE status='OFFLINE') offline_links,
      (SELECT count(*) FROM radio_alarms WHERE status IN ('OPEN','ACKNOWLEDGED')) active_alarms,
      (SELECT count(*) FROM radio_integrations WHERE status='CONNECTED') connected_integrations""")
    return {k:int(v) for k,v in counts.items()}

@router.get("/sites")
def sites():
    return {"items":_rows("SELECT * FROM radio_sites ORDER BY code")}

@router.post("/sites")
def create_site(data:SiteIn):
    try:
        row=_one("""INSERT INTO radio_sites(code,name,address,latitude,longitude,tower_height_m,notes,status)
        VALUES(%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
        (data.code.strip(),data.name.strip(),data.address,data.latitude,data.longitude,data.tower_height_m,data.notes,data.status))
        return row
    except Exception as exc:
        logger.exception("SL Radio site create failed")
        raise HTTPException(409,"Não foi possível cadastrar o site. Verifique se o código já existe.")

@router.get("/devices")
def devices(vendor:str|None=None, search:str|None=None):
    query="""SELECT d.*,s.code AS site_code,s.name AS site_name FROM radio_devices d
    LEFT JOIN radio_sites s ON s.id=d.site_id WHERE (%s IS NULL OR d.vendor=%s)
    AND (%s IS NULL OR concat_ws(' ',d.code,d.name,d.model,d.management_ip::text,d.mac_address) ILIKE %s)
    ORDER BY d.code"""
    term=f"%{search.strip()}%" if search and search.strip() else None
    return {"items":_rows(query,(vendor,vendor,term,term))}

@router.post("/devices")
def create_device(data:DeviceIn):
    try:
        row=_one("""INSERT INTO radio_devices(site_id,code,name,vendor,model,family,variant,management_protocol,role,management_ip,mac_address,
        serial_number,firmware,latitude,longitude,antenna_height_m,azimuth_deg,frequency_mhz,channel_width_mhz,polarization,notes)
        VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
        (data.site_id,data.code.strip(),data.name.strip(),data.vendor,data.model.strip(),data.family,data.variant,data.management_protocol,data.role,data.management_ip,
         data.mac_address,data.serial_number,data.firmware,data.latitude,data.longitude,data.antenna_height_m,
         data.azimuth_deg,data.frequency_mhz,data.channel_width_mhz,data.polarization,data.notes))
        return _json(row)
    except Exception as exc:
        logger.exception("SL Radio device create failed")
        raise HTTPException(409,"Não foi possível cadastrar o rádio. Confira o código, IP e site informado.")

@router.patch("/devices/{device_id}")
def update_device(device_id:UUID,data:dict):
    allowed={"site_id","name","model","family","variant","management_protocol","role","management_ip","mac_address","serial_number","firmware","latitude","longitude","antenna_height_m","azimuth_deg","frequency_mhz","channel_width_mhz","polarization","notes"}
    patch={k:v for k,v in data.items() if k in allowed}
    if not patch: raise HTTPException(400,"Nenhum campo permitido para atualização.")
    if "management_ip" in patch and patch["management_ip"]:
        try: ipaddress.ip_address(patch["management_ip"])
        except ValueError: raise HTTPException(422,"IP de gerenciamento inválido.")
    cols=list(patch)
    assignments=", ".join(f"{k}=%s" for k in cols)
    row=_one(f"UPDATE radio_devices SET {assignments},updated_at=now() WHERE id=%s RETURNING *",tuple(patch[k] for k in cols)+(device_id,))
    if not row: raise HTTPException(404,"Rádio não encontrado.")
    return _json(row)

@router.delete("/devices/{device_id}")
def delete_device(device_id:UUID):
    with connection() as conn:
        cur=conn.execute("DELETE FROM radio_devices WHERE id=%s",(device_id,))
        if cur.rowcount==0: raise HTTPException(404,"Rádio não encontrado.")
    return {"ok":True}

@router.get("/links")
def links():
    return {"items":_rows("""SELECT l.*,a.code AS endpoint_a_code,a.name AS endpoint_a_name,
    b.code AS endpoint_b_code,b.name AS endpoint_b_name,ap.code AS ap_code
    FROM radio_links l JOIN radio_devices a ON a.id=l.device_a_id
    LEFT JOIN radio_devices b ON b.id=l.device_b_id LEFT JOIN radio_devices ap ON ap.id=l.ap_device_id
    ORDER BY l.code""")}

@router.post("/links")
def create_link(data:LinkIn):
    if data.technology=="PTP" and not data.device_b_id: raise HTTPException(422,"Enlace PTP exige rádio na ponta B.")
    if data.technology=="PTMP" and not data.ap_device_id: raise HTTPException(422,"Enlace PTMP exige AP associado.")
    row=_one("""INSERT INTO radio_links(code,name,technology,device_a_id,device_b_id,ap_device_id,distance_km,
    capacity_mbps,frequency_mhz,channel_width_mhz,notes) VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
    (data.code.strip(),data.name.strip(),data.technology,data.device_a_id,data.device_b_id,data.ap_device_id,
     data.distance_km,data.capacity_mbps,data.frequency_mhz,data.channel_width_mhz,data.notes))
    return _json(row)

@router.get("/alarms")
def alarms(status:str="OPEN"):
    return {"items":_rows("""SELECT a.*,d.code AS device_code,l.code AS link_code FROM radio_alarms a
    LEFT JOIN radio_devices d ON d.id=a.device_id LEFT JOIN radio_links l ON l.id=a.link_id
    WHERE (%s='ALL' OR a.status=%s) ORDER BY a.opened_at DESC LIMIT 500""",(status,status))}

@router.post("/alarms/{alarm_id}/acknowledge")
def acknowledge_alarm(alarm_id:UUID):
    row=_one("UPDATE radio_alarms SET status='ACKNOWLEDGED',updated_at=now() WHERE id=%s AND status='OPEN' RETURNING *",(alarm_id,))
    if not row: raise HTTPException(404,"Alarme aberto não encontrado.")
    return _json(row)

@router.get("/telemetry")
def telemetry(device_id:UUID|None=None,limit:int=Query(default=200,ge=1,le=1000)):
    return {"items":_rows("""SELECT * FROM radio_samples WHERE (%s::uuid IS NULL OR device_id=%s)
    ORDER BY observed_at DESC LIMIT %s""",(device_id,device_id,limit))}

@router.get("/documents")
def documents():
    return {"items":_rows("SELECT * FROM radio_documents ORDER BY created_at DESC")}

@router.post("/documents")
def create_document(data:DocumentIn):
    if sum(x is not None for x in (data.site_id,data.device_id,data.link_id))!=1:
        raise HTTPException(422,"Vincule o documento a um único site, rádio ou enlace.")
    row=_one("""INSERT INTO radio_documents(site_id,device_id,link_id,document_type,title,reference,notes)
    VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING *""",(data.site_id,data.device_id,data.link_id,data.document_type,data.title,data.reference,data.notes))
    return _json(row)

@router.get("/config-drafts")
def config_drafts(device_id:UUID|None=None):
    return {"items":_rows("""SELECT c.*,d.code AS device_code,d.name AS device_name,d.vendor,d.model,d.family,d.variant
    FROM radio_config_drafts c JOIN radio_devices d ON d.id=c.device_id
    WHERE (%s::uuid IS NULL OR c.device_id=%s) ORDER BY c.created_at DESC""",(device_id,device_id))}

@router.post("/config-drafts")
def create_config_draft(data:RadioConfigDraftIn):
    device=_one("SELECT id FROM radio_devices WHERE id=%s",(data.device_id,))
    if not device: raise HTTPException(404,"Rádio não encontrado.")
    row=_one("""INSERT INTO radio_config_drafts(device_id,title,settings,notes,status)
    VALUES(%s,%s,%s,%s,'DRAFT') RETURNING *""",
    (data.device_id,data.title.strip(),Jsonb(data.settings),data.notes))
    return _json(row)

@router.get("/integrations")
def integrations():
    return {"items":_rows("""SELECT id,vendor,integration_type,name,base_url,client_id,enabled,status,last_sync_at,last_error
    FROM radio_integrations ORDER BY vendor,name""")}

@router.post("/integrations")
def create_integration(data:IntegrationIn):
    # Secrets are intentionally not accepted or persisted by this endpoint.
    if data.base_url and not data.base_url.lower().startswith("https://"):
        raise HTTPException(422,"A URL da integração deve usar HTTPS.")
    row=_one("""INSERT INTO radio_integrations(vendor,integration_type,name,base_url,client_id,enabled,status)
    VALUES(%s,%s,%s,%s,%s,%s,'NOT_CONFIGURED') RETURNING id,vendor,integration_type,name,base_url,client_id,enabled,status,last_sync_at,last_error""",
    (data.vendor,data.integration_type,data.name,data.base_url,data.client_id,data.enabled))
    return _json(row)

@router.post("/integrations/{integration_id}/test")
def test_integration(integration_id:UUID):
    item=_one("SELECT id,vendor,integration_type,name,base_url,enabled,status FROM radio_integrations WHERE id=%s",(integration_id,))
    if not item: raise HTTPException(404,"Integração não encontrada.")
    # A live test is deliberately blocked until a credential is configured in the server secret store.
    return {"ok":False,"status":"NOT_CONFIGURED","message":"Cadastro salvo. Configure a credencial no armazenamento seguro do backend antes do teste real. Nenhuma senha é aceita ou exibida pela interface."}
