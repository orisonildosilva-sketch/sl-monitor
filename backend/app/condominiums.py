"""Native SL Condomínios CRM API for SL Monitor."""
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field
from typing import Literal
from app.db import connection, database_configured

router = APIRouter(prefix="/api/v1/condominiums", tags=["SL Condomínios"])

class CondominiumIn(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    document: str | None = Field(default=None, max_length=30)
    manager_name: str | None = Field(default=None, max_length=140)
    manager_phone: str | None = Field(default=None, max_length=40)
    manager_email: str | None = Field(default=None, max_length=180)
    address: str | None = None
    neighborhood: str | None = Field(default=None, max_length=120)
    city: str = Field(default="Guarulhos", min_length=2, max_length=100)
    state: str = Field(default="SP", min_length=2, max_length=2)
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    units_count: int | None = Field(default=None, ge=0)
    stage: Literal["LEAD","CONTACTED","MEETING","PROPOSAL","NEGOTIATION","CUSTOMER","LOST"] = "LEAD"
    interest: Literal["INTERNET","DEDICATED","CCTV","WIFI","FTTH","MULTIPLE","OTHER"] = "INTERNET"
    monthly_value: float | None = Field(default=None, ge=0)
    notes: str | None = None
    assigned_to: str | None = Field(default=None, max_length=100)


def guard():
    if not database_configured():
        raise HTTPException(503, "Banco do SL Monitor não está configurado.")


def payload(row):
    return dict(row)

@router.get("")
def list_condominiums(q: str | None = Query(default=None, max_length=120), stage: str | None = None,
                      limit: int = Query(default=500, ge=1, le=1000)):
    guard()
    query = """SELECT c.*, (SELECT count(*)::int FROM sl_condominium_activities a WHERE a.condominium_id=c.id) AS activities_count
               FROM sl_condominiums c WHERE 1=1"""
    args = []
    if q:
        query += " AND (c.name ILIKE %s OR COALESCE(c.manager_name,'') ILIKE %s OR COALESCE(c.manager_phone,'') ILIKE %s OR COALESCE(c.neighborhood,'') ILIKE %s)"
        args.extend([f"%{q}%"]*4)
    if stage:
        if stage not in ("LEAD","CONTACTED","MEETING","PROPOSAL","NEGOTIATION","CUSTOMER","LOST"):
            raise HTTPException(422, "Etapa inválida.")
        query += " AND c.stage=%s"; args.append(stage)
    query += " ORDER BY c.updated_at DESC LIMIT %s"; args.append(limit)
    with connection() as conn:
        rows = conn.execute(query, args).fetchall()
        totals = conn.execute("""SELECT count(*)::int AS total,
          count(*) FILTER(WHERE stage='LEAD')::int AS leads,
          count(*) FILTER(WHERE stage='PROPOSAL')::int AS proposals,
          count(*) FILTER(WHERE stage='CUSTOMER')::int AS customers
          FROM sl_condominiums""").fetchone()
    return {"items":[payload(x) for x in rows], "totals":dict(totals)}

@router.post("", status_code=201)
def create_condominium(data: CondominiumIn, request: Request):
    guard(); user = getattr(request.state, "auth_user", {})
    with connection() as conn:
        row = conn.execute("""INSERT INTO sl_condominiums
          (name,document,manager_name,manager_phone,manager_email,address,neighborhood,city,state,latitude,longitude,units_count,stage,interest,monthly_value,notes,assigned_to)
          VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
          (data.name.strip(),data.document,data.manager_name,data.manager_phone,data.manager_email,data.address,data.neighborhood,data.city,data.state.upper(),data.latitude,data.longitude,data.units_count,data.stage,data.interest,data.monthly_value,data.notes,data.assigned_to)).fetchone()
        conn.execute("INSERT INTO sl_condominium_activities(condominium_id,activity_type,description,created_by) VALUES(%s,'NOTE','Cadastro criado no SL Monitor',%s)",(row["id"],user.get("username","SL Monitor")))
    return payload(row)

@router.put("/{condominium_id}")
def update_condominium(condominium_id: int, data: CondominiumIn, request: Request):
    guard(); user = getattr(request.state, "auth_user", {})
    with connection() as conn:
        old = conn.execute("SELECT stage FROM sl_condominiums WHERE id=%s FOR UPDATE",(condominium_id,)).fetchone()
        if not old: raise HTTPException(404,"Condomínio não encontrado.")
        row = conn.execute("""UPDATE sl_condominiums SET name=%s,document=%s,manager_name=%s,manager_phone=%s,manager_email=%s,address=%s,neighborhood=%s,city=%s,state=%s,latitude=%s,longitude=%s,units_count=%s,stage=%s,interest=%s,monthly_value=%s,notes=%s,assigned_to=%s,updated_at=now() WHERE id=%s RETURNING *""",
          (data.name.strip(),data.document,data.manager_name,data.manager_phone,data.manager_email,data.address,data.neighborhood,data.city,data.state.upper(),data.latitude,data.longitude,data.units_count,data.stage,data.interest,data.monthly_value,data.notes,data.assigned_to,condominium_id)).fetchone()
        if old["stage"] != data.stage:
            conn.execute("INSERT INTO sl_condominium_activities(condominium_id,activity_type,description,created_by) VALUES(%s,'STAGE_CHANGE',%s,%s)",(condominium_id,f"Etapa alterada: {old['stage']} → {data.stage}",user.get("username","SL Monitor")))
    return payload(row)

@router.get("/{condominium_id}/activities")
def list_activities(condominium_id: int):
    guard()
    with connection() as conn:
        if not conn.execute("SELECT 1 FROM sl_condominiums WHERE id=%s",(condominium_id,)).fetchone(): raise HTTPException(404,"Condomínio não encontrado.")
        rows=conn.execute("SELECT * FROM sl_condominium_activities WHERE condominium_id=%s ORDER BY created_at DESC LIMIT 200",(condominium_id,)).fetchall()
    return {"items":[payload(x) for x in rows]}

@router.post("/{condominium_id}/activities",status_code=201)
def add_activity(condominium_id: int, data: dict, request: Request):
    guard(); description=str(data.get("description","")).strip(); kind=data.get("activity_type","NOTE")
    if not description or len(description)>4000: raise HTTPException(422,"Informe uma descrição de até 4.000 caracteres.")
    if kind not in ("NOTE","CALL","MEETING","EMAIL","WHATSAPP"): raise HTTPException(422,"Tipo de atividade inválido.")
    user=getattr(request.state,"auth_user",{})
    with connection() as conn:
        row=conn.execute("INSERT INTO sl_condominium_activities(condominium_id,activity_type,description,created_by) SELECT id,%s,%s,%s FROM sl_condominiums WHERE id=%s RETURNING *",(kind,description,user.get("username","SL Monitor"),condominium_id)).fetchone()
        if not row: raise HTTPException(404,"Condomínio não encontrado.")
        conn.execute("UPDATE sl_condominiums SET updated_at=now() WHERE id=%s",(condominium_id,))
    return payload(row)


# Integração segura com o Sem Limite Disparador. A chave fica somente no backend.
import os
import httpx
from fastapi import Header

def disparador_config():
    base = os.getenv("DISPARADOR_API_URL", "").strip().rstrip("/")
    key = os.getenv("SL_CONDOMINIOS_API_KEY", "").strip()
    if not base or not key:
        raise HTTPException(503, "Integração WhatsApp ainda não configurada no ambiente DEV.")
    return base, key

def disparador_request(method: str, path: str, body: dict | None = None):
    base, key = disparador_config()
    try:
        response = httpx.request(
            method, f"{base}/api/internal/sl-condominios{path}",
            headers={"x-sl-condominios-api-key": key},
            json=body, timeout=15.0
        )
    except httpx.HTTPError:
        raise HTTPException(502, "Não foi possível comunicar com o Disparador WhatsApp.")
    try:
        data = response.json()
    except ValueError:
        data = {"detail": "Resposta inválida do Disparador."}
    if response.status_code >= 400:
        detail = data.get("error") or data.get("detail") or "Falha na integração WhatsApp."
        raise HTTPException(response.status_code if response.status_code < 500 else 502, detail)
    return data

@router.get("/whatsapp/health")
def whatsapp_health():
    return disparador_request("GET", "/health")

@router.get("/whatsapp/accounts")
def whatsapp_accounts():
    return disparador_request("GET", "/accounts")

@router.get("/whatsapp/conversations")
def whatsapp_conversations(limit: int = Query(default=100, ge=1, le=200)):
    return disparador_request("GET", f"/conversations?limit={limit}")

@router.post("/whatsapp/conversations", status_code=201)
def whatsapp_create_conversation(data: dict):
    return disparador_request("POST", "/conversations", data)

@router.get("/whatsapp/conversations/{conversation_id}")
def whatsapp_get_conversation(conversation_id: str):
    return disparador_request("GET", f"/conversations/{conversation_id}")

@router.post("/whatsapp/conversations/{conversation_id}/messages", status_code=201)
def whatsapp_send_message(conversation_id: str, data: dict):
    return disparador_request("POST", f"/conversations/{conversation_id}/messages", data)
