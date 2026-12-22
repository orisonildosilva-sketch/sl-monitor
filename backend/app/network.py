"""Read/write API for backbone and switch inventory. No fabricated telemetry."""
from fastapi import APIRouter, HTTPException, Query, UploadFile, File
from pydantic import BaseModel, Field, IPvAnyAddress
from typing import Literal
from app.db import connection, database_configured

router=APIRouter(prefix="/api/v1/network", tags=["network"])

def db_guard():
    if not database_configured():
        raise HTTPException(503, "Banco não configurado: defina DATABASE_URL e aplique as migrações.")

class SiteIn(BaseModel):
    code:str=Field(min_length=1,max_length=40)
    name:str=Field(min_length=1,max_length=160)
    site_type:Literal["POP","DATA_CENTER","TOWER","OTHER"]="POP"
    address:str|None=None
    latitude:float|None=Field(default=None,ge=-90,le=90)
    longitude:float|None=Field(default=None,ge=-180,le=180)
    notes:str|None=None

class DeviceIn(BaseModel):
    hostname:str=Field(min_length=1,max_length=160)
    display_name:str=Field(min_length=1,max_length=160)
    device_type:Literal["ROUTER","SWITCH","OLT","DWDM","RADIO","OTHER"]
    site_id:str|None=None
    vendor:str|None=None
    model:str|None=None
    management_ip:IPvAnyAddress|None=None
    zabbix_hostid:str|None=Field(default=None,max_length=80)

class LinkIn(BaseModel):
    code:str=Field(min_length=1,max_length=60)
    name:str=Field(min_length=1,max_length=180)
    site_a_id:str
    site_b_id:str
    medium:Literal["FIBER","RADIO","ETHERNET","OTHER"]="FIBER"
    capacity_bps:int|None=Field(default=None,gt=0)
    ring_id:str|None=None
    is_protected:bool=False
    notes:str|None=None

@router.get("/events")
def list_network_events(
    status: str = Query(default="ACTIVE", pattern="^(ACTIVE|OPEN|ACKNOWLEDGED|RESOLVED|ALL)$"),
    severity: str | None = Query(default=None, pattern="^(INFO|WARNING|CRITICAL)$"),
    limit: int = Query(default=200, ge=1, le=1000),
    scope: str = Query(default="BACKBONE", pattern="^(BACKBONE|ALL)$"),
):
    """Lista alarmes gerais ou somente eventos confirmados do backbone."""
    db_guard()
    query = """SELECT * FROM (
        SELECT e.id,e.zabbix_eventid,e.zabbix_triggerid,e.severity,e.event_status,
            e.title,e.details,e.occurred_at,e.recovered_at,e.created_at,
            d.id AS device_id,d.display_name AS device_name,d.hostname,d.zabbix_hostid,
            p.id AS port_id,p.port_name,
            NULL::text AS optical_link_name,'ZABBIX'::text AS source_type
        FROM network_events e
        LEFT JOIN network_devices d ON d.id=e.device_id
        LEFT JOIN device_ports p ON p.id=e.port_id
        UNION ALL
        SELECT f.id,NULL::varchar AS zabbix_eventid,NULL::varchar AS zabbix_triggerid,
            f.severity,f.event_status,
            COALESCE(l.name,'Enlace óptico') || ' — ' || f.reason AS title,
            f.reason AS details,f.started_at AS occurred_at,f.resolved_at AS recovered_at,
            f.started_at AS created_at,
            NULL::uuid AS device_id,NULL::text AS device_name,NULL::text AS hostname,
            NULL::text AS zabbix_hostid,NULL::uuid AS port_id,NULL::text AS port_name,
            l.name AS optical_link_name,'OPTICAL_LINK'::text AS source_type
        FROM fiber_fault_events f
        LEFT JOIN fiber_optical_links l ON l.id=f.optical_link_id
    ) events
    WHERE 1=1"""
    args = []
    if status == "ACTIVE":
        query += " AND event_status IN ('OPEN','ACKNOWLEDGED')"
    elif status != "ALL":
        query += " AND event_status=%s"
        args.append(status)
    if severity:
        query += " AND severity=%s"
        args.append(severity)
    query += """ ORDER BY CASE WHEN event_status IN ('OPEN','ACKNOWLEDGED')
        THEN 0 ELSE 1 END, occurred_at DESC LIMIT %s"""
    args.append(limit)
    with connection() as conn:
        rows = conn.execute(query, args).fetchall()
        totals = conn.execute("""SELECT
            count(*) FILTER (WHERE event_status='OPEN')::int AS open,
            count(*) FILTER (WHERE event_status='ACKNOWLEDGED')::int AS acknowledged,
            count(*) FILTER (WHERE event_status='RESOLVED')::int AS resolved
            FROM (
                SELECT event_status FROM network_events
                UNION ALL
                SELECT event_status FROM fiber_fault_events
            ) all_events""").fetchone()
    items = [dict(row) for row in rows]
    if scope == "BACKBONE":
        # Classificação positiva: falhas dos enlaces ópticos cadastrados ou hosts
        # PE efetivamente pertencentes ao grupo MPLS recebido do Zabbix.
        import app.main as main_module
        report = main_module._latest_connector_report or {}
        mpls_pe_hostids = {
            str(host.get("hostid")) for host in report.get("hosts", [])
            if host.get("hostid") and main_module._mpls_pe_host(host)
        }
        items = [event for event in items if
                 event.get("source_type") == "OPTICAL_LINK" or
                 (event.get("zabbix_hostid") and str(event["zabbix_hostid"]) in mpls_pe_hostids)]
    return {"items": items, "count": len(items),
            "totals": dict(totals), "status_filter": status, "scope": scope,
            "classification": "MPLS + PE confirmado pelo grupo do Zabbix; falhas de enlaces ópticos cadastrados.",
            "notice": "Somente eventos confirmados como backbone são exibidos. Eventos sem associação confiável permanecem fora deste filtro; selecione Todos para consultá-los."}


