"""Backbone engineering inventory, fiber plant and point-to-point documentation."""
import io, json, zipfile
from xml.sax.saxutils import escape
from fastapi import APIRouter, HTTPException, UploadFile, File, Request
from pydantic import BaseModel, Field
from typing import Any, Literal
from datetime import datetime, timezone
from app.db import connection, database_configured
from psycopg.types.json import Jsonb

router = APIRouter(prefix="/api/v1/network/engineering", tags=["network-engineering"])

ASSET_TYPES = {"POP", "OLT", "CTO", "SPLITTER", "FIBER_CABLE", "PTP_LINK", "RADIO", "CUSTOMER", "MANHOLE", "MPLS_DEVICE", "DIO", "CEO", "SUB", "OTHER"}

class AssetIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    asset_type: str
    geometry: dict[str, Any]
    properties: dict[str, Any] = Field(default_factory=dict)

class DocumentIn(BaseModel):
    document_type: Literal["PTP", "BACKBONE", "GENERAL"]
    title: str = Field(min_length=1, max_length=180)
    asset_id: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)

class RackDocumentationIn(BaseModel):
    title: str = Field(min_length=1, max_length=180)
    site: str = Field(default="", max_length=180)
    rack_code: str = Field(default="", max_length=60)
    rack_units: int = Field(default=42, ge=6, le=60)
    notes: str = Field(default="", max_length=4000)
    equipment: list[dict[str, Any]] = Field(default_factory=list)
    connections: list[dict[str, Any]] = Field(default_factory=list)


@router.get("/racks")
def list_rack_documentation():
    guard()
    with connection() as conn:
        rows = conn.execute("""
            SELECT id,title,data,created_at,updated_at
            FROM network_engineering_documents
            WHERE document_type='GENERAL' AND data->>'kind'='RACK_DOCUMENTATION'
            ORDER BY title
        """).fetchall()
    return {"items":[dict(row) for row in rows]}


@router.post("/racks", status_code=201)
def create_rack_documentation(data: RackDocumentationIn):
    guard()
    payload = data.model_dump()
    payload["kind"] = "RACK_DOCUMENTATION"
    try:
        with connection() as conn:
            row = conn.execute("""
                INSERT INTO network_engineering_documents(document_type,title,data)
                VALUES('GENERAL',%s,%s::jsonb)
                RETURNING id,title,data,created_at,updated_at
            """,(data.title.strip(),json.dumps(payload))).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível criar a documentação do rack. ({type(exc).__name__})")


@router.put("/racks/{rack_id}")
def update_rack_documentation(rack_id: str, data: RackDocumentationIn):
    guard()
    payload = data.model_dump()
    payload["kind"] = "RACK_DOCUMENTATION"
    with connection() as conn:
        row = conn.execute("""
            UPDATE network_engineering_documents
            SET title=%s,data=%s::jsonb,updated_at=now()
            WHERE id=%s AND document_type='GENERAL' AND data->>'kind'='RACK_DOCUMENTATION'
            RETURNING id,title,data,created_at,updated_at
        """,(data.title.strip(),json.dumps(payload),rack_id)).fetchone()
    if not row:
        raise HTTPException(404,"Documentação de rack não encontrada.")
    return dict(row)


@router.delete("/racks/{rack_id}")
def delete_rack_documentation(rack_id: str):
    guard()
    with connection() as conn:
        row = conn.execute("""
            DELETE FROM network_engineering_documents
            WHERE id=%s AND document_type='GENERAL' AND data->>'kind'='RACK_DOCUMENTATION'
            RETURNING id,title
        """,(rack_id,)).fetchone()
    if not row:
        raise HTTPException(404,"Documentação de rack não encontrada.")
    return {"deleted":True,"item":dict(row)}


def guard():
    if not database_configured():
        raise HTTPException(503, "Banco não configurado.")


@router.post("/reference/google-earth")
async def load_google_earth_reference(file: UploadFile = File(...)):
    """Lê somente linhas KML/KMZ para referência visual; não grava no banco."""
    import io, zipfile
    import xml.etree.ElementTree as ET

    uploaded = await file.read()
    if not uploaded or len(uploaded) > 30 * 1024 * 1024:
        raise HTTPException(413, "Arquivo vazio ou maior que 30 MB.")
    filename = (file.filename or "").lower()
    try:
        if filename.endswith(".kmz"):
            with zipfile.ZipFile(io.BytesIO(uploaded)) as archive:
                entries = [x for x in archive.infolist() if not x.is_dir()]
                if sum(x.file_size for x in entries) > 80 * 1024 * 1024:
                    raise ValueError("Arquivo descompactado excede o limite.")
                kmls = [x for x in entries if x.filename.lower().endswith(".kml")]
                if not kmls:
                    raise ValueError("KMZ sem arquivo KML.")
                raw = archive.read(kmls[0])
        elif filename.endswith(".kml"):
            raw = uploaded
        else:
            raise HTTPException(415, "Envie um arquivo .kml ou .kmz.")
        root = ET.fromstring(raw)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "KML/KMZ inválido ou corrompido.")

    def local(tag):
        return tag.rsplit("}", 1)[-1]

    def direct_text(node, key):
        for child in list(node):
            if local(child.tag) == key:
                return "".join(child.itertext()).strip()
        return ""

    lines = []
    def walk(node, folder_path=""):
        for child in list(node):
            tag = local(child.tag)
            if tag == "Folder":
                folder = direct_text(child, "name") or "Sem pasta"
                walk(child, folder_path + "/" + folder)
            elif tag == "Placemark":
                name = direct_text(child, "name") or "Traçado sem nome"
                for element in child.iter():
                    if local(element.tag) != "LineString":
                        continue
                    raw_coords = next((x.text or "" for x in element.iter()
                                       if local(x.tag) == "coordinates"), "")
                    points = []
                    for token in raw_coords.replace("\n", " ").split():
                        parts = token.split(",")
                        if len(parts) < 2:
                            continue
                        try:
                            lon, lat = float(parts[0]), float(parts[1])
                        except ValueError:
                            continue
                        if -180 <= lon <= 180 and -90 <= lat <= 90:
                            points.append([lon, lat])
                    if len(points) >= 2:
                        lines.append({
                            "name": name,
                            "folder": folder_path or "/",
                            "coordinates": points
                        })
            elif tag not in ("Style", "StyleMap", "Schema"):
                walk(child, folder_path)

    walk(root)
    if not lines:
        raise HTTPException(422, "O arquivo não contém linhas válidas.")
    return {"filename": file.filename, "lines_count": len(lines), "items": lines}

