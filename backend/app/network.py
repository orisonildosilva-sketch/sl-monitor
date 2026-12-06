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
              (SELECT count(*) FROM network_events WHERE event_status='OPEN') AS open_events""").fetchone()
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
      d.management_ip::text AS management_ip,d.inventory_status,d.last_seen_at,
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
              (site_id,hostname,display_name,vendor,model,device_type,management_ip)
              VALUES(%s,%s,%s,%s,%s,%s,%s)
              RETURNING id,hostname,display_name,vendor,model,device_type,management_ip::text AS management_ip""",
              (data.site_id,data.hostname,data.display_name,data.vendor,data.model,data.device_type,
               str(data.management_ip) if data.management_ip else None)).fetchone()
        return dict(row)
    except Exception as exc:
        raise HTTPException(409,f"Não foi possível cadastrar equipamento. Verifique POP e hostname. ({type(exc).__name__})")

@router.get("/devices/{device_id}/ports")
def list_device_ports(device_id:str):
    db_guard()
    with connection() as conn:
        rows=conn.execute("""SELECT id,if_index,port_name,description,port_type,
          admin_status,oper_status,speed_bps,duplex,last_change_at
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
async def import_google_earth(file: UploadFile = File(...), fiber_count: int = Query(default=24, description="Quantidade de fibras para cada linha importada")):
    """Importa pontos KML como POPs e LineStrings como cabos, sem criar geometrias artificiais."""
    import io, re, zipfile, xml.etree.ElementTree as ET
    from fastapi import File, UploadFile
    from fastapi.responses import JSONResponse

    if fiber_count not in (12,24,36,48,60,72):
        raise HTTPException(422, "Quantidade de fibras deve ser 12, 24, 36, 48, 60 ou 72.")
    uploaded = await file.read()
    if not uploaded or len(uploaded) > 20 * 1024 * 1024:
        raise HTTPException(413, "Arquivo vazio ou maior que 20 MB.")
    filename = (file.filename or "").lower()
    try:
        if filename.endswith(".kmz"):
            with zipfile.ZipFile(io.BytesIO(uploaded)) as archive:
                kml_names = [n for n in archive.namelist() if n.lower().endswith(".kml")]
                if not kml_names:
                    raise ValueError("KMZ não contém arquivo KML.")
                raw = archive.read(kml_names[0])
        elif filename.endswith(".kml"):
            raw = uploaded
        else:
            raise HTTPException(415, "Envie um arquivo .kml ou .kmz.")
        root = ET.fromstring(raw)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "Não foi possível ler o KML/KMZ. Verifique se o arquivo está íntegro.")

    def local(tag):
        return tag.rsplit("}", 1)[-1]
    def child_text(node, name):
        for el in node.iter():
            if local(el.tag) == name and el.text:
                return el.text.strip()
        return ""
    def coords_from_text(value):
        result=[]
        for token in (value or "").replace("\n"," ").split():
            parts=token.split(",")
            if len(parts) >= 2:
                lon=float(parts[0]); lat=float(parts[1])
                if -180 <= lon <= 180 and -90 <= lat <= 90:
                    result.append((lon,lat))
        return result
    def safe_code(value, fallback):
        value = re.sub(r"[^A-Za-z0-9]+", "-", value).strip("-").upper()[:45]
        return value or fallback

    points=[]; lines=[]; skipped=0
    for pm in (el for el in root.iter() if local(el.tag) == "Placemark"):
        name=child_text(pm,"name") or "Elemento importado"
        description=child_text(pm,"description")
        for geom in list(pm):
            kind=local(geom.tag)
            if kind == "Point":
                coords=coords_from_text(child_text(geom,"coordinates"))
                if coords: points.append((name,description,coords[0]))
                else: skipped += 1
            elif kind == "LineString":
                coords=coords_from_text(child_text(geom,"coordinates"))
                if len(coords) >= 2: lines.append((name,description,coords))
                else: skipped += 1
            elif kind in ("Polygon","MultiGeometry","Model"):
                for sub in geom.iter():
                    subkind=local(sub.tag)
                    if subkind == "Point":
                        coords=coords_from_text(child_text(sub,"coordinates"))
                        if coords: points.append((name,description,coords[0]))
                    elif subkind == "LineString":
                        coords=coords_from_text(child_text(sub,"coordinates"))
                        if len(coords) >= 2: lines.append((name,description,coords))
                if kind == "Polygon": skipped += 1

    imported_sites=[]; imported_cables=[]; duplicate_sites=0; duplicate_cables=0
    try:
        with connection() as conn:
            for index,(name,description,(lon,lat)) in enumerate(points,1):
                base=safe_code(name,f"POP-IMPORT-{index}")
                code=base; suffix=1
                while conn.execute("SELECT 1 FROM sites WHERE code=%s",(code,)).fetchone():
                    code=(base[:38] + f"-{suffix}")[:40]; suffix+=1
                conn.execute("""INSERT INTO sites(code,name,site_type,geom,notes)
                    VALUES(%s,%s,'POP',ST_SetSRID(ST_MakePoint(%s,%s),4326)::geography,%s)""",
                    (code,name[:160],lon,lat,("Importado de Google Earth. "+description)[:4000]))
                imported_sites.append(name)
            for index,(name,description,coords) in enumerate(lines,1):
                base=safe_code(name,f"CABO-IMPORT-{index}")
                code=base; suffix=1
                while conn.execute("SELECT 1 FROM fiber_cables WHERE code=%s",(code,)).fetchone():
                    code=(base[:53] + f"-{suffix}")[:60]; suffix+=1
                wkt="LINESTRING("+", ".join(f"{lon} {lat}" for lon,lat in coords)+")"
                conn.execute("""INSERT INTO fiber_cables(code,name,fiber_count,route_geom,status,notes)
                    VALUES(%s,%s,%s,ST_GeomFromText(%s,4326),'PLANNED',%s)""",
                    (code,name[:180],fiber_count,wkt,("Importado de Google Earth. "+description)[:4000]))
                imported_cables.append(name)
    except Exception as exc:
        raise HTTPException(503,f"Falha ao gravar importação. Confira banco e PostGIS. ({type(exc).__name__})")
    return {"ok":True,"arquivo":file.filename,"pontos_importados":len(imported_sites),
        "linhas_importadas":len(imported_cables),"elementos_ignorados":skipped,
        "quantidade_fibras_por_linha":fiber_count,"pops":imported_sites,"cabos":imported_cables,
        "aviso":"As linhas foram importadas como cabos planejados; associe origem/destino e valide em campo antes de tratá-las como enlaces operacionais."}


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