@router.get("/monitoring/history")
def monitoring_history(device_id:str|None=None, metric_key:str|None=Query(default=None,max_length=100),
                       hours:int=Query(default=24,ge=1,le=720), limit:int=Query(default=2000,ge=1,le=10000)):
    """Historical numeric samples persisted from the Zabbix local connector."""
    db_guard()
    sql="""SELECT ms.id,ms.device_id,d.display_name,d.hostname,s.name AS pop_name,
      ms.metric_key,ms.metric_value,ms.unit,ms.observed_at,ms.source
      FROM monitoring_samples ms
      LEFT JOIN network_devices d ON d.id=ms.device_id
      LEFT JOIN sites s ON s.id=d.site_id
      WHERE ms.observed_at >= now() - (%s * interval '1 hour')"""
    args=[hours]
    if device_id:
        sql+=" AND ms.device_id=%s"; args.append(device_id)
    if metric_key:
        sql+=" AND ms.metric_key=%s"; args.append(metric_key)
    sql+=" ORDER BY ms.observed_at DESC LIMIT %s"; args.append(limit)
    with connection() as conn:
        rows=conn.execute(sql,args).fetchall()
    return {"items":[dict(r) for r in rows],"count":len(rows),"hours":hours,
            "notice":"Histórico disponível a partir da ativação da coleta persistente."}

@router.get("/status")
def network_status():
    db_guard()
    try:
        with connection() as conn:
            row=conn.execute("""SELECT
              (SELECT count(*) FROM sites) AS pops,
              (SELECT count(*) FROM network_devices WHERE inventory_status='ACTIVE') AS devices,
              (SELECT count(*) FROM device_ports) AS ports,
              (SELECT count(*) FROM backbone_links) AS links,
              (SELECT count(*) FROM backbone_rings) AS rings,
              (SELECT count(*) FROM network_events WHERE event_status IN ('OPEN','ACKNOWLEDGED')) AS open_events""").fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(503, f"Falha ao consultar banco: {type(exc).__name__}")

@router.get("/sites")
def list_sites():
    db_guard()
    with connection() as conn:
        rows=conn.execute("""SELECT id,code,name,site_type,address,
          ST_Y(geom::geometry) AS latitude, ST_X(geom::geometry) AS longitude,notes
          FROM sites ORDER BY name""").fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/sites",status_code=201)