@router.get("/assets")
def list_assets():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT id,code,name,asset_type,properties,site_id,device_id,
            fiber_inventory_cable_id,fiber_route_cable_id,splice_box_id,splitter_id,
            backbone_link_id,optical_link_id,fttx_inventory_id,
            ST_AsGeoJSON(geom)::json AS geometry, created_at, updated_at
            FROM network_map_assets ORDER BY name""").fetchall()
    return {"items": [dict(row) for row in rows]}

class FttxInventoryCreate(BaseModel):
    code: str = Field(min_length=2, max_length=100)
    name: str = Field(min_length=1, max_length=180)
    asset_type: Literal["CTO", "CUSTOMER", "MANHOLE"]
    status: Literal["PLANNED", "ACTIVE", "MAINTENANCE", "INACTIVE"] = "PLANNED"
    capacity_ports: int | None = Field(default=None, gt=0, le=4096)
    address: str | None = Field(default=None, max_length=500)
    service_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=4000)
    properties: dict = Field(default_factory=dict)
    map_asset_id: str | None = None


class FttxInventoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=180)
    status: Literal["PLANNED", "ACTIVE", "MAINTENANCE", "INACTIVE"] | None = None
    capacity_ports: int | None = Field(default=None, gt=0, le=4096)
    address: str | None = Field(default=None, max_length=500)
    service_reference: str | None = Field(default=None, max_length=100)
    notes: str | None = Field(default=None, max_length=4000)
    properties: dict | None = None


@router.get("/fttx-inventory")
def list_fttx_inventory(asset_type: Literal["CTO", "CUSTOMER", "MANHOLE"] | None = None):
    guard()
    with connection() as conn:
        if asset_type:
            rows = conn.execute("""SELECT id,code,name,asset_type,status,capacity_ports,address,
                service_reference,notes,created_at,updated_at FROM fttx_inventory
                WHERE asset_type=%s ORDER BY name""", (asset_type,)).fetchall()
        else:
            rows = conn.execute("""SELECT id,code,name,asset_type,status,capacity_ports,address,
                service_reference,notes,created_at,updated_at FROM fttx_inventory ORDER BY name""").fetchall()
    return {"items": [{**dict(row), "id": str(row["id"])} for row in rows], "count": len(rows)}


@router.post("/fttx-inventory", status_code=201)
def create_fttx_inventory(data: FttxInventoryCreate):
    guard()
    if not data.code.strip() or not data.name.strip():
        raise HTTPException(422, "Código e nome são obrigatórios.")
    with connection() as conn:
        if data.map_asset_id:
            asset = conn.execute("""SELECT id,asset_type,fttx_inventory_id
                FROM network_map_assets WHERE id=%s FOR UPDATE""", (data.map_asset_id,)).fetchone()
            if not asset:
                raise HTTPException(404, "Elemento geográfico não encontrado.")
            if asset["asset_type"] != data.asset_type:
                raise HTTPException(422, "O tipo do cadastro FTTx deve ser igual ao elemento geográfico.")
            if asset["fttx_inventory_id"]:
                raise HTTPException(409, "Este elemento já possui cadastro FTTx vinculado.")
        try:
            row = conn.execute("""INSERT INTO fttx_inventory
                (code,name,asset_type,status,capacity_ports,address,service_reference,notes,properties)
                VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)
                RETURNING id,code,name,asset_type,status,capacity_ports,address,service_reference,notes,created_at""",
                (data.code.strip(),data.name.strip(),data.asset_type,data.status,data.capacity_ports,
                 data.address,data.service_reference,data.notes,Jsonb(data.properties))).fetchone()
            if data.map_asset_id:
                conn.execute("""UPDATE network_map_assets SET fttx_inventory_id=%s,updated_at=now()
                    WHERE id=%s""", (row["id"],data.map_asset_id))
        except Exception as exc:
            if "unique" in str(exc).lower():
                raise HTTPException(409, "Já existe um cadastro FTTx com esse código.")
            raise
    return {**dict(row), "id": str(row["id"])}


@router.patch("/fttx-inventory/{inventory_id}")
def update_fttx_inventory(inventory_id: str, data: FttxInventoryUpdate):
    guard()
    if not data.model_fields_set:
        raise HTTPException(422, "Informe ao menos um campo para atualizar.")
    allowed_fields = {"name","status","capacity_ports","address","service_reference","notes","properties"}
    updates, values = [], []
    for field in data.model_fields_set:
        if field in allowed_fields:
            updates.append(f"{field}=%s")
            value = getattr(data,field)
            if field in ("name","status") and value is None:
                raise HTTPException(422, f"O campo {field} não pode ficar vazio.")
            values.append(Jsonb(value or {}) if field == "properties" else value)
    updates.append("updated_at=now()")
    values.append(inventory_id)
    with connection() as conn:
        row = conn.execute(f"""UPDATE fttx_inventory SET {', '.join(updates)}
            WHERE id=%s RETURNING id,code,name,asset_type,status,capacity_ports,address,
            service_reference,notes,created_at,updated_at""", values).fetchone()
    if not row:
        raise HTTPException(404, "Cadastro FTTx não encontrado.")
    return {**dict(row), "id": str(row["id"])}


class AssetEntityLinkIn(BaseModel):
    entity_type: Literal[
        "SITE", "DEVICE", "FIBER_INVENTORY_CABLE", "FIBER_ROUTE_CABLE",
        "SPLICE_BOX", "SPLITTER", "BACKBONE_LINK", "OPTICAL_LINK", "FTTX_INVENTORY"
    ]
    entity_id: str = Field(min_length=1, max_length=80)


@router.get("/inventory/reconciliation")
def inventory_reconciliation():
    """Lista ativos de mapa sem vínculo operacional e candidatos para conciliação explícita."""
    guard()
    with connection() as conn:
        assets = conn.execute("""SELECT id,code,name,asset_type,site_id,device_id,
            fiber_inventory_cable_id,fiber_route_cable_id,splice_box_id,splitter_id,
            backbone_link_id,optical_link_id,fttx_inventory_id
            FROM network_map_assets ORDER BY asset_type,name LIMIT 1000""").fetchall()
        sites = conn.execute("SELECT id,code,name FROM sites ORDER BY name").fetchall()
        devices = conn.execute("SELECT id,hostname AS code,display_name AS name,device_type FROM network_devices ORDER BY display_name").fetchall()
        inventory_cables = conn.execute("SELECT id,code,name FROM fiber_inventory_cables ORDER BY name").fetchall()
        route_cables = conn.execute("SELECT id,code,name FROM fiber_cables ORDER BY name").fetchall()
        splice_boxes = conn.execute("SELECT id,code,name FROM fiber_splice_boxes ORDER BY name").fetchall()
        splitters = conn.execute("SELECT id,code,name FROM fiber_splitter_inventory ORDER BY name").fetchall()
        backbone_links = conn.execute("SELECT id,code,name FROM backbone_links ORDER BY name").fetchall()
        optical_links = conn.execute("SELECT id,code,name FROM fiber_optical_links ORDER BY name").fetchall()
        fttx_rows = conn.execute("SELECT id,code,name,asset_type FROM fttx_inventory ORDER BY name").fetchall()
    candidate_map = {
        "POP": [("SITE", sites)],
        "OLT": [("DEVICE", [d for d in devices if d["device_type"] == "OLT"])],
        "RADIO": [("DEVICE", [d for d in devices if d["device_type"] == "RADIO"])],
        "MPLS_DEVICE": [("DEVICE", [d for d in devices if d["device_type"] in ("ROUTER","SWITCH")])],
        "OTHER": [("DEVICE", [d for d in devices if d["device_type"] == "OTHER"])],
        "FIBER_CABLE": [("FIBER_INVENTORY_CABLE", inventory_cables), ("FIBER_ROUTE_CABLE", route_cables)],
        "CEO": [("SPLICE_BOX", splice_boxes)],
        "SUB": [("SPLICE_BOX", splice_boxes)],
        "DIO": [("SPLICE_BOX", splice_boxes)],
        "SPLITTER": [("SPLITTER", splitters)],
        "PTP_LINK": [("BACKBONE_LINK", backbone_links), ("OPTICAL_LINK", optical_links)],
        "CTO": [("FTTX_INVENTORY", [x for x in fttx_rows if x["asset_type"] == "CTO"])],
        "CUSTOMER": [("FTTX_INVENTORY", [x for x in fttx_rows if x["asset_type"] == "CUSTOMER"])],
        "MANHOLE": [("FTTX_INVENTORY", [x for x in fttx_rows if x["asset_type"] == "MANHOLE"])],
    }
    pending = []
    linked_count = 0
    for row in assets:
        item = dict(row)
        fields = {
            "POP": ("site_id",),
            "OLT": ("device_id",), "RADIO": ("device_id",),
            "MPLS_DEVICE": ("device_id",), "OTHER": ("device_id",),
            "FIBER_CABLE": ("fiber_inventory_cable_id", "fiber_route_cable_id"),
            "CEO": ("splice_box_id",), "SUB": ("splice_box_id",), "DIO": ("splice_box_id",),
            "SPLITTER": ("splitter_id",),
            "PTP_LINK": ("backbone_link_id", "optical_link_id"),
            "CTO": ("fttx_inventory_id",), "CUSTOMER": ("fttx_inventory_id",),
            "MANHOLE": ("fttx_inventory_id",),
        }.get(item["asset_type"], ())
        if any(item.get(field) for field in fields):
            linked_count += 1
            continue
        candidates = []
        for entity_type, records in candidate_map.get(item["asset_type"], []):
            for record in records[:200]:
                candidates.append({"entity_type": entity_type, "id": str(record["id"]),
                                   "code": record["code"], "name": record["name"]})
        pending.append({"id": str(item["id"]), "code": item["code"], "name": item["name"],
                        "asset_type": item["asset_type"], "candidates": candidates})
    return {"summary": {"map_assets": len(assets), "linked_assets": linked_count,
                        "pending_assets": len(pending)},
            "items": pending,
            "notice": "Vínculos automáticos são feitos somente por código/ID exato. Demais associações precisam ser escolhidas explicitamente; nenhum ativo é unido por semelhança de nome."}


@router.post("/assets/{asset_id}/link")
def link_map_asset(asset_id: str, data: AssetEntityLinkIn):
    """Cria vínculo 1:1 entre um elemento geográfico e seu registro operacional."""
    guard()
    link_definitions = {
        "SITE": ("site_id", "sites"),
        "DEVICE": ("device_id", "network_devices"),
        "FIBER_INVENTORY_CABLE": ("fiber_inventory_cable_id", "fiber_inventory_cables"),
        "FIBER_ROUTE_CABLE": ("fiber_route_cable_id", "fiber_cables"),
        "SPLICE_BOX": ("splice_box_id", "fiber_splice_boxes"),
        "SPLITTER": ("splitter_id", "fiber_splitter_inventory"),
        "BACKBONE_LINK": ("backbone_link_id", "backbone_links"),
        "OPTICAL_LINK": ("optical_link_id", "fiber_optical_links"),
        "FTTX_INVENTORY": ("fttx_inventory_id", "fttx_inventory"),
    }
    field, table = link_definitions[data.entity_type]
    with connection() as conn:
        asset = conn.execute("SELECT id,code,name,asset_type," + field +
                             " FROM network_map_assets WHERE id=%s FOR UPDATE", (asset_id,)).fetchone()
        if not asset:
            raise HTTPException(404, "Ativo geográfico não encontrado.")
        allowed = {
            "SITE": {"POP"},
            "DEVICE": {"OLT","RADIO","MPLS_DEVICE","OTHER"},
            "FIBER_INVENTORY_CABLE": {"FIBER_CABLE"},
            "FIBER_ROUTE_CABLE": {"FIBER_CABLE"},
            "SPLICE_BOX": {"CEO","SUB","DIO"},
            "SPLITTER": {"SPLITTER"},
            "BACKBONE_LINK": {"PTP_LINK"},
            "OPTICAL_LINK": {"PTP_LINK"},
            "FTTX_INVENTORY": {"CTO","CUSTOMER","MANHOLE"},
        }
        if asset["asset_type"] not in allowed[data.entity_type]:
            raise HTTPException(422, "Tipo de ativo incompatível com o cadastro operacional escolhido.")
        entity = conn.execute(f"SELECT id,code,name" +
                              (",device_type" if data.entity_type == "DEVICE" else
                               ",asset_type" if data.entity_type == "FTTX_INVENTORY" else "") +
                              f" FROM {table} WHERE id=%s", (data.entity_id,)).fetchone()
        if not entity:
            raise HTTPException(404, "Registro operacional escolhido não encontrado.")
        if data.entity_type == "FTTX_INVENTORY" and entity["asset_type"] != asset["asset_type"]:
            raise HTTPException(422, "O tipo do cadastro FTTx não corresponde ao elemento geográfico.")
        if data.entity_type == "DEVICE":
            device_types = {
                "OLT": {"OLT"}, "RADIO": {"RADIO"},
                "MPLS_DEVICE": {"ROUTER","SWITCH"}, "OTHER": {"OTHER"},
            }
            if entity["device_type"] not in device_types.get(asset["asset_type"], set()):
                raise HTTPException(422, "O tipo do equipamento não corresponde ao tipo do ativo geográfico.")
        current = asset[field]
        if current and str(current) != str(entity["id"]):
            raise HTTPException(409, "Este ativo já está vinculado a outro registro. Desfaça o vínculo atual antes de trocar.")
        try:
            row = conn.execute(f"""UPDATE network_map_assets SET {field}=%s,updated_at=now()
                WHERE id=%s RETURNING id,code,name,asset_type,{field}""",
                (entity["id"], asset_id)).fetchone()
            if data.entity_type == "OPTICAL_LINK":
                existing = conn.execute("SELECT asset_id FROM fiber_optical_links WHERE id=%s FOR UPDATE",
                                        (entity["id"],)).fetchone()
                if existing["asset_id"] and str(existing["asset_id"]) != str(asset_id):
                    raise HTTPException(409, "O enlace óptico já está vinculado a outro elemento geográfico.")
                conn.execute("UPDATE fiber_optical_links SET asset_id=%s,updated_at=now() WHERE id=%s",
                             (asset_id, entity["id"]))
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(409, f"Não foi possível concluir o vínculo 1:1. ({type(exc).__name__})")
    return {"linked": True, "asset": {**dict(row), "id": str(row["id"])},
            "entity": {**dict(entity), "id": str(entity["id"])}, "entity_type": data.entity_type}


class AssetUpdate(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    properties: dict | None = None

@router.patch("/assets/{asset_id}")
def update_asset(asset_id: str, data: AssetUpdate, request: Request):
    guard()
    user = getattr(request.state, "auth_user", {}) or {}
    username = user.get("username") or "usuário autenticado"
    with connection() as conn:
        try:
            before = conn.execute("""SELECT id,code,name,properties FROM network_map_assets
                WHERE id=%s FOR UPDATE""", (asset_id,)).fetchone()
            if not before:
                raise HTTPException(404, "Elemento do mapa não encontrado.")
            merged_properties = dict(before["properties"] or {})
            if data.properties is not None:
                merged_properties.update(data.properties)
            changes = {}
            for key, old_value, new_value in (
                ("code", before["code"], data.code.strip()),
                ("name", before["name"], data.name.strip()),
                ("properties", before["properties"] or {}, merged_properties),
            ):
                if old_value != new_value:
                    changes[key] = {"old": old_value, "new": new_value}
            row = conn.execute("""UPDATE network_map_assets
                SET code=%s, name=%s, properties=%s::jsonb, updated_at=now()
                WHERE id=%s
                RETURNING id,code,name,asset_type,properties,
                    ST_AsGeoJSON(geom)::json AS geometry,created_at,updated_at""",
                (data.code.strip(), data.name.strip(), json.dumps(merged_properties), asset_id)).fetchone()
            if changes:
                conn.execute("""INSERT INTO network_asset_history(asset_id,username,action,changes)
                    VALUES(%s,%s,'UPDATE',%s::jsonb)""",
                    (asset_id, username, json.dumps(changes)))
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(409, f"Não foi possível atualizar o elemento. Confira se o código já está em uso. ({type(exc).__name__})")
    return dict(row)





@router.post("/assets/{asset_id}/attachments", status_code=201)
async def upload_asset_attachment(asset_id: str, file: UploadFile = File(...), request: Request = None):
    guard()
    allowed = {"application/pdf","image/jpeg","image/png","image/webp"}
    content_type = (file.content_type or "").lower()
    if content_type not in allowed:
        raise HTTPException(415, "Formato não permitido. Envie PDF, JPG, PNG ou WEBP.")
    payload = await file.read(10 * 1024 * 1024 + 1)
    if not payload or len(payload) > 10 * 1024 * 1024:
        raise HTTPException(413, "O arquivo deve ter até 10 MB.")
    filename = (file.filename or "anexo").replace("\\", "_").replace("/", "_")[:180]
    username = ((getattr(request.state, "auth_user", {}) or {}).get("username") or "usuário autenticado")
    with connection() as conn:
        exists = conn.execute("SELECT id FROM network_map_assets WHERE id=%s", (asset_id,)).fetchone()
        if not exists:
            raise HTTPException(404, "Ativo não encontrado.")
        row = conn.execute("""INSERT INTO network_asset_attachments
            (asset_id,filename,content_type,file_size,content,uploaded_by)
            VALUES(%s,%s,%s,%s,%s,%s)
            RETURNING id,asset_id,filename,content_type,file_size,uploaded_by,created_at""",
            (asset_id, filename, content_type, len(payload), payload, username)).fetchone()
    return dict(row)


@router.get("/assets/{asset_id}/attachments")
def list_asset_attachments(asset_id: str):
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT id,asset_id,filename,content_type,file_size,uploaded_by,created_at
            FROM network_asset_attachments WHERE asset_id=%s ORDER BY created_at DESC""", (asset_id,)).fetchall()
    return {"items": [dict(row) for row in rows]}


