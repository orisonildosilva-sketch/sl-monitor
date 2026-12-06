"""Engineering map assets and FTTx / point-to-point technical records."""
import io, json, zipfile
from xml.sax.saxutils import escape
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Any, Literal
from app.db import connection, database_configured

router = APIRouter(prefix="/api/v1/network/engineering", tags=["network-engineering"])

ASSET_TYPES = {"POP", "OLT", "CTO", "SPLITTER", "FIBER_CABLE", "PTP_LINK", "RADIO", "CUSTOMER", "MANHOLE", "OTHER"}

class AssetIn(BaseModel):
    code: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=180)
    asset_type: str
    geometry: dict[str, Any]
    properties: dict[str, Any] = Field(default_factory=dict)

class DocumentIn(BaseModel):
    document_type: Literal["FTTX", "PTP", "BACKBONE", "GENERAL"]
    title: str = Field(min_length=1, max_length=180)
    asset_id: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)

def guard():
    if not database_configured():
        raise HTTPException(503, "Banco não configurado.")

@router.get("/assets")
def list_assets():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT id,code,name,asset_type,properties,
            ST_AsGeoJSON(geom)::json AS geometry, created_at, updated_at
            FROM network_map_assets ORDER BY name""").fetchall()
    return {"items": [dict(row) for row in rows]}

@router.post("/assets", status_code=201)
def create_asset(data: AssetIn):
    guard()
    if data.asset_type not in ASSET_TYPES:
        raise HTTPException(422, "Tipo de elemento não permitido.")
    geom_type = data.geometry.get("type")
    allowed = {"Point"} if data.asset_type in {"POP","OLT","CTO","SPLITTER","RADIO","CUSTOMER","MANHOLE","OTHER"} else {"LineString"}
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
                WHERE id=%s AND (asset_type='OTHER' OR asset_type='MANHOLE')""",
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
    box_type: str = "EMENDA"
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

@router.get("/export/google-earth.kmz")
def export_engineering_kmz():
    guard()
    with connection() as conn:
        rows = conn.execute("""SELECT code,name,asset_type,properties,ST_AsGeoJSON(geom)::json AS geometry
            FROM network_map_assets ORDER BY asset_type,name""").fetchall()
    marks = []
    for row in rows:
        geometry = row["geometry"] or {}
        coords = geometry.get("coordinates", [])
        props = row["properties"] or {}
        desc = " | ".join(f"{k}: {v}" for k,v in props.items() if v not in (None, "", [], {}))
        if geometry.get("type") == "Point" and len(coords) >= 2:
            shape = f'<Point><coordinates>{coords[0]},{coords[1]},0</coordinates></Point>'
        elif geometry.get("type") == "LineString":
            values = " ".join(f"{p[0]},{p[1]},0" for p in coords if len(p) >= 2)
            shape = f'<LineString><tessellate>1</tessellate><coordinates>{values}</coordinates></LineString>'
        else:
            continue
        marks.append(f'<Placemark><name>{escape(str(row["name"]))}</name><description>{escape(str(row["code"]) + " | " + str(row["asset_type"]) + " | " + desc)}</description>{shape}</Placemark>')
    kml = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Sem Limite - Engenharia de Rede</name>' + "".join(marks) + '</Document></kml>'
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("doc.kml", kml)
    buffer.seek(0)
    from fastapi.responses import StreamingResponse
    return StreamingResponse(buffer, media_type="application/vnd.google-earth.kmz",
        headers={"Content-Disposition": 'attachment; filename="sem-limite-engenharia.kmz"'})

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
            da.display_name AS switch_a_name, pa.port_name AS sfp_a_port,
            db.display_name AS switch_b_name, pb.port_name AS sfp_b_port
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