def create_site(data:SiteIn):
    db_guard()
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO sites(code,name,site_type,address,geom,notes)
              VALUES(%s,%s,%s,%s,
              CASE WHEN %s IS NOT NULL AND %s IS NOT NULL
                THEN ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography ELSE NULL END,%s)
              RETURNING id,code,name,site_type,address,notes""",
              (data.code,data.name,data.site_type,data.address,data.longitude,data.latitude,
               data.longitude,data.latitude,data.notes)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409, f"Não foi possível cadastrar POP. Verifique código duplicado e dados. ({type(exc).__name__})")

@router.get("/devices")
def list_devices(site_id:str|None=None,device_type:str|None=None,q:str|None=Query(default=None,max_length=100)):
    db_guard()
    sql="""SELECT d.id,d.hostname,d.display_name,d.vendor,d.model,d.device_type,
      d.management_ip::text AS management_ip,d.zabbix_hostid,d.inventory_status,d.last_seen_at,
      s.id AS site_id,s.name AS site_name,
      (SELECT count(*) FROM device_ports p WHERE p.device_id=d.id) AS ports_total
      FROM network_devices d LEFT JOIN sites s ON s.id=d.site_id WHERE 1=1"""
    args=[]
    if site_id: sql+=" AND d.site_id=%s"; args.append(site_id)
    if device_type: sql+=" AND d.device_type=%s"; args.append(device_type)
    if q:
        sql+=" AND (d.hostname ILIKE %s OR d.display_name ILIKE %s OR d.management_ip::text ILIKE %s)"
        args.extend([f"%{q}%"]*3)
    sql+=" ORDER BY d.display_name"
    with connection() as conn: rows=conn.execute(sql,args).fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/devices",status_code=201)
def create_device(data:DeviceIn):
    db_guard()
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO network_devices
              (site_id,hostname,display_name,vendor,model,device_type,management_ip,zabbix_hostid)
              VALUES(%s,%s,%s,%s,%s,%s,%s,%s)
              RETURNING id,hostname,display_name,vendor,model,device_type,management_ip::text AS management_ip""",
              (data.site_id,data.hostname,data.display_name,data.vendor,data.model,data.device_type,
               str(data.management_ip) if data.management_ip else None,data.zabbix_hostid)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar equipamento. Verifique POP e hostname. ({type(exc).__name__})")


class DeviceUpdate(BaseModel):
    hostname:str=Field(min_length=1,max_length=160)
    display_name:str=Field(min_length=1,max_length=160)
    device_type:Literal["ROUTER","SWITCH","OLT","DWDM","RADIO","OTHER"]
    site_id:str|None=None
    vendor:str|None=None
    model:str|None=None
    management_ip:IPvAnyAddress|None=None
    zabbix_hostid:str|None=Field(default=None,max_length=80)

@router.put("/devices/{device_id}")
def update_device(device_id:str,data:DeviceUpdate):
    db_guard()
    try:
        with connection() as conn:
            row=conn.execute("""UPDATE network_devices SET
              site_id=%s,hostname=%s,display_name=%s,vendor=%s,model=%s,
              device_type=%s,management_ip=%s,zabbix_hostid=%s,updated_at=now()
              WHERE id=%s
              RETURNING id,site_id,hostname,display_name,vendor,model,device_type,
                management_ip::text AS management_ip,zabbix_hostid""",
              (data.site_id,data.hostname,data.display_name,data.vendor,data.model,
               data.device_type,str(data.management_ip) if data.management_ip else None,
               data.zabbix_hostid,device_id)).fetchone()
        if not row:
            raise HTTPException(404,"Equipamento não encontrado.")
        return dict(row)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível atualizar equipamento. ({type(exc).__name__})")

@router.get("/devices/{device_id}/ports")
def list_device_ports(device_id:str):
    db_guard()
    with connection() as conn:
        rows=conn.execute("""SELECT id,if_index,port_name,description,port_type,
          admin_status,oper_status,speed_bps,duplex,mac_address::text AS mac_address,
          zabbix_item_rx,zabbix_item_tx,last_change_at
          FROM device_ports WHERE device_id=%s ORDER BY port_name""",(device_id,)).fetchall()
    return {"items":[dict(r) for r in rows]}