@router.get("/attachments/{attachment_id}/download")
def download_asset_attachment(attachment_id: str):
    guard()
    with connection() as conn:
        row = conn.execute("""SELECT filename,content_type,content
            FROM network_asset_attachments WHERE id=%s""", (attachment_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Anexo não encontrado.")
    from fastapi.responses import Response
    safe_name = row["filename"].replace('"', "")
    return Response(content=bytes(row["content"]), media_type=row["content_type"],
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"',
                 "X-Content-Type-Options":"nosniff"})


@router.get("/assets/{asset_id}/history")
def list_asset_history(asset_id: str):
    guard()
    with connection() as conn:
        exists = conn.execute("SELECT id FROM network_map_assets WHERE id=%s", (asset_id,)).fetchone()
        if not exists:
            raise HTTPException(404, "Elemento do mapa não encontrado.")
        rows = conn.execute("""SELECT id,username,action,changes,created_at
            FROM network_asset_history WHERE asset_id=%s
            ORDER BY created_at DESC LIMIT 200""", (asset_id,)).fetchall()
    return {"items": [dict(row) for row in rows]}

class AssetGeometryUpdate(BaseModel):
    geometry: dict[str, Any]

@router.put("/assets/{asset_id}/geometry")
def update_asset_geometry(asset_id: str, data: AssetGeometryUpdate):
    guard()
    geometry = data.geometry
    if geometry.get("type") != "LineString":
        raise HTTPException(422, "A geometria editável precisa ser uma linha (LineString).")
    coordinates = geometry.get("coordinates")
    if not isinstance(coordinates, list) or len(coordinates) < 2:
        raise HTTPException(422, "O traçado precisa ter pelo menos dois vértices.")
    try:
        for point in coordinates:
            if not isinstance(point, (list, tuple)) or len(point) < 2:
                raise ValueError("invalid coordinate")
            lon, lat = float(point[0]), float(point[1])
            if not (-180 <= lon <= 180 and -90 <= lat <= 90):
                raise ValueError("out of range")
    except (TypeError, ValueError, IndexError):
        raise HTTPException(422, "Coordenadas inválidas no traçado.")
    with connection() as conn:
        row = conn.execute("SELECT id,asset_type FROM network_map_assets WHERE id=%s", (asset_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Elemento não encontrado.")
        if row["asset_type"] not in {"FIBER_CABLE", "PTP_LINK"}:
            raise HTTPException(422, "A edição de geometria está disponível somente para cabos e enlaces lineares.")
        updated = conn.execute("""
            UPDATE network_map_assets
            SET geom=ST_SetSRID(ST_GeomFromGeoJSON(%s),4326), updated_at=now()
            WHERE id=%s
            RETURNING id,code,name,asset_type,properties,
              ST_AsGeoJSON(geom)::json AS geometry,created_at,updated_at
        """, (json.dumps(geometry), asset_id)).fetchone()
    return dict(updated)

class FiberRuptureIn(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    description: str = Field(default="Rompimento registrado em campo.", max_length=500)
    affected_fibers: str | None = Field(default=None, max_length=120)

@router.post("/assets/{asset_id}/ruptures")
def register_fiber_rupture(asset_id: str, data: FiberRuptureIn):
    guard()
    with connection() as conn:
        row = conn.execute("""
            SELECT id, code, name, asset_type, properties
            FROM network_map_assets WHERE id=%s
        """, (asset_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Fibra não encontrada.")
        if row["asset_type"] != "FIBER_CABLE":
            raise HTTPException(422, "O registro de rompimento está disponível somente para cabos de fibra.")
        properties = row.get("properties") or {}
        if not isinstance(properties, dict):
            properties = {}
        ruptures = properties.get("ruptures", [])
        if not isinstance(ruptures, list):
            ruptures = []
        rupture = {
            "latitude": data.latitude,
            "longitude": data.longitude,
            "description": data.description.strip(),
            "affected_fibers": data.affected_fibers,
            "status": "OPEN",
            "reported_at": datetime.now(timezone.utc).isoformat()
        }
        ruptures.append(rupture)
        properties.update({"ruptures": ruptures, "operational_status": "BROKEN"})
        updated = conn.execute("""
            UPDATE network_map_assets SET properties=%s::jsonb, updated_at=now()
            WHERE id=%s
            RETURNING id,code,name,asset_type,properties,updated_at
        """, (json.dumps(properties), asset_id)).fetchone()
    return dict(updated)

@router.delete("/assets/{asset_id}")
def delete_fiber_asset(asset_id: str):
    guard()
    with connection() as conn:
        row = conn.execute("SELECT id, asset_type FROM network_map_assets WHERE id=%s", (asset_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Elemento não encontrado.")
        if row["asset_type"] not in {"FIBER_CABLE", "PTP_LINK"}:
            raise HTTPException(422, "Esta opção remove somente cabos de fibra e enlaces PTP.")
        conn.execute("DELETE FROM network_map_assets WHERE id=%s", (asset_id,))
    return {"deleted": True, "id": asset_id, "asset_type": row["asset_type"]}

@router.post("/assets", status_code=201)
def create_asset(data: AssetIn):
    guard()
    if data.asset_type not in ASSET_TYPES:
        raise HTTPException(422, "Tipo de elemento não permitido.")
    geom_type = data.geometry.get("type")
    allowed = {"Point"} if data.asset_type in {"POP","OLT","CTO","SPLITTER","CUSTOMER","MANHOLE","MPLS_DEVICE","DIO","CEO","SUB","RADIO","OTHER"} else {"LineString"}
    if geom_type not in allowed:
        raise HTTPException(422, "Este elemento exige uma geometria " + ("de ponto." if "Point" in allowed else "de linha."))
    try:
        with connection() as conn:
            row = conn.execute("""INSERT INTO network_map_assets(code,name,asset_type,geom,properties)
                VALUES(%s,%s,%s,ST_SetSRID(ST_GeomFromGeoJSON(%s),4326),%s::jsonb)
                RETURNING id,code,name,asset_type,properties,ST_AsGeoJSON(geom)::json AS geometry""",
                (data.code, data.name, data.asset_type, json.dumps(data.geometry), json.dumps(data.properties))).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível salvar o elemento. Confira código duplicado e geometria. ({type(exc).__name__})")

@router.get("/documents")
def list_documents(document_type: str | None = None):
    guard()
    with connection() as conn:
        if document_type:
            rows = conn.execute("""SELECT id,document_type,title,asset_id,data,created_at,updated_at
                FROM network_engineering_documents WHERE document_type=%s ORDER BY updated_at DESC""",
                (document_type,)).fetchall()
        else:
            rows = conn.execute("""SELECT id,document_type,title,asset_id,data,created_at,updated_at
                FROM network_engineering_documents ORDER BY updated_at DESC""").fetchall()
    return {"items": [dict(row) for row in rows]}

@router.post("/documents", status_code=201)
def create_document(data: DocumentIn):
    guard()
    try:
        with connection() as conn:
            row = conn.execute("""INSERT INTO network_engineering_documents(document_type,title,asset_id,data)
                VALUES(%s,%s,%s,%s::jsonb)
                RETURNING id,document_type,title,asset_id,data,created_at,updated_at""",
                (data.document_type, data.title, data.asset_id, json.dumps(data.data))).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível salvar a documentação. ({type(exc).__name__})")




class CEOPlanIn(BaseModel):
    asset_id: str
    title: str = Field(min_length=1, max_length=180)
    data: dict[str, Any] = Field(default_factory=dict)

@router.put("/documents/{document_id}")
def update_document(document_id: str, data: DocumentIn):
    guard()
    try:
        with connection() as conn:
            row = conn.execute("""UPDATE network_engineering_documents
                SET document_type=%s,title=%s,asset_id=%s,data=%s::jsonb,updated_at=now()
                WHERE id=%s AND data->>'kind'='DIO_INVENTORY'
                RETURNING id,document_type,title,asset_id,data,created_at,updated_at""",
                (data.document_type,data.title,data.asset_id,json.dumps(data.data),document_id)).fetchone()
        if not row:
            raise HTTPException(404, "Inventário de DIO não encontrado.")
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível atualizar o inventário do DIO. ({type(exc).__name__})")



@router.put("/documents/{document_id}/manage")
def manage_document_update(document_id: str, data: DocumentIn):
    guard()
    if data.document_type not in ("PTP","BACKBONE"):
        raise HTTPException(422,"Este tipo de documento não pode ser editado por esta função.")
    try:
        with connection() as conn:
            row=conn.execute("""UPDATE network_engineering_documents
                SET document_type=%s,title=%s,asset_id=%s,data=%s::jsonb,updated_at=now()
                WHERE id=%s AND document_type IN ('PTP','BACKBONE')
                  AND COALESCE(data->>'kind','') <> 'BACKBONE_ROUTE'
                RETURNING id,document_type,title,asset_id,data,created_at,updated_at""",
                (data.document_type,data.title,data.asset_id,json.dumps(data.data),document_id)).fetchone()
        if not row: raise HTTPException(404,"Documento PTP/Backbone não encontrado para edição.")
        return dict(row)
    except HTTPException: raise
    except Exception as exc: raise HTTPException(409,f"Não foi possível atualizar documento. ({type(exc).__name__})")

@router.delete("/documents/{document_id}/manage")
def manage_document_delete(document_id: str):
    guard()
    try:
        with connection() as conn:
            row=conn.execute("""DELETE FROM network_engineering_documents
                WHERE id=%s AND document_type IN ('PTP','BACKBONE')
                  AND COALESCE(data->>'kind','') <> 'BACKBONE_ROUTE'
                RETURNING id,title,document_type""",(document_id,)).fetchone()
        if not row: raise HTTPException(404,"Documento PTP/Backbone não encontrado para remoção.")
        return {"deleted":True,"item":dict(row)}
    except HTTPException: raise
    except Exception as exc: raise HTTPException(409,f"Não foi possível remover documento. ({type(exc).__name__})")

class FttxBoxEditorIn(BaseModel):
    asset_id: str
    title: str = Field(min_length=1, max_length=180)
    data: dict[str, Any] = Field(default_factory=dict)


@router.get("/fiber/fttx-box-editor")
def list_fttx_box_editors():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT id,asset_id,title,data,created_at,updated_at
            FROM network_engineering_documents
            WHERE document_type='GENERAL' AND data->>'kind'='FTTX_BOX_EDITOR'
            ORDER BY title""").fetchall()
    return {"items": [dict(row) for row in rows]}


@router.put("/fiber/fttx-box-editor")
def save_fttx_box_editor(plan: FttxBoxEditorIn):
    guard()
    try:
        with connection() as conn:
            asset = conn.execute("""SELECT id,code,name FROM network_map_assets
                WHERE id=%s AND asset_type IN ('CEO','CTO')""", (plan.asset_id,)).fetchone()
            if not asset:
                raise HTTPException(404, "CTO/CEO não encontrada no inventário geográfico.")
            data = dict(plan.data)
            data["kind"] = "FTTX_BOX_EDITOR"
            data["module"] = "SL_FTTX"
            data["asset_code"] = asset["code"]
            row = conn.execute("""UPDATE network_engineering_documents
                SET title=%s,data=%s::jsonb,updated_at=now()
                WHERE id=(SELECT id FROM network_engineering_documents
                    WHERE document_type='GENERAL' AND asset_id=%s
                    AND data->>'kind'='FTTX_BOX_EDITOR'
                    ORDER BY updated_at DESC LIMIT 1)
                RETURNING id,asset_id,title,data,created_at,updated_at""",
                (plan.title, json.dumps(data), plan.asset_id)).fetchone()
            if not row:
                row = conn.execute("""INSERT INTO network_engineering_documents
                    (document_type,title,asset_id,data)
                    VALUES('GENERAL',%s,%s,%s::jsonb)
                    RETURNING id,asset_id,title,data,created_at,updated_at""",
                    (plan.title, plan.asset_id, json.dumps(data))).fetchone()
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível salvar o editor FTTx. ({type(exc).__name__})")


@router.get("/fiber/ceo-plans")
def list_ceo_plans():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT id, asset_id, title, data, created_at, updated_at
            FROM network_engineering_documents
            WHERE document_type='GENERAL' AND data->>'kind'='CEO_FUSION_PLAN'
            ORDER BY title""").fetchall()
    return {"items": [dict(row) for row in rows]}

@router.post("/fiber/ceo-plans", status_code=200)
def save_ceo_plan(plan: CEOPlanIn):
    guard()
    try:
        with connection() as conn:
            asset = conn.execute("""SELECT id, code, name FROM network_map_assets
                WHERE id=%s AND (asset_type IN ('CEO','SPLICE_BOX','CTO','OTHER','MANHOLE'))""",
                (plan.asset_id,)).fetchone()
            if not asset:
                raise HTTPException(404, "CEO não encontrada no inventário geográfico.")
            data = dict(plan.data)
            data["kind"] = "CEO_FUSION_PLAN"
            data["asset_code"] = asset["code"]
            row = conn.execute("""UPDATE network_engineering_documents
                SET title=%s, data=%s::jsonb, updated_at=now()
                WHERE id=(SELECT id FROM network_engineering_documents
                    WHERE document_type='GENERAL' AND asset_id=%s
                    AND data->>'kind'='CEO_FUSION_PLAN'
                    ORDER BY updated_at DESC LIMIT 1)
                RETURNING id, asset_id, title, data, created_at, updated_at""",
                (plan.title, json.dumps(data), plan.asset_id)).fetchone()
            if not row:
                row = conn.execute("""INSERT INTO network_engineering_documents
                    (document_type,title,asset_id,data)
                    VALUES('GENERAL',%s,%s,%s::jsonb)
                    RETURNING id,asset_id,title,data,created_at,updated_at""",
                    (plan.title, plan.asset_id, json.dumps(data))).fetchone()
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível salvar o plano da CEO. ({type(exc).__name__})")

class FiberCableIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    cable_type: str = "ASU/ADSS"
    fiber_count: int
    origin: str = ""
    destination: str = ""
    status: Literal["PLANNED","INSTALLED","MAINTENANCE","DAMAGED","RETIRED"] = "INSTALLED"
    length_m: float | None = None
    notes: str = ""

class SpliceBoxIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    box_type: Literal["CEO","SUB"] = "CEO"
    capacity: int = Field(default=24, gt=0)
    location_description: str = ""
    notes: str = ""

class FusionIn(BaseModel):
    box_id: str
    cable_a_id: str
    fiber_a: int = Field(gt=0)
    cable_b_id: str
    fiber_b: int = Field(gt=0)
    attenuation_db: float | None = None
    notes: str = ""

class FiberSplitterIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    ratio: Literal["1:2","1:4","1:8","1:16","1:32","1:64"]
    input_description: str = ""
    output_count: int = Field(gt=0)
    notes: str = ""

@router.get("/fiber/cables")
def list_fiber_cables():
    guard()
    with connection() as conn:
        rows=conn.execute("SELECT * FROM fiber_inventory_cables ORDER BY code").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/fiber/cables", status_code=201)
def create_fiber_cable(data: FiberCableIn):
    guard()
    if data.fiber_count not in {6,12,24,36,48,60,72,96,144,288}:
        raise HTTPException(422,"Quantidade de fibras inválida.")
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO fiber_inventory_cables
                (code,name,cable_type,fiber_count,origin,destination,status,length_m,notes)
                VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
                (data.code,data.name,data.cable_type,data.fiber_count,data.origin,data.destination,
                 data.status,data.length_m,data.notes)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar o cabo. Verifique código duplicado. ({type(exc).__name__})")

@router.get("/fiber/boxes")
def list_splice_boxes():
    guard()
    with connection() as conn:
        rows=conn.execute("SELECT * FROM fiber_splice_boxes ORDER BY code").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/fiber/boxes", status_code=201)
def create_splice_box(data: SpliceBoxIn):
    guard()
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO fiber_splice_boxes
                (code,name,box_type,capacity,location_description,notes)
                VALUES(%s,%s,%s,%s,%s,%s) RETURNING *""",
                (data.code,data.name,data.box_type,data.capacity,data.location_description,data.notes)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar a caixa. Verifique código duplicado. ({type(exc).__name__})")

@router.get("/fiber/fusions")
def list_fusions():
    guard()
    with connection() as conn:
        rows=conn.execute("""SELECT f.*, b.code AS box_code, ca.code AS cable_a_code,
            cb.code AS cable_b_code FROM fiber_fusions f
            JOIN fiber_splice_boxes b ON b.id=f.box_id
            JOIN fiber_inventory_cables ca ON ca.id=f.cable_a_id
            JOIN fiber_inventory_cables cb ON cb.id=f.cable_b_id
            ORDER BY f.created_at DESC""").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/fiber/fusions", status_code=201)
def create_fusion(data: FusionIn):
    guard()
    try:
        with connection() as conn:
            for cable_id, fiber_no in ((data.cable_a_id,data.fiber_a),(data.cable_b_id,data.fiber_b)):
                cable=conn.execute("SELECT fiber_count FROM fiber_inventory_cables WHERE id=%s",(cable_id,)).fetchone()
                if not cable:
                    raise HTTPException(404,"Cabo não encontrado.")
                if fiber_no > cable["fiber_count"]:
                    raise HTTPException(422,f"A fibra {fiber_no} excede a capacidade do cabo.")
            row=conn.execute("""INSERT INTO fiber_fusions
                (box_id,cable_a_id,fiber_a,cable_b_id,fiber_b,attenuation_db,notes)
                VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING *""",
                (data.box_id,data.cable_a_id,data.fiber_a,data.cable_b_id,data.fiber_b,data.attenuation_db,data.notes)).fetchone()
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível registrar a fusão. Confira a caixa e os cabos. ({type(exc).__name__})")

@router.get("/fiber/splitters")
def list_fiber_splitters():
    guard()
    with connection() as conn:
        rows=conn.execute("SELECT * FROM fiber_splitter_inventory ORDER BY code").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/fiber/splitters", status_code=201)
def create_fiber_splitter(data: FiberSplitterIn):
    guard()
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO fiber_splitter_inventory
                (code,name,ratio,input_description,output_count,notes)
                VALUES(%s,%s,%s,%s,%s,%s) RETURNING *""",
                (data.code,data.name,data.ratio,data.input_description,data.output_count,data.notes)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar o splitter. ({type(exc).__name__})")


class PhysicalConnectionIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    connection_type: Literal["FIBER","PATCH","SPLICE","OTHER"] = "FIBER"
    from_asset_id: str
    from_port: str = Field(default="", max_length=100)
    from_fiber: int | None = Field(default=None, gt=0)
    to_asset_id: str
    to_port: str = Field(default="", max_length=100)
    to_fiber: int | None = Field(default=None, gt=0)
    cable_asset_id: str | None = None
    fiber_cable_id: str | None = None
    validation_status: Literal["PENDING","FIELD_VALIDATED","INFERRED"] = "PENDING"
    notes: str = Field(default="", max_length=2000)


@router.get("/topology/connections")
def list_physical_connections():
    guard()
    with connection() as conn:
        rows = conn.execute("""
            SELECT c.*,
              fa.code AS from_asset_code, fa.name AS from_asset_name, fa.asset_type AS from_asset_type,
              ta.code AS to_asset_code, ta.name AS to_asset_name, ta.asset_type AS to_asset_type,
              ca.code AS cable_asset_code, fc.code AS fiber_cable_code
            FROM backbone_physical_connections c
            JOIN network_map_assets fa ON fa.id=c.from_asset_id
            JOIN network_map_assets ta ON ta.id=c.to_asset_id
            LEFT JOIN network_map_assets ca ON ca.id=c.cable_asset_id
            LEFT JOIN fiber_inventory_cables fc ON fc.id=c.fiber_cable_id
            ORDER BY c.code
        """).fetchall()
    return {"items":[dict(row) for row in rows]}


@router.post("/topology/connections", status_code=201)
def create_physical_connection(data: PhysicalConnectionIn):
    guard()
    if data.from_asset_id == data.to_asset_id:
        raise HTTPException(422, "A origem e o destino precisam ser elementos diferentes.")
    with connection() as conn:
        assets = conn.execute(
            "SELECT id,asset_type FROM network_map_assets WHERE id = ANY(%s::uuid[])",
            ([data.from_asset_id, data.to_asset_id],)
        ).fetchall()
        if len(assets) != 2:
            raise HTTPException(404, "Origem ou destino não encontrado no inventário geográfico.")
        if data.cable_asset_id:
            cable = conn.execute(
                "SELECT id FROM network_map_assets WHERE id=%s AND asset_type='FIBER_CABLE'",
                (data.cable_asset_id,)
            ).fetchone()
            if not cable:
                raise HTTPException(422, "O traçado selecionado não é um cabo de fibra do mapa.")
        if data.fiber_cable_id:
            cable = conn.execute(
                "SELECT fiber_count FROM fiber_inventory_cables WHERE id=%s",
                (data.fiber_cable_id,)
            ).fetchone()
            if not cable:
                raise HTTPException(404, "Cabo do inventário físico não encontrado.")
            for number in (data.from_fiber, data.to_fiber):
                if number is not None and number > cable["fiber_count"]:
                    raise HTTPException(422, "Número de fibra excede a capacidade do cabo selecionado.")
        try:
            row = conn.execute("""
                INSERT INTO backbone_physical_connections
                  (code,name,connection_type,from_asset_id,from_port,from_fiber,
                   to_asset_id,to_port,to_fiber,cable_asset_id,fiber_cable_id,
                   validation_status,notes)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                RETURNING *
            """, (data.code.strip(),data.name.strip(),data.connection_type,
                  data.from_asset_id,data.from_port.strip(),data.from_fiber,
                  data.to_asset_id,data.to_port.strip(),data.to_fiber,
                  data.cable_asset_id,data.fiber_cable_id,data.validation_status,data.notes.strip())).fetchone()
            return dict(row)
        except Exception as exc:
            raise HTTPException(409, f"Não foi possível registrar a conexão física. Confira se o código já existe. ({type(exc).__name__})")




@router.get("/topology/trace")
def trace_physical_topology(from_asset_id: str, to_asset_id: str):
    """Return the shortest explicitly documented physical path; never infer missing links."""
    guard()
    if from_asset_id == to_asset_id:
        raise HTTPException(422, "Origem e destino precisam ser elementos diferentes.")
    with connection() as conn:
        assets = conn.execute(
            "SELECT id,code,name,asset_type FROM network_map_assets WHERE id = ANY(%s::uuid[])",
            ([from_asset_id, to_asset_id],)
        ).fetchall()
        if len(assets) != 2:
            raise HTTPException(404, "Origem ou destino não encontrado no inventário.")
        rows = conn.execute("""
            SELECT c.*,
              fa.code AS from_asset_code, fa.name AS from_asset_name, fa.asset_type AS from_asset_type,
              ta.code AS to_asset_code, ta.name AS to_asset_name, ta.asset_type AS to_asset_type,
              ca.code AS cable_asset_code, fc.code AS fiber_cable_code
            FROM backbone_physical_connections c
            JOIN network_map_assets fa ON fa.id=c.from_asset_id
            JOIN network_map_assets ta ON ta.id=c.to_asset_id
            LEFT JOIN network_map_assets ca ON ca.id=c.cable_asset_id
            LEFT JOIN fiber_inventory_cables fc ON fc.id=c.fiber_cable_id
        """).fetchall()

    # Treat each documented connection as an undirected physical adjacency.
    # Prefer field-validated edges when multiple equally short paths exist.
    priority = {"FIELD_VALIDATED": 0, "PENDING": 1, "INFERRED": 2}
    adjacency = {}
    for raw in rows:
        edge = dict(raw)
        a, b = str(edge["from_asset_id"]), str(edge["to_asset_id"])
        adjacency.setdefault(a, []).append((b, edge))
        adjacency.setdefault(b, []).append((a, edge))
    for edges in adjacency.values():
        edges.sort(key=lambda item: (priority.get(item[1]["validation_status"], 9), item[1]["code"]))

    queue = [from_asset_id]
    previous = {from_asset_id: None}
    via = {}
    for current in queue:
        if current == to_asset_id:
            break
        for neighbor, edge in adjacency.get(current, []):
            if neighbor in previous:
                continue
            previous[neighbor] = current
            via[neighbor] = edge
            queue.append(neighbor)
    if to_asset_id not in previous:
        return {"found": False, "from_asset_id": from_asset_id, "to_asset_id": to_asset_id,
                "segments": [], "assets": [], "message": "Não existe caminho cadastrado entre esses ativos."}

    asset_ids = []
    cursor = to_asset_id
    while cursor is not None:
        asset_ids.append(cursor)
        cursor = previous[cursor]
    asset_ids.reverse()
    segments = []
    for index in range(1, len(asset_ids)):
        edge = via[asset_ids[index]]
        segments.append(edge)
    by_id = {str(row["id"]): dict(row) for row in assets}
    # Fetch every intermediate node so the returned chain is fully labeled.
    with connection() as conn:
        node_rows = conn.execute(
            "SELECT id,code,name,asset_type FROM network_map_assets WHERE id = ANY(%s::uuid[])",
            (asset_ids,)
        ).fetchall()
    return {"found": True, "from_asset_id": from_asset_id, "to_asset_id": to_asset_id,
            "assets": [dict(row) for row in node_rows], "segments": segments,
            "segment_count": len(segments),
            "all_field_validated": all(s["validation_status"] == "FIELD_VALIDATED" for s in segments)}


@router.delete("/topology/connections/{connection_id}")
def delete_physical_connection(connection_id: str):
    guard()
    with connection() as conn:
        row = conn.execute(
            "DELETE FROM backbone_physical_connections WHERE id=%s RETURNING id",
            (connection_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "Conexão física não encontrada.")
    return {"deleted": True, "id": connection_id}


@router.get("/export/google-earth.kmz")
def export_engineering_kmz():
    """Exporta inventário KMZ organizado em pastas e estilos compatíveis com Google Earth."""
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT code,name,asset_type,properties,ST_AsGeoJSON(geom)::json AS geometry
            FROM network_map_assets ORDER BY asset_type,name""").fetchall()
    groups = {
        "POP": ("01 - POPs e datacenters", "ff2d8a05", "1.15"),
        "MPLS_DEVICE": ("02 - Equipamentos MPLS", "ff00a5ff", "1.0"),
        "DIO": ("03 - DIOs", "ff00a5ff", "1.0"),
        "CEO": ("04 - Caixas de emenda (CEO)", "ff008cff", "1.0"),
        "SUB": ("05 - Caixas subterrâneas", "ff00a5ff", "1.0"),
        "FIBER_CABLE": ("06 - Cabos de fibra", "ff248aff", "4.0"),
        "PTP_LINK": ("07 - Enlaces PTP", "ffa855f7", "4.0"),
        "RADIO": ("08 - Rádios", "ff00d7ff", "3.0"),
        "OTHER": ("09 - Outros elementos", "ff888888", "2.0"),
    }
    styles = []
    for asset_type, (_, color, width) in groups.items():
        styles.append(
            f'<Style id="style-{asset_type}"><LineStyle><color>{color}</color><width>{width}</width></LineStyle>'
            f'<IconStyle><color>{color}</color><scale>1.0</scale><Icon><href>https://maps.google.com/mapfiles/kml/pushpin/wht-pushpin.png</href></Icon></IconStyle></Style>'
        )
    folders = []
    for asset_type, (folder_name, _, _) in groups.items():
        placemarks = []
        for row in rows:
            if row["asset_type"] != asset_type:
                continue
            geometry = row["geometry"] or {}
            coords = geometry.get("coordinates", [])
            props = row["properties"] or {}
            if geometry.get("type") == "Point" and isinstance(coords, list) and len(coords) >= 2:
                shape = f'<Point><coordinates>{coords[0]},{coords[1]},0</coordinates></Point>'
            elif geometry.get("type") == "LineString" and isinstance(coords, list) and len(coords) >= 2:
                values = " ".join(f"{point[0]},{point[1]},0" for point in coords if isinstance(point, (list, tuple)) and len(point) >= 2)
                if not values:
                    continue
                shape = f'<LineString><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode><coordinates>{values}</coordinates></LineString>'
            else:
                continue
            details = [("Código", row["code"]), ("Tipo", asset_type)] + [(str(key), value) for key, value in props.items()]
            extended = "".join(f'<Data name="{escape(str(key))}"><value>{escape(str(value))}</value></Data>' for key, value in details if value not in (None, "", [], {}))
            name = escape(str(row["name"]))
            description = escape("Código: " + str(row["code"]) + " | Tipo: " + asset_type)
            placemarks.append(f'<Placemark><name>{name}</name><description>{description}</description><styleUrl>#style-{asset_type}</styleUrl><ExtendedData>{extended}</ExtendedData>{shape}</Placemark>')
        folders.append(f'<Folder><name>{escape(folder_name)}</name><open>1</open>{"".join(placemarks)}</Folder>')
    kml = (
        '<?xml version="1.0" encoding="UTF-8"?>'
        '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Sem Limite - Engenharia de Rede</name>'
        + "".join(styles) + "".join(folders) + '</Document></kml>'
    )
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("doc.kml", kml)
    buffer.seek(0)
    from fastapi.responses import StreamingResponse
    return StreamingResponse(buffer, media_type="application/vnd.google-earth.kmz",
        headers={"Content-Disposition": 'attachment; filename="sem-limite-engenharia.kmz"'})


def _item_matches_expected_sfp_port(item: dict, expected_if_index: int | None, port_name: str | None) -> bool:
    from app import main as main_module
    if expected_if_index is not None and main_module._zabbix_interface_index(item) == int(expected_if_index):
        return True
    return main_module._zabbix_item_matches_port(item, port_name)


def _validate_optical_rx_item(
    item: dict | None, expected_host_id: str | None, endpoint: str,
    expected_if_index: int | None = None, port_name: str | None = None,
) -> None:
    """Garante host correto, leitura RX em dBm e identificação da porta física."""
    if not expected_host_id:
        raise HTTPException(422, f"O switch da ponta {endpoint} não possui hostid Zabbix associado.")
    if not item:
        raise HTTPException(422, f"O item RX da ponta {endpoint} não está presente no snapshot atual do Zabbix.")
    if str(item.get("hostid") or "") != str(expected_host_id):
        raise HTTPException(422, f"O item RX da ponta {endpoint} não pertence ao switch associado a essa ponta.")
    label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
    if not any(token in label for token in ("rx", "receive", "received")):
        raise HTTPException(422, f"Selecione somente itens de potência RX/Receive na ponta {endpoint}.")
    if "dbm" not in str(item.get("units", "")).lower():
        raise HTTPException(422, f"A leitura RX da ponta {endpoint} precisa estar em dBm.")
    if expected_if_index is not None or port_name:
        if not _item_matches_expected_sfp_port(item, expected_if_index, port_name):
            raise HTTPException(422, f"O item RX da ponta {endpoint} não identifica a porta SFP cadastrada (ifIndex/nome).")


def _validate_optional_optical_item(
    item: dict | None, expected_host_id: str | None, expected_if_index: int | None,
    port_name: str | None, endpoint: str, metric: str,
) -> None:
    if not item:
        return
    if not expected_host_id or str(item.get("hostid") or "") != str(expected_host_id):
        raise HTTPException(422, f"O item {metric} da ponta {endpoint} não pertence ao switch cadastrado.")
    label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
    tokens = {
        "TX": ("tx", "transmit", "transmitted"),
        "TEMPERATURA": ("temperature", "temp"),
        "TENSÃO": ("voltage", "volt"),
        "CORRENTE": ("current", "bias"),
    }[metric]
    if not any(token in label for token in tokens):
        raise HTTPException(422, f"O item selecionado para {metric} na ponta {endpoint} não corresponde à métrica.")
    unit = str(item.get("units") or "").lower()
    allowed = {
        "TX": ("dbm", "mw", "w"),
        "TEMPERATURA": ("c", "°c"),
        "TENSÃO": ("v", "mv"),
        "CORRENTE": ("a", "ma", "ua", "µa"),
    }[metric]
    if not any(value in unit for value in allowed):
        raise HTTPException(422, f"Unidade incompatível para {metric} na ponta {endpoint}.")
    if expected_if_index is not None or port_name:
        if not _item_matches_expected_sfp_port(item, expected_if_index, port_name):
            raise HTTPException(422, f"O item {metric} da ponta {endpoint} não identifica a porta SFP cadastrada.")


class OpticalLinkMonitoringIn(BaseModel):
    asset_id: str
    rx_itemid_a: str = Field(min_length=1, max_length=100)
    rx_itemid_b: str = Field(min_length=1, max_length=100)
    tx_itemid_a: str | None = Field(default=None, max_length=100)
    tx_itemid_b: str | None = Field(default=None, max_length=100)
    temperature_itemid_a: str | None = Field(default=None, max_length=100)
    temperature_itemid_b: str | None = Field(default=None, max_length=100)
    voltage_itemid_a: str | None = Field(default=None, max_length=100)
    voltage_itemid_b: str | None = Field(default=None, max_length=100)
    bias_current_itemid_a: str | None = Field(default=None, max_length=100)
    bias_current_itemid_b: str | None = Field(default=None, max_length=100)
    degraded_threshold_a: float
    critical_threshold_a: float
    degraded_threshold_b: float
    critical_threshold_b: float

@router.put("/fiber/optical-links/{link_id}/monitoring")
def configure_optical_link_monitoring(link_id: str, data: OpticalLinkMonitoringIn):
    guard()
    if data.critical_threshold_a >= data.degraded_threshold_a or data.critical_threshold_b >= data.degraded_threshold_b:
        raise HTTPException(422, "O limite crítico deve ser menor (mais negativo) que o limite de degradação.")
    with connection() as conn:
        link_hosts = conn.execute("""SELECT da.zabbix_hostid AS hostid_a, db.zabbix_hostid AS hostid_b,
            pa.if_index AS if_index_a, pb.if_index AS if_index_b,
            pa.port_name AS port_name_a, pb.port_name AS port_name_b
            FROM fiber_optical_links l
            JOIN network_devices da ON da.id=l.device_a_id
            JOIN network_devices db ON db.id=l.device_b_id
            JOIN device_ports pa ON pa.id=l.port_a_id
            JOIN device_ports pb ON pb.id=l.port_b_id
            WHERE l.id=%s""", (link_id,)).fetchone()
    if not link_hosts:
        raise HTTPException(404, "Enlace óptico não encontrado.")
    from app import main as main_module
    snapshot = main_module._latest_connector_report or {}
    snapshot_items = {str(item.get("itemid")): item for item in snapshot.get("items", []) if item.get("itemid") is not None}
    _validate_optical_rx_item(snapshot_items.get(str(data.rx_itemid_a)), link_hosts["hostid_a"], "A",
        link_hosts["if_index_a"], link_hosts["port_name_a"])
    _validate_optical_rx_item(snapshot_items.get(str(data.rx_itemid_b)), link_hosts["hostid_b"], "B",
        link_hosts["if_index_b"], link_hosts["port_name_b"])
    for metric, item_a, item_b in (
        ("TX", data.tx_itemid_a, data.tx_itemid_b),
        ("TEMPERATURA", data.temperature_itemid_a, data.temperature_itemid_b),
        ("TENSÃO", data.voltage_itemid_a, data.voltage_itemid_b),
        ("CORRENTE", data.bias_current_itemid_a, data.bias_current_itemid_b),
    ):
        _validate_optional_optical_item(snapshot_items.get(str(item_a)) if item_a else None,
            link_hosts["hostid_a"], link_hosts["if_index_a"], link_hosts["port_name_a"], "A", metric)
        _validate_optional_optical_item(snapshot_items.get(str(item_b)) if item_b else None,
            link_hosts["hostid_b"], link_hosts["if_index_b"], link_hosts["port_name_b"], "B", metric)
    try:
        with connection() as conn:
            asset = conn.execute("""SELECT id FROM network_map_assets
                WHERE id=%s AND asset_type IN ('FIBER_CABLE','PTP_LINK')""", (data.asset_id,)).fetchone()
            if not asset:
                raise HTTPException(404, "Selecione um traçado de cabo ou enlace existente no mapa.")
            updated = conn.execute("""UPDATE fiber_optical_links SET
                asset_id=%s, rx_itemid_a=%s, rx_itemid_b=%s,
                tx_itemid_a=%s, tx_itemid_b=%s,
                temperature_itemid_a=%s, temperature_itemid_b=%s,
                voltage_itemid_a=%s, voltage_itemid_b=%s,
                bias_current_itemid_a=%s, bias_current_itemid_b=%s,
                degraded_threshold_a=%s, critical_threshold_a=%s,
                degraded_threshold_b=%s, critical_threshold_b=%s, updated_at=now()
                WHERE id=%s RETURNING id,code,name,asset_id,rx_itemid_a,rx_itemid_b,
                tx_itemid_a,tx_itemid_b,temperature_itemid_a,temperature_itemid_b,
                voltage_itemid_a,voltage_itemid_b,bias_current_itemid_a,bias_current_itemid_b,
                degraded_threshold_a,critical_threshold_a,degraded_threshold_b,critical_threshold_b""",
                (data.asset_id,data.rx_itemid_a,data.rx_itemid_b,data.tx_itemid_a,data.tx_itemid_b,
                 data.temperature_itemid_a,data.temperature_itemid_b,data.voltage_itemid_a,
                 data.voltage_itemid_b,data.bias_current_itemid_a,data.bias_current_itemid_b,
                 data.degraded_threshold_a,data.critical_threshold_a,data.degraded_threshold_b,
                 data.critical_threshold_b,link_id)).fetchone()
            if not updated:
                raise HTTPException(404, "Enlace óptico não encontrado.")
        return dict(updated)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível configurar o monitoramento. ({type(exc).__name__})")

@router.get("/fiber/monitoring/status")
def optical_monitoring_status():
    guard()
    from app import main as main_module
    report = main_module._latest_connector_report or {}
    received_at = report.get("received_at")
    try:
        heartbeat_age = (datetime.now(timezone.utc) - datetime.fromisoformat(received_at.replace("Z","+00:00"))).total_seconds() if received_at else None
    except (TypeError, ValueError):
        heartbeat_age = None
    items = {str(item.get("itemid")): item for item in report.get("items", []) if item.get("itemid") is not None}
    results = []
    with connection() as conn:
        rows = conn.execute("""SELECT l.id AS link_id,l.code,l.name,l.operational_status,
            l.asset_id,l.rx_itemid_a,l.rx_itemid_b,
            l.tx_itemid_a,l.tx_itemid_b,l.temperature_itemid_a,l.temperature_itemid_b,
            l.voltage_itemid_a,l.voltage_itemid_b,l.bias_current_itemid_a,l.bias_current_itemid_b,
            l.degraded_threshold_a,l.critical_threshold_a,l.degraded_threshold_b,l.critical_threshold_b,
            a.code AS asset_code,
            da.zabbix_hostid AS zabbix_hostid_a, db.zabbix_hostid AS zabbix_hostid_b,
            da.display_name AS switch_a, db.display_name AS switch_b,
            pa.port_name AS port_a, pb.port_name AS port_b,
            pa.if_index AS if_index_a, pb.if_index AS if_index_b
            FROM fiber_optical_links l
            LEFT JOIN network_map_assets a ON a.id=l.asset_id
            JOIN network_devices da ON da.id=l.device_a_id
            JOIN network_devices db ON db.id=l.device_b_id
            JOIN device_ports pa ON pa.id=l.port_a_id
            JOIN device_ports pb ON pb.id=l.port_b_id
            WHERE l.operational_status <> 'RETIRED' ORDER BY l.code""").fetchall()
    for row in rows:
        result = dict(row)
        result.update({"status":"UNKNOWN","reason":"Monitoramento não configurado para este traçado.",
                       "rx_a":None,"rx_b":None,"last_sample_at":None,
                       "tx_a":None,"tx_b":None,"temperature_a":None,"temperature_b":None,
                       "voltage_a":None,"voltage_b":None,"bias_current_a":None,"bias_current_b":None})
        if row["operational_status"] == "MAINTENANCE":
            result.update({"status":"MAINTENANCE","reason":"Enlace em manutenção."})
        elif row["operational_status"] == "PLANNED":
            result.update({"status":"UNKNOWN","reason":"Enlace ainda está planejado."})
        elif not row["asset_id"] or not row["rx_itemid_a"] or not row["rx_itemid_b"]:
            pass
        elif heartbeat_age is None or heartbeat_age > 300:
            result["reason"] = "Conector Zabbix sem atualização recente; estado não confirmado."
        else:
            selected = [items.get(str(row["rx_itemid_a"])), items.get(str(row["rx_itemid_b"]))]
            expected_hosts = [str(row["zabbix_hostid_a"] or ""), str(row["zabbix_hostid_b"] or "")]
            if any(item is None for item in selected):
                result["reason"] = "Uma ou ambas as leituras RX não chegaram no último snapshot."
            elif any(not expected_hosts[i] or str(selected[i].get("hostid") or "") != expected_hosts[i]
                     for i in range(2)):
                result["reason"] = "Leitura RX não pertence ao switch cadastrado na respectiva ponta; estado não confirmado."
            elif any(
                not any(token in (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
                        for token in ("rx", "receive", "received"))
                for item in selected
            ):
                result["reason"] = "O item configurado deixou de ser uma leitura RX; estado não confirmado."
            elif any("dbm" not in str(item.get("units") or "").lower() for item in selected):
                result["reason"] = "A leitura RX perdeu a unidade dBm; estado não confirmado."
            elif any(
                not _item_matches_expected_sfp_port(
                    selected[index], row.get(f"if_index_{side}"), row.get(f"port_{side}")
                )
                for index, side in enumerate(("a", "b"))
            ):
                result["reason"] = "A leitura RX não identifica a porta SFP cadastrada; estado não confirmado."
            else:
                values=[]; clocks=[]
                for item in selected:
                    try: values.append(float(str(item.get("lastvalue","")).replace(",",".")))
                    except (TypeError,ValueError): values.append(None)
                    try: clocks.append(int(item.get("lastclock") or 0))
                    except (TypeError,ValueError): clocks.append(0)
                if any(value is None for value in values):
                    result["reason"] = "O Zabbix não forneceu valores RX numéricos válidos."
                elif any(clock and datetime.now(timezone.utc).timestamp()-clock > 300 for clock in clocks):
                    result["reason"] = "Amostra RX desatualizada; estado não confirmado."
                else:
                    result["rx_a"],result["rx_b"] = values
                    result["last_sample_at"] = max(clocks) if clocks else None
                    if values[0] <= row["critical_threshold_a"] or values[1] <= row["critical_threshold_b"]:
                        result.update({"status":"DOWN","reason":"RX atingiu o limite crítico configurado em uma das pontas."})
                    elif values[0] <= row["degraded_threshold_a"] or values[1] <= row["degraded_threshold_b"]:
                        result.update({"status":"DEGRADED","reason":"RX abaixo do limite de degradação configurado."})
                    else:
                        result.update({"status":"UP","reason":"RX dentro dos limites configurados nas duas pontas."})
        # Registra alarmes somente quando existe evidência RX válida e recente.
        # UNKNOWN nunca encerra nem abre ocorrência: ausência de dados não significa recuperação.
        if result["status"] in ("DEGRADED", "DOWN"):
            severity = "CRITICAL" if result["status"] == "DOWN" else "WARNING"
            with connection() as conn:
                active = conn.execute("""SELECT id, fiber_status FROM fiber_fault_events
                    WHERE optical_link_id=%s AND event_status IN ('OPEN','ACKNOWLEDGED')
                    ORDER BY started_at DESC LIMIT 1""", (row["link_id"],)).fetchone()
                if active and active["fiber_status"] == result["status"]:
                    conn.execute("""UPDATE fiber_fault_events SET reason=%s,rx_a=%s,rx_b=%s,last_seen_at=now()
                        WHERE id=%s""", (result["reason"],result["rx_a"],result["rx_b"],active["id"]))
                else:
                    if active:
                        conn.execute("""UPDATE fiber_fault_events SET event_status='RESOLVED',resolved_at=now()
                            WHERE id=%s""", (active["id"],))
                    conn.execute("""INSERT INTO fiber_fault_events
                        (optical_link_id,asset_id,severity,fiber_status,reason,rx_a,rx_b)
                        VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                        (row["link_id"],row["asset_id"],severity,result["status"],result["reason"],result["rx_a"],result["rx_b"]))
        elif result["status"] == "UP":
            with connection() as conn:
                conn.execute("""UPDATE fiber_fault_events SET event_status='RESOLVED',resolved_at=now()
                    WHERE optical_link_id=%s AND event_status IN ('OPEN','ACKNOWLEDGED')""", (row["link_id"],))
        # Leituras auxiliares do diagnóstico SFP são expostas somente quando host,
        # tipo de métrica, unidade e porta física correspondem ao cadastro.
        from app import main as main_module
        optional_metrics = (
            ("tx", "tx_itemid", "TX", ("dbm", "mw", "w")),
            ("temperature", "temperature_itemid", "TEMPERATURA", ("c", "°c")),
            ("voltage", "voltage_itemid", "TENSÃO", ("v", "mv")),
            ("bias_current", "bias_current_itemid", "CORRENTE", ("a", "ma", "ua", "µa")),
        )
        for metric_name, column_prefix, direction, allowed_units in optional_metrics:
            for side in ("a", "b"):
                item_id = row.get(f"{column_prefix}_{side}")
                item = items.get(str(item_id)) if item_id else None
                host_id = str(row.get(f"zabbix_hostid_{side}") or "")
                port_index = row.get(f"if_index_{side}")
                port_name = str(row.get(f"port_{side}") or "")
                if not item or not host_id or str(item.get("hostid") or "") != host_id:
                    continue
                label = (str(item.get("name", "")) + " " + str(item.get("key_", ""))).lower()
                tokens = {
                    "TX": ("tx", "transmit", "transmitted"),
                    "TEMPERATURA": ("temperature", "temp"),
                    "TENSÃO": ("voltage", "volt"),
                    "CORRENTE": ("current", "bias"),
                }[direction]
                if not any(token in label for token in tokens):
                    continue
                unit = str(item.get("units") or "").lower()
                if not any(token in unit for token in allowed_units):
                    continue
                if not _item_matches_expected_sfp_port(item, port_index, port_name):
                    continue
                try:
                    metric_value = float(str(item.get("lastvalue", "")).replace(",", "."))
                    metric_clock = int(item.get("lastclock") or 0)
                except (TypeError, ValueError):
                    continue
                if metric_clock and datetime.now(timezone.utc).timestamp() - metric_clock > 300:
                    continue
                result[f"{metric_name}_{side}"] = {
                    "value": metric_value, "unit": str(item.get("units") or ""),
                    "lastclock": metric_clock or None,
                }
        results.append(result)
    return {"items":results,"connector_seen":received_at,"connector_age_seconds":heartbeat_age,
            "connected":heartbeat_age is not None and heartbeat_age <= 300,
            "note":"Estados calculados exclusivamente com leituras RX SFP selecionadas e limites configurados. Sem dados recentes, o estado é UNKNOWN."}


@router.get("/fiber/monitoring/alerts")
def list_fiber_monitoring_alerts(limit: int = 100):
    guard()
    limit = max(1, min(limit, 300))
    with connection() as conn:
        rows = conn.execute("""SELECT e.id,e.optical_link_id,e.asset_id,e.severity,e.event_status,
            e.fiber_status,e.reason,e.rx_a,e.rx_b,e.started_at,e.acknowledged_at,e.resolved_at,
            e.last_seen_at,l.code,l.name,a.code AS asset_code,a.name AS asset_name,
            sa.name AS pop_a,sb.name AS pop_b,da.display_name AS switch_a,db.display_name AS switch_b,
            pa.port_name AS port_a,pb.port_name AS port_b
            FROM fiber_fault_events e
            JOIN fiber_optical_links l ON l.id=e.optical_link_id
            LEFT JOIN network_map_assets a ON a.id=e.asset_id
            LEFT JOIN sites sa ON sa.id=l.site_a_id LEFT JOIN sites sb ON sb.id=l.site_b_id
            LEFT JOIN network_devices da ON da.id=l.device_a_id LEFT JOIN network_devices db ON db.id=l.device_b_id
            LEFT JOIN device_ports pa ON pa.id=l.port_a_id LEFT JOIN device_ports pb ON pb.id=l.port_b_id
            ORDER BY CASE e.event_status WHEN 'OPEN' THEN 0 WHEN 'ACKNOWLEDGED' THEN 1 ELSE 2 END,
            e.started_at DESC LIMIT %s""", (limit,)).fetchall()
    return {"items":[dict(row) for row in rows]}


@router.post("/fiber/monitoring/alerts/{event_id}/acknowledge")
def acknowledge_fiber_monitoring_alert(event_id: str):
    guard()
    with connection() as conn:
        row = conn.execute("""UPDATE fiber_fault_events SET event_status='ACKNOWLEDGED',
            acknowledged_at=COALESCE(acknowledged_at,now())
            WHERE id=%s AND event_status='OPEN' RETURNING id,event_status,acknowledged_at""",
            (event_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Alarme aberto não encontrado ou já reconhecido.")
    return {"item":dict(row),"message":"Alarme reconhecido."}


class OpticalLinkIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    site_a_id: str
    site_b_id: str
    device_a_id: str
    port_a_id: str
    device_b_id: str
    port_b_id: str
    capacity_mbps: int | None = Field(default=None, gt=0)
    fiber_number: int | None = Field(default=None, gt=0)
    fiber_color: str | None = None
    module_type_a: str | None = None
    module_type_b: str | None = None
    module_speed_a: str | None = None
    module_speed_b: str | None = None
    module_vendor_a: str | None = None
    module_vendor_b: str | None = None
    wavelength_nm_a: int | None = Field(default=None, gt=0)
    wavelength_nm_b: int | None = Field(default=None, gt=0)
    operational_status: Literal["PLANNED","UP","DEGRADED","DOWN","MAINTENANCE","RETIRED"] = "PLANNED"
    notes: str = ""

@router.get("/fiber/optical-links")
def list_optical_links():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT l.*,
            sa.code AS pop_a_code, sa.name AS pop_a_name,
            sb.code AS pop_b_code, sb.name AS pop_b_name,
            da.display_name AS switch_a_name, da.zabbix_hostid AS zabbix_hostid_a,
            pa.port_name AS sfp_a_port, pa.if_index AS if_index_a, pa.id AS sfp_a_port_id,
            db.display_name AS switch_b_name, db.zabbix_hostid AS zabbix_hostid_b,
            pb.port_name AS sfp_b_port, pb.if_index AS if_index_b, pb.id AS sfp_b_port_id
            FROM fiber_optical_links l
            JOIN sites sa ON sa.id=l.site_a_id
            JOIN sites sb ON sb.id=l.site_b_id
            JOIN network_devices da ON da.id=l.device_a_id
            JOIN device_ports pa ON pa.id=l.port_a_id
            JOIN network_devices db ON db.id=l.device_b_id
            JOIN device_ports pb ON pb.id=l.port_b_id
            ORDER BY l.code""").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/fiber/optical-links", status_code=201)
def create_optical_link(data: OpticalLinkIn):
    guard()
    if data.site_a_id == data.site_b_id or data.device_a_id == data.device_b_id or data.port_a_id == data.port_b_id:
        raise HTTPException(422, "As pontas A e B precisam ser diferentes.")
    try:
        with connection() as conn:
            for device_id, port_id in ((data.device_a_id,data.port_a_id),(data.device_b_id,data.port_b_id)):
                port = conn.execute("SELECT id FROM device_ports WHERE id=%s AND device_id=%s",
                    (port_id,device_id)).fetchone()
                if not port:
                    raise HTTPException(422, "A porta SFP selecionada não pertence ao switch informado.")
            row = conn.execute("""INSERT INTO fiber_optical_links
                (code,name,site_a_id,site_b_id,device_a_id,port_a_id,device_b_id,port_b_id,
                 capacity_mbps,fiber_number,fiber_color,module_type_a,module_type_b,module_speed_a,
                 module_speed_b,module_vendor_a,module_vendor_b,wavelength_nm_a,wavelength_nm_b,
                 operational_status,notes)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
                RETURNING *""",
                (data.code,data.name,data.site_a_id,data.site_b_id,data.device_a_id,data.port_a_id,
                 data.device_b_id,data.port_b_id,data.capacity_mbps,data.fiber_number,data.fiber_color,
                 data.module_type_a,data.module_type_b,data.module_speed_a,data.module_speed_b,
                 data.module_vendor_a,data.module_vendor_b,data.wavelength_nm_a,data.wavelength_nm_b,
                 data.operational_status,data.notes)).fetchone()
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        msg = "Uma das portas SFP já está vinculada a outro enlace ativo." if "ux_fiber_optical_link" in str(exc) or "duplicate key" in str(exc).lower() else "Não foi possível cadastrar o enlace óptico."
        raise HTTPException(409, f"{msg} ({type(exc).__name__})")