@router.get("/links")
def list_links(ring_id:str|None=None):
    db_guard()
    sql="""SELECT l.id,l.code,l.name,l.medium,l.capacity_bps,l.is_protected,
      l.operational_status,l.validated_on_site,l.ring_id,
      a.id AS site_a_id,a.name AS site_a,b.id AS site_b_id,b.name AS site_b,
      ST_AsGeoJSON(l.route_geom)::json AS route_geojson
      FROM backbone_links l JOIN sites a ON a.id=l.site_a_id
      JOIN sites b ON b.id=l.site_b_id"""
    args=[]
    if ring_id: sql+=" WHERE l.ring_id=%s"; args.append(ring_id)
    sql+=" ORDER BY l.name"
    with connection() as conn: rows=conn.execute(sql,args).fetchall()
    return {"items":[dict(r) for r in rows]}

@router.post("/links",status_code=201)
def create_link(data:LinkIn):
    db_guard()
    if data.site_a_id==data.site_b_id:
        raise HTTPException(422,"As pontas A e B precisam ser POPs diferentes.")
    try:
        with connection() as conn:
            row=conn.execute("""INSERT INTO backbone_links
              (code,name,site_a_id,site_b_id,medium,capacity_bps,ring_id,is_protected,notes)
              VALUES(%s,%s,%s,%s,%s,%s,%s,%s,%s)
              RETURNING id,code,name,site_a_id,site_b_id,medium,capacity_bps,ring_id,is_protected""",
              (data.code,data.name,data.site_a_id,data.site_b_id,data.medium,data.capacity_bps,
               data.ring_id,data.is_protected,data.notes)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar enlace. Confira os POPs e o código. ({type(exc).__name__})")


class LinkUpdate(BaseModel):
    code:str=Field(min_length=1,max_length=60)
    name:str=Field(min_length=1,max_length=180)
    site_a_id:str
    site_b_id:str
    medium:Literal["FIBER","RADIO","ETHERNET","OTHER"]="FIBER"
    capacity_bps:int|None=Field(default=None,gt=0)
    ring_id:str|None=None
    is_protected:bool=False
    notes:str|None=None

@router.put("/links/{link_id}")
def update_link(link_id:str,data:LinkUpdate):
    db_guard()
    if data.site_a_id==data.site_b_id:
        raise HTTPException(422,"As pontas A e B precisam ser POPs diferentes.")
    try:
        with connection() as conn:
            row=conn.execute("""UPDATE backbone_links SET code=%s,name=%s,site_a_id=%s,site_b_id=%s,
              medium=%s,capacity_bps=%s,ring_id=%s,is_protected=%s,notes=%s,updated_at=now()
              WHERE id=%s RETURNING id,code,name,site_a_id,site_b_id,medium,capacity_bps,ring_id,is_protected""",
              (data.code,data.name,data.site_a_id,data.site_b_id,data.medium,data.capacity_bps,
               data.ring_id,data.is_protected,data.notes,link_id)).fetchone()
        if not row: raise HTTPException(404,"Enlace não encontrado.")
        return dict(row)
    except HTTPException: raise
    except Exception as exc: raise HTTPException(409,f"Não foi possível atualizar enlace. ({type(exc).__name__})")

@router.delete("/links/{link_id}")
def delete_link(link_id:str):
    db_guard()
    try:
        with connection() as conn:
            row=conn.execute("DELETE FROM backbone_links WHERE id=%s RETURNING id,code,name",(link_id,)).fetchone()
        if not row: raise HTTPException(404,"Enlace não encontrado.")
        return {"deleted":True,"item":dict(row)}
    except HTTPException: raise
    except Exception as exc: raise HTTPException(409,f"Não foi possível remover enlace. Verifique vínculos com anéis ou inventário. ({type(exc).__name__})")

@router.get("/rings")
def list_rings():
    db_guard()
    with connection() as conn:
        rows=conn.execute("""SELECT r.id,r.code,r.name,r.ring_status,
          count(l.id)::int AS links_total
          FROM backbone_rings r LEFT JOIN backbone_links l ON l.ring_id=r.id
          GROUP BY r.id ORDER BY r.name""").fetchall()
    return {"items":[dict(r) for r in rows]}


@router.post("/import/google-earth")
async def import_google_earth(file: UploadFile = File(...), fiber_count: int = Query(default=24, description="Quantidade padrão de fibras para cabos importados")):
    """Importa KML/KMZ preservando pastas, classificação, metadados e anexos; reimportação idempotente."""
    import hashlib, io, json, mimetypes, re, zipfile
    import xml.etree.ElementTree as ET

    if fiber_count not in (6,12,24,36,48,60,72,96,144,288):
        raise HTTPException(422, "Quantidade padrão de fibras inválida.")
    uploaded = await file.read()
    if not uploaded or len(uploaded) > 30 * 1024 * 1024:
        raise HTTPException(413, "Arquivo vazio ou maior que 30 MB.")
    filename = file.filename or "rede.kml"
    digest = hashlib.sha256(uploaded).hexdigest()
    try:
        attachments = []
        if filename.lower().endswith(".kmz"):
            with zipfile.ZipFile(io.BytesIO(uploaded)) as archive:
                entries = [x for x in archive.infolist() if not x.is_dir()]
                if sum(x.file_size for x in entries) > 80 * 1024 * 1024:
                    raise ValueError("Conteúdo descompactado excede o limite.")
                kmls = [x for x in entries if x.filename.lower().endswith(".kml")]
                if not kmls:
                    raise ValueError("KMZ sem KML.")
                raw = archive.read(kmls[0])
                for entry in entries:
                    if entry.filename != kmls[0].filename and not entry.filename.startswith("/") and ".." not in entry.filename.split("/"):
                        content = archive.read(entry)
                        attachments.append((entry.filename, mimetypes.guess_type(entry.filename)[0] or "application/octet-stream", content))
        elif filename.lower().endswith(".kml"):
            raw = uploaded
        else:
            raise HTTPException(415, "Envie um arquivo .kml ou .kmz.")
        root = ET.fromstring(raw)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "KML/KMZ inválido, corrompido ou com anexos acima do limite.")

    def local(tag):
        return tag.rsplit("}", 1)[-1]
    def direct_text(node, key):
        for child in list(node):
            if local(child.tag) == key:
                return "".join(child.itertext()).strip()
        return ""
    def coordinates(text):
        pts = []
        for token in (text or "").replace("\n", " ").split():
            parts = token.split(",")
            if len(parts) >= 2:
                lon, lat = float(parts[0]), float(parts[1])
                if -180 <= lon <= 180 and -90 <= lat <= 90:
                    pts.append([lon, lat])
        return pts
    def extended_data(pm):
        result = {}
        for el in pm.iter():
            if local(el.tag) == "Data":
                key = el.attrib.get("name")
                value = next((x.text for x in list(el) if local(x.tag) == "value"), None)
                if key:
                    result[key] = value
            elif local(el.tag) == "SimpleData" and el.attrib.get("name"):
                result[el.attrib["name"]] = el.text
        return result
    def classify(folder_path, geom_kind, name="", description="", ext=None):
        folder = (folder_path.split("/")[-1] if folder_path else "").upper()
        text = " ".join([folder, name or "", description or "",
                         " ".join(f"{k} {v or ''}" for k, v in (ext or {}).items())]).upper()
        if geom_kind == "LineString" or folder.startswith("CABO"):
            return "FIBER_CABLE" if geom_kind == "LineString" else "OTHER"
        if "POP" in folder or re.search(r"\bPOP\b", text): return "POP"
        if any(term in text for term in ("CEO", "CAIXA DE EMENDA", "CAIXA EMENDA", "SPLICE BOX")):
            return "CTO"
        if any(term in text for term in ("SUBTERRAN", "CAIXA SUB", "MANHOLE", "SUB")):
            return "MANHOLE"
        if "CTO" in text or "TERMINAL OPTICO" in text: return "CTO"
        return "OTHER"
    placemarks = []
    def walk(node, folder_path=""):
        for child in list(node):
            tag = local(child.tag)
            if tag == "Folder":
                folder_name = direct_text(child, "name") or "Sem pasta"
                walk(child, folder_path + "/" + folder_name)
            elif tag == "Placemark":
                name = direct_text(child, "name") or "Elemento sem nome"
                description = direct_text(child, "description")
                style_url = direct_text(child, "styleUrl")
                ext = extended_data(child)
                geometries = []
                for el in child.iter():
                    kind = local(el.tag)
                    if kind == "Point":
                        pts = coordinates(next((x.text or "" for x in el.iter() if local(x.tag) == "coordinates"), ""))
                        if pts: geometries.append({"type":"Point","coordinates":pts[0]})
                    elif kind == "LineString":
                        pts = coordinates(next((x.text or "" for x in el.iter() if local(x.tag) == "coordinates"), ""))
                        if len(pts) >= 2: geometries.append({"type":"LineString","coordinates":pts})
                for geom_no, geometry in enumerate(geometries, 1):
                    placemarks.append({"name":name,"description":description,"folder_path":folder_path or "/",
                        "style_url":style_url,"extended_data":ext,"geometry":geometry,"geometry_index":geom_no})
            elif tag not in ("Style", "StyleMap", "Schema"):
                walk(child, folder_path)
    walk(root)
    if not placemarks:
        raise HTTPException(422, "O arquivo não contém pontos ou linhas válidos.")
    source_meta = {"filename":filename,"sha256":digest,"placemarks":len(placemarks),
        "points":sum(1 for p in placemarks if p["geometry"]["type"]=="Point"),
        "lines":sum(1 for p in placemarks if p["geometry"]["type"]=="LineString"),
        "attachments":len(attachments)}
    imported = 0
    imported_points = 0
    imported_lines = 0
    updated = 0
    skipped = 0
    try:
        with connection() as conn:
            conn.execute("""CREATE TABLE IF NOT EXISTS network_kmz_sources (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sha256 char(64) NOT NULL UNIQUE,
                filename text NOT NULL, original_file bytea NOT NULL, metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
                imported_at timestamptz NOT NULL DEFAULT now())""")
            conn.execute("""CREATE TABLE IF NOT EXISTS network_kmz_attachments (
                id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_id uuid NOT NULL REFERENCES network_kmz_sources(id) ON DELETE CASCADE,
                path text NOT NULL, content_type text NOT NULL, content bytea NOT NULL,
                UNIQUE(source_id,path))""")
            source = conn.execute("""INSERT INTO network_kmz_sources(sha256,filename,original_file,metadata)
                VALUES(%s,%s,%s,%s::jsonb) ON CONFLICT(sha256) DO UPDATE SET filename=EXCLUDED.filename,
                metadata=EXCLUDED.metadata RETURNING id""",(digest,filename,uploaded,json.dumps(source_meta))).fetchone()
            source_id = source["id"]
            for path, content_type, content in attachments:
                conn.execute("""INSERT INTO network_kmz_attachments(source_id,path,content_type,content)
                    VALUES(%s,%s,%s,%s) ON CONFLICT(source_id,path) DO NOTHING""",
                    (source_id,path,content_type,content))
            for index, item in enumerate(placemarks, 1):
                geometry = item["geometry"]
                identity = hashlib.sha256((item["folder_path"]+"|"+item["name"]+"|"+json.dumps(geometry,sort_keys=True,separators=(",",":"))).encode("utf-8")).hexdigest()
                asset_type = classify(item["folder_path"],geometry["type"],item["name"],item["description"],item["extended_data"])
                props = {"source":"Google Earth KMZ","source_file":filename,"source_sha256":digest,
                    "source_id":identity,"original_folder":item["folder_path"],"original_name":item["name"],
                    "original_description":item["description"],"style_url":item["style_url"],
                    "extended_data":item["extended_data"],"geometry_index":item["geometry_index"],
                    "fiber_count":fiber_count if geometry["type"]=="LineString" else None,
                    "classification":item["folder_path"].split("/")[-1] if item["folder_path"]!="/" else "Raiz"}
                existing = conn.execute("SELECT id FROM network_map_assets WHERE properties->>'source_id'=%s",(identity,)).fetchone()
                if existing:
                    asset_row = conn.execute("""UPDATE network_map_assets SET name=%s,asset_type=%s,
                        geom=ST_SetSRID(ST_GeomFromGeoJSON(%s),4326),properties=properties||%s::jsonb,updated_at=now()
                        WHERE id=%s RETURNING id""",(item["name"][:180],asset_type,json.dumps(geometry),json.dumps(props),existing["id"])).fetchone()
                    updated += 1
                else:
                    code = f"KMZ-{identity[:20].upper()}"
                    asset_row = conn.execute("""INSERT INTO network_map_assets(code,name,asset_type,geom,properties)
                        VALUES(%s,%s,%s,ST_SetSRID(ST_GeomFromGeoJSON(%s),4326),%s::jsonb)
                        RETURNING id""",
                        (code,item["name"][:180],asset_type,json.dumps(geometry),json.dumps(props))).fetchone()
                    imported += 1
                    if geometry["type"] == "Point": imported_points += 1
                    elif geometry["type"] == "LineString": imported_lines += 1

                # Sincroniza caixas de emenda/subterrâneas com o inventário usado
                # pelo módulo de fusões. O código determinístico evita duplicatas.
                if geometry["type"] == "Point" and asset_type in {"CTO", "MANHOLE"}:
                    box_code = f"KMZ-{identity[:20].upper()}"
                    box_type = "CEO" if asset_type == "CTO" else "SUB"
                    capacity = 24
                    for key, value in item["extended_data"].items():
                        if re.search(r"capacidade|fibras|fiber", str(key), re.I):
                            try:
                                capacity = max(1, int(re.search(r"\d+", str(value)).group()))
                            except Exception:
                                pass
                    conn.execute("""INSERT INTO fiber_splice_boxes
                        (code,name,box_type,capacity,location_description,notes)
                        VALUES(%s,%s,%s,%s,%s,%s)
                        ON CONFLICT(code) DO UPDATE SET name=EXCLUDED.name,
                          box_type=EXCLUDED.box_type,capacity=EXCLUDED.capacity,
                          location_description=EXCLUDED.location_description,notes=EXCLUDED.notes""",
                        (box_code,item["name"][:180],box_type,capacity,item["folder_path"],
                         "Importado automaticamente do KMZ; source_id="+identity))
    except Exception as exc:
        raise HTTPException(503,f"Falha ao gravar importação KMZ no PostGIS. ({type(exc).__name__})")
    return {"ok":True,"arquivo":filename,"sha256":digest,"pontos_importados":imported_points,
        "linhas_importadas":imported_lines,
        "elementos_atualizados":updated,"elementos_ignorados":skipped,
        "total_elementos":len(placemarks),"anexos_preservados":len(attachments),
        "pastas":sorted({p["folder_path"] for p in placemarks}),
        "mensagem":"Dados importados no mapa de engenharia, com pasta e classificação de origem preservadas. Reimportações atualizam os mesmos elementos."}


@router.delete("/import/google-earth")
def remove_imported_google_earth():
    """Remove somente ativos e arquivos criados pelo importador KMZ/KML."""
    db_guard()
    with connection() as conn:
        refs = conn.execute("""SELECT count(*)::int AS total
            FROM backbone_physical_connections c
            JOIN network_map_assets a ON a.id=c.from_asset_id OR a.id=c.to_asset_id
            WHERE a.properties->>'source'='Google Earth KMZ'""").fetchone()
        if refs and refs["total"]:
            raise HTTPException(409, f"Existem {refs['total']} conexões físicas vinculadas a elementos importados. Remova ou reassocie esses vínculos antes de limpar os KMZ.")
        # Remove caixas sincronizadas do KMZ somente quando ainda não possuem fusões.
        conn.execute("""DELETE FROM fiber_splice_boxes b
            WHERE b.notes LIKE 'Importado automaticamente do KMZ; source_id=%'
              AND NOT EXISTS (SELECT 1 FROM fiber_fusions f WHERE f.box_id=b.id)""")
        deleted = conn.execute("""DELETE FROM network_map_assets
            WHERE properties->>'source'='Google Earth KMZ' RETURNING id""").fetchall()
        source_table = conn.execute("SELECT to_regclass('public.network_kmz_sources') AS table_name").fetchone()
        sources = conn.execute("DELETE FROM network_kmz_sources RETURNING id").fetchall() if source_table and source_table["table_name"] else []
    return {"ok": True, "assets_deleted": len(deleted), "sources_deleted": len(sources),
            "message": "Importações KMZ/KML removidas; demais registros preservados."}


@router.get("/export/google-earth.kmz")
def export_google_earth_kmz():
    """Exporta POPs e traçados físicos cadastrados; nunca cria rotas fictícias."""
    db_guard()
    import io, zipfile
    from xml.sax.saxutils import escape
    from fastapi.responses import StreamingResponse

    try:
        with connection() as conn:
            sites=conn.execute("""SELECT code,name,site_type,address,notes,
                ST_X(geom::geometry) AS lon, ST_Y(geom::geometry) AS lat
                FROM sites WHERE geom IS NOT NULL ORDER BY name""").fetchall()
            links=conn.execute("""SELECT l.code,l.name,l.medium,l.operational_status,
                l.validated_on_site,a.name AS site_a,b.name AS site_b,
                ST_AsText(l.route_geom) AS route_wkt
                FROM backbone_links l
                JOIN sites a ON a.id=l.site_a_id JOIN sites b ON b.id=l.site_b_id
                WHERE l.route_geom IS NOT NULL ORDER BY l.name""").fetchall()
            cables=conn.execute("""SELECT code,name,fiber_count,status,validated_on_site,
                ST_AsText(route_geom) AS route_wkt
                FROM fiber_cables WHERE route_geom IS NOT NULL ORDER BY name""").fetchall()

        def coordinates_from_wkt(wkt):
            if not wkt:
                return ""
            import re
            match=re.search(r"LINESTRING\s*\((.*)\)",wkt,re.I)
            if not match:
                return ""
            return " ".join(",".join(part.strip().split()[:2]) for part in match.group(1).split(","))

        marks=[]
        for s in sites:
            desc=" | ".join(str(v) for v in [s["code"],s["site_type"],s["address"],s["notes"]] if v)
            marks.append(f'<Placemark><name>{escape(str(s["name"]))}</name><description>{escape(desc)}</description><Point><coordinates>{s["lon"]},{s["lat"]},0</coordinates></Point></Placemark>')
        for l in links:
            coords=coordinates_from_wkt(l["route_wkt"])
            if not coords:
                continue
            desc=f'{l["site_a"]} → {l["site_b"]} | {l["medium"]} | Estado: {l["operational_status"]} | Validado em campo: {"Sim" if l["validated_on_site"] else "Não"}'
            marks.append(f'<Placemark><name>{escape(str(l["name"]))}</name><description>{escape(desc)}</description><LineString><tessellate>1</tessellate><coordinates>{coords}</coordinates></LineString></Placemark>')
        for c in cables:
            coords=coordinates_from_wkt(c["route_wkt"])
            if not coords:
                continue
            desc=f'{c["fiber_count"]} fibras | Estado: {c["status"]} | Validado em campo: {"Sim" if c["validated_on_site"] else "Não"}'
            marks.append(f'<Placemark><name>{escape(str(c["name"]))}</name><description>{escape(desc)}</description><LineString><tessellate>1</tessellate><coordinates>{coords}</coordinates></LineString></Placemark>')

        kml='<?xml version="1.0" encoding="UTF-8"?>' + '<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Sem Limite Telecom - Backbone</name>' + "".join(marks) + '</Document></kml>'
        buffer=io.BytesIO()
        with zipfile.ZipFile(buffer,"w",zipfile.ZIP_DEFLATED) as archive:
            archive.writestr("doc.kml",kml)
        buffer.seek(0)
        return StreamingResponse(buffer,media_type="application/vnd.google-earth.kmz",
            headers={"Content-Disposition":'attachment; filename="sem-limite-backbone.kmz"'})
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(503,f"Não foi possível gerar KMZ. Confira a migração do banco e PostGIS. ({type(exc).__name__})")
