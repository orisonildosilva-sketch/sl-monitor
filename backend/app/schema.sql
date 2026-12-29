-- SL Monitor / SEM LIMITE NETMAP
-- Backbone IP, switches, portas, cabos e topologia.
-- Aplicar primeiro em DEV. Requer PostgreSQL 16 e PostGIS 3.x.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Usuários, perfis e controle de sessão do painel web.
CREATE TABLE IF NOT EXISTS app_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(40) NOT NULL,
  display_name varchar(100) NOT NULL,
  password_hash text NOT NULL,
  role varchar(20) NOT NULL DEFAULT 'operator'
    CHECK (role IN ('admin','operator','viewer')),
  active boolean NOT NULL DEFAULT true,
  token_version integer NOT NULL DEFAULT 1,
  failed_login_attempts integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_app_users_username_ci ON app_users(lower(username));
CREATE INDEX IF NOT EXISTS ix_app_users_active_role ON app_users(active,role);

CREATE TABLE IF NOT EXISTS auth_audit_log (
  id bigserial PRIMARY KEY,
  username varchar(40),
  action varchar(40) NOT NULL,
  success boolean NOT NULL,
  source_ip inet,
  details text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_auth_audit_log_created ON auth_audit_log(created_at DESC);

CREATE TABLE IF NOT EXISTS sites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL UNIQUE,
  name varchar(160) NOT NULL,
  site_type varchar(30) NOT NULL DEFAULT 'POP'
    CHECK (site_type IN ('POP','DATA_CENTER','TOWER','OTHER')),
  address text,
  geom geography(Point,4326),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS network_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  zabbix_hostid varchar(80) UNIQUE,
  hostname varchar(160) NOT NULL,
  display_name varchar(160) NOT NULL,
  vendor varchar(60),
  model varchar(100),
  device_type varchar(30) NOT NULL
    CHECK (device_type IN ('ROUTER','SWITCH','OLT','DWDM','RADIO','OTHER')),
  management_ip inet,
  firmware_version varchar(100),
  monitoring_enabled boolean NOT NULL DEFAULT true,
  inventory_status varchar(20) NOT NULL DEFAULT 'ACTIVE'
    CHECK (inventory_status IN ('ACTIVE','MAINTENANCE','RETIRED')),
  last_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_network_devices_site ON network_devices(site_id);
CREATE INDEX IF NOT EXISTS ix_network_devices_ip ON network_devices(management_ip);

CREATE TABLE IF NOT EXISTS device_ports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES network_devices(id) ON DELETE CASCADE,
  if_index integer,
  port_name varchar(100) NOT NULL,
  description text,
  port_type varchar(30) NOT NULL DEFAULT 'ETHERNET',
  admin_status varchar(20) NOT NULL DEFAULT 'UNKNOWN'
    CHECK (admin_status IN ('UP','DOWN','UNKNOWN')),
  oper_status varchar(20) NOT NULL DEFAULT 'UNKNOWN'
    CHECK (oper_status IN ('UP','DOWN','DORMANT','UNKNOWN')),
  speed_bps bigint,
  duplex varchar(20),
  mac_address macaddr,
  zabbix_item_rx varchar(100),
  zabbix_item_tx varchar(100),
  last_change_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(device_id, port_name),
  UNIQUE(device_id, if_index)
);

CREATE TABLE IF NOT EXISTS backbone_rings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL UNIQUE,
  name varchar(160) NOT NULL,
  description text,
  ring_status varchar(20) NOT NULL DEFAULT 'PLANNED'
    CHECK (ring_status IN ('PLANNED','ACTIVE','DEGRADED','DOWN','MAINTENANCE')),
  geom geometry(LineString,4326),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS backbone_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  ring_id uuid REFERENCES backbone_rings(id) ON DELETE SET NULL,
  site_a_id uuid NOT NULL REFERENCES sites(id),
  site_b_id uuid NOT NULL REFERENCES sites(id),
  device_a_id uuid REFERENCES network_devices(id) ON DELETE SET NULL,
  port_a_id uuid REFERENCES device_ports(id) ON DELETE SET NULL,
  device_b_id uuid REFERENCES network_devices(id) ON DELETE SET NULL,
  port_b_id uuid REFERENCES device_ports(id) ON DELETE SET NULL,
  medium varchar(20) NOT NULL DEFAULT 'FIBER'
    CHECK (medium IN ('FIBER','RADIO','ETHERNET','OTHER')),
  capacity_bps bigint,
  protocol varchar(40),
  is_protected boolean NOT NULL DEFAULT false,
  operational_status varchar(20) NOT NULL DEFAULT 'UNKNOWN'
    CHECK (operational_status IN ('UP','DEGRADED','DOWN','UNKNOWN','MAINTENANCE')),
  route_geom geometry(LineString,4326),
  source_reference varchar(120),
  validated_on_site boolean NOT NULL DEFAULT false,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (site_a_id <> site_b_id)
);
CREATE INDEX IF NOT EXISTS ix_backbone_links_ring ON backbone_links(ring_id);
CREATE INDEX IF NOT EXISTS ix_backbone_links_geom ON backbone_links USING gist(route_geom);

CREATE TABLE IF NOT EXISTS fiber_cables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  cable_type varchar(40),
  fiber_count integer NOT NULL CHECK (fiber_count IN (6,12,24,36,48,60,72,96,144,288)),
  length_m numeric(12,2),
  route_geom geometry(LineString,4326),
  origin_site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  destination_site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  validated_on_site boolean NOT NULL DEFAULT false,
  status varchar(20) NOT NULL DEFAULT 'PLANNED'
    CHECK (status IN ('PLANNED','INSTALLED','MAINTENANCE','DAMAGED','RETIRED')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_fiber_cables_geom ON fiber_cables USING gist(route_geom);
-- Compatibilidade com capacidades de cabo usadas no inventário atual e com registros antigos.
ALTER TABLE fiber_cables DROP CONSTRAINT IF EXISTS fiber_cables_fiber_count_check;
ALTER TABLE fiber_cables ADD CONSTRAINT fiber_cables_fiber_count_check
  CHECK (fiber_count IN (6,12,24,36,48,60,72,96,144,288));
ALTER TABLE fiber_cables DROP CONSTRAINT IF EXISTS fiber_cables_status_check;
ALTER TABLE fiber_cables ADD CONSTRAINT fiber_cables_status_check
  CHECK (status IN ('PLANNED','INSTALLED','MAINTENANCE','DAMAGED','RETIRED'));

CREATE TABLE IF NOT EXISTS fiber_strands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cable_id uuid NOT NULL REFERENCES fiber_cables(id) ON DELETE CASCADE,
  fiber_number integer NOT NULL,
  color_name varchar(30) NOT NULL,
  tube_number integer,
  usage_status varchar(20) NOT NULL DEFAULT 'AVAILABLE'
    CHECK (usage_status IN ('AVAILABLE','IN_USE','RESERVED','DAMAGED','UNKNOWN')),
  attenuation_db numeric(7,3),
  notes text,
  UNIQUE(cable_id, fiber_number),
  CHECK (fiber_number > 0)
);

CREATE TABLE IF NOT EXISTS topology_neighbors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  local_port_id uuid NOT NULL REFERENCES device_ports(id) ON DELETE CASCADE,
  remote_device_id uuid REFERENCES network_devices(id) ON DELETE SET NULL,
  remote_port_name varchar(100),
  protocol varchar(20) NOT NULL DEFAULT 'LLDP',
  chassis_id varchar(120),
  discovered_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(local_port_id, remote_device_id, remote_port_name, protocol)
);

CREATE TABLE IF NOT EXISTS monitoring_samples (
  id bigserial PRIMARY KEY,
  device_id uuid REFERENCES network_devices(id) ON DELETE CASCADE,
  port_id uuid REFERENCES device_ports(id) ON DELETE CASCADE,
  metric_key varchar(100) NOT NULL,
  metric_value double precision,
  unit varchar(20),
  observed_at timestamptz NOT NULL,
  source varchar(30) NOT NULL DEFAULT 'ZABBIX'
);
CREATE INDEX IF NOT EXISTS ix_monitoring_samples_port_time
  ON monitoring_samples(port_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS ix_monitoring_samples_device_time
  ON monitoring_samples(device_id, observed_at DESC);

-- Contadores SNMP IF-MIB brutos e taxas calculadas sem perda de precisão de 64 bits.
CREATE TABLE IF NOT EXISTS interface_traffic_samples (
  id bigserial PRIMARY KEY,
  device_id uuid NOT NULL REFERENCES network_devices(id) ON DELETE CASCADE,
  port_id uuid REFERENCES device_ports(id) ON DELETE SET NULL,
  zabbix_itemid varchar(100) NOT NULL,
  if_index integer,
  direction varchar(2) NOT NULL CHECK (direction IN ('RX','TX')),
  counter_bits smallint NOT NULL CHECK (counter_bits IN (32,64)),
  counter_value numeric(30,0) NOT NULL,
  rate_bps numeric(30,6),
  rate_status varchar(20) NOT NULL DEFAULT 'WARMUP'
    CHECK (rate_status IN ('WARMUP','VALID','STALE','RESET','INVALID_INTERVAL')),
  observed_at timestamptz NOT NULL,
  source varchar(30) NOT NULL DEFAULT 'ZABBIX',
  UNIQUE(device_id,zabbix_itemid,observed_at)
);
ALTER TABLE interface_traffic_samples
  ALTER COLUMN rate_bps TYPE numeric(30,6);
CREATE INDEX IF NOT EXISTS ix_interface_traffic_port_time
  ON interface_traffic_samples(port_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS ix_interface_traffic_device_time
  ON interface_traffic_samples(device_id,observed_at DESC);

CREATE TABLE IF NOT EXISTS network_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zabbix_eventid varchar(100) UNIQUE,
  device_id uuid REFERENCES network_devices(id) ON DELETE SET NULL,
  port_id uuid REFERENCES device_ports(id) ON DELETE SET NULL,
  severity varchar(20) NOT NULL DEFAULT 'INFO',
  event_status varchar(20) NOT NULL DEFAULT 'OPEN'
    CHECK (event_status IN ('OPEN','ACKNOWLEDGED','RESOLVED')),
  title varchar(240) NOT NULL,
  details text,
  occurred_at timestamptz NOT NULL,
  recovered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE network_events
  ADD COLUMN IF NOT EXISTS zabbix_triggerid varchar(100);
CREATE INDEX IF NOT EXISTS ix_network_events_trigger_status
  ON network_events(zabbix_triggerid,event_status);
CREATE INDEX IF NOT EXISTS ix_network_events_status_time
  ON network_events(event_status, occurred_at DESC);

CREATE TABLE IF NOT EXISTS discovery_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source varchar(30) NOT NULL,
  status varchar(20) NOT NULL CHECK (status IN ('RUNNING','SUCCESS','FAILED')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  devices_found integer NOT NULL DEFAULT 0,
  neighbors_found integer NOT NULL DEFAULT 0,
  error_message text
);

COMMENT ON TABLE backbone_links IS 'Enlaces lógicos do backbone entre POPs, com portas nas duas pontas.';
COMMENT ON COLUMN backbone_links.route_geom IS 'Geometria real da rota; não gerar linhas retas automaticamente entre POPs.';
COMMENT ON COLUMN fiber_cables.route_geom IS 'Traçado físico validado ou explicitamente marcado como não validado.';
COMMENT ON TABLE topology_neighbors IS 'Vizinhança descoberta por LLDP ou protocolo equivalente; requer validação antes de virar enlace físico.';


-- Camada geográfica de engenharia FTTx e enlaces ponto a ponto.
CREATE TABLE IF NOT EXISTS network_map_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  asset_type varchar(30) NOT NULL CHECK (asset_type IN
    ('POP','OLT','CTO','SPLITTER','FIBER_CABLE','PTP_LINK','RADIO','CUSTOMER','MANHOLE','OTHER')),
  geom geometry(Geometry,4326) NOT NULL,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_network_map_assets_geom ON network_map_assets USING gist(geom);
CREATE INDEX IF NOT EXISTS ix_network_map_assets_type ON network_map_assets(asset_type);
-- Unifica os tipos aceitos pelo backend, importador KMZ e inventário geográfico.
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS network_map_assets_asset_type_check;
ALTER TABLE network_map_assets ADD CONSTRAINT network_map_assets_asset_type_check
  CHECK (asset_type IN
    ('POP','OLT','CTO','SPLITTER','FIBER_CABLE','PTP_LINK','RADIO','CUSTOMER',
     'MANHOLE','MPLS_DEVICE','DIO','CEO','SUB','OTHER'));

CREATE TABLE IF NOT EXISTS network_engineering_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_type varchar(20) NOT NULL CHECK (document_type IN ('FTTX','PTP','BACKBONE','GENERAL')),
  title varchar(180) NOT NULL,
  asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_network_engineering_documents_type ON network_engineering_documents(document_type);


-- Inventário físico detalhado de fibra óptica.
CREATE TABLE IF NOT EXISTS fiber_inventory_cables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  cable_type varchar(60) NOT NULL DEFAULT 'ASU/ADSS',
  fiber_count integer NOT NULL CHECK (fiber_count IN (6,12,24,36,48,60,72,96,144,288)),
  origin text,
  destination text,
  status varchar(20) NOT NULL DEFAULT 'INSTALLED'
    CHECK (status IN ('PLANNED','INSTALLED','MAINTENANCE','DAMAGED','RETIRED')),
  length_m numeric(12,2),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS fiber_splice_boxes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  box_type varchar(30) NOT NULL DEFAULT 'EMENDA',
  capacity integer NOT NULL DEFAULT 24 CHECK (capacity > 0),
  location_description text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS fiber_fusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  box_id uuid NOT NULL REFERENCES fiber_splice_boxes(id) ON DELETE CASCADE,
  cable_a_id uuid NOT NULL REFERENCES fiber_inventory_cables(id) ON DELETE CASCADE,
  fiber_a integer NOT NULL CHECK (fiber_a > 0),
  cable_b_id uuid NOT NULL REFERENCES fiber_inventory_cables(id) ON DELETE CASCADE,
  fiber_b integer NOT NULL CHECK (fiber_b > 0),
  attenuation_db numeric(7,3),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cable_a_id <> cable_b_id OR fiber_a <> fiber_b)
);
CREATE INDEX IF NOT EXISTS ix_fiber_fusions_box ON fiber_fusions(box_id);
CREATE TABLE IF NOT EXISTS fiber_splitter_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  ratio varchar(10) NOT NULL CHECK (ratio IN ('1:2','1:4','1:8','1:16','1:32','1:64')),
  input_description text,
  output_count integer NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Enlaces ópticos ponto a ponto e identificação dos módulos SFP.
CREATE TABLE IF NOT EXISTS fiber_optical_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  site_a_id uuid NOT NULL REFERENCES sites(id),
  site_b_id uuid NOT NULL REFERENCES sites(id),
  device_a_id uuid NOT NULL REFERENCES network_devices(id),
  port_a_id uuid NOT NULL REFERENCES device_ports(id),
  device_b_id uuid NOT NULL REFERENCES network_devices(id),
  port_b_id uuid NOT NULL REFERENCES device_ports(id),
  capacity_mbps bigint,
  fiber_number integer CHECK (fiber_number IS NULL OR fiber_number > 0),
  fiber_color varchar(30),
  module_type_a varchar(40), module_type_b varchar(40),
  module_speed_a varchar(30), module_speed_b varchar(30),
  module_vendor_a varchar(80), module_vendor_b varchar(80),
  wavelength_nm_a integer CHECK (wavelength_nm_a IS NULL OR wavelength_nm_a > 0),
  wavelength_nm_b integer CHECK (wavelength_nm_b IS NULL OR wavelength_nm_b > 0),
  operational_status varchar(20) NOT NULL DEFAULT 'PLANNED'
    CHECK (operational_status IN ('PLANNED','UP','DEGRADED','DOWN','MAINTENANCE','RETIRED')),
  asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  rx_itemid_a varchar(100),
  rx_itemid_b varchar(100),
  degraded_threshold_a double precision,
  critical_threshold_a double precision,
  degraded_threshold_b double precision,
  critical_threshold_b double precision,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (site_a_id <> site_b_id),
  CHECK (device_a_id <> device_b_id),
  CHECK (port_a_id <> port_b_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_fiber_optical_link_port_a_active
  ON fiber_optical_links(port_a_id) WHERE operational_status <> 'RETIRED';
CREATE UNIQUE INDEX IF NOT EXISTS ux_fiber_optical_link_port_b_active
  ON fiber_optical_links(port_b_id) WHERE operational_status <> 'RETIRED';
CREATE INDEX IF NOT EXISTS ix_fiber_optical_links_sites ON fiber_optical_links(site_a_id, site_b_id);

CREATE OR REPLACE FUNCTION prevent_sfp_port_reuse() RETURNS trigger AS $$
BEGIN
  IF NEW.operational_status <> 'RETIRED' AND EXISTS (
    SELECT 1 FROM fiber_optical_links old
    WHERE old.id <> COALESCE(NEW.id, gen_random_uuid())
      AND old.operational_status <> 'RETIRED'
      AND (old.port_a_id IN (NEW.port_a_id, NEW.port_b_id)
        OR old.port_b_id IN (NEW.port_a_id, NEW.port_b_id))
  ) THEN RAISE EXCEPTION 'SFP_PORT_ALREADY_ASSIGNED'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_prevent_sfp_port_reuse ON fiber_optical_links;
CREATE TRIGGER trg_prevent_sfp_port_reuse
BEFORE INSERT OR UPDATE OF port_a_id, port_b_id, operational_status
ON fiber_optical_links FOR EACH ROW EXECUTE FUNCTION prevent_sfp_port_reuse();


-- Último snapshot recebido do conector local, preservado entre reinicializações da API.
CREATE TABLE IF NOT EXISTS connector_state (
  id smallint PRIMARY KEY CHECK (id = 1),
  report jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Compatibilidade: adiciona as colunas de monitoramento em bancos já existentes.
ALTER TABLE fiber_optical_links
  ADD COLUMN IF NOT EXISTS asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rx_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS rx_itemid_b varchar(100),
  ADD COLUMN IF NOT EXISTS degraded_threshold_a double precision,
  ADD COLUMN IF NOT EXISTS critical_threshold_a double precision,
  ADD COLUMN IF NOT EXISTS degraded_threshold_b double precision,
  ADD COLUMN IF NOT EXISTS critical_threshold_b double precision;
CREATE INDEX IF NOT EXISTS ix_fiber_optical_links_asset ON fiber_optical_links(asset_id);
ALTER TABLE fiber_optical_links
  ADD COLUMN IF NOT EXISTS tx_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS tx_itemid_b varchar(100),
  ADD COLUMN IF NOT EXISTS temperature_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS temperature_itemid_b varchar(100),
  ADD COLUMN IF NOT EXISTS voltage_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS voltage_itemid_b varchar(100),
  ADD COLUMN IF NOT EXISTS bias_current_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS bias_current_itemid_b varchar(100);



-- Topologia física validada do backbone: conexão entre ativos, portas e fibras.
CREATE TABLE IF NOT EXISTS backbone_physical_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(60) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  connection_type varchar(20) NOT NULL DEFAULT 'FIBER'
    CHECK (connection_type IN ('FIBER','PATCH','SPLICE','OTHER')),
  from_asset_id uuid NOT NULL REFERENCES network_map_assets(id) ON DELETE CASCADE,
  from_port varchar(100),
  from_fiber integer CHECK (from_fiber IS NULL OR from_fiber > 0),
  to_asset_id uuid NOT NULL REFERENCES network_map_assets(id) ON DELETE CASCADE,
  to_port varchar(100),
  to_fiber integer CHECK (to_fiber IS NULL OR to_fiber > 0),
  cable_asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  fiber_cable_id uuid REFERENCES fiber_inventory_cables(id) ON DELETE SET NULL,
  validation_status varchar(20) NOT NULL DEFAULT 'PENDING'
    CHECK (validation_status IN ('PENDING','FIELD_VALIDATED','INFERRED')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (from_asset_id <> to_asset_id)
);
CREATE INDEX IF NOT EXISTS ix_backbone_physical_from ON backbone_physical_connections(from_asset_id);
CREATE INDEX IF NOT EXISTS ix_backbone_physical_to ON backbone_physical_connections(to_asset_id);
CREATE INDEX IF NOT EXISTS ix_backbone_physical_cable ON backbone_physical_connections(cable_asset_id);

-- Histórico de alarmes de fibra gerados pelas transições do monitoramento óptico.
CREATE TABLE IF NOT EXISTS fiber_fault_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  optical_link_id uuid NOT NULL REFERENCES fiber_optical_links(id) ON DELETE CASCADE,
  asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  severity varchar(20) NOT NULL CHECK (severity IN ('WARNING','CRITICAL')),
  event_status varchar(20) NOT NULL DEFAULT 'OPEN'
    CHECK (event_status IN ('OPEN','ACKNOWLEDGED','RESOLVED')),
  fiber_status varchar(20) NOT NULL CHECK (fiber_status IN ('DEGRADED','DOWN')),
  reason text NOT NULL,
  rx_a double precision,
  rx_b double precision,
  started_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_fiber_fault_events_status_time
  ON fiber_fault_events(event_status, started_at DESC);
CREATE INDEX IF NOT EXISTS ix_fiber_fault_events_asset_time
  ON fiber_fault_events(asset_id, started_at DESC);

-- Cadastro operacional de pontos FTTx que antes existiam somente como elementos do mapa.
CREATE TABLE IF NOT EXISTS fttx_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(100) NOT NULL UNIQUE,
  name varchar(180) NOT NULL,
  asset_type varchar(20) NOT NULL CHECK (asset_type IN ('CTO','CUSTOMER','MANHOLE')),
  status varchar(20) NOT NULL DEFAULT 'PLANNED'
    CHECK (status IN ('PLANNED','ACTIVE','MAINTENANCE','INACTIVE')),
  capacity_ports integer CHECK (capacity_ports IS NULL OR capacity_ports > 0),
  address text,
  service_reference varchar(100),
  notes text,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_fttx_inventory_type_status
  ON fttx_inventory(asset_type,status);

-- Vínculos explícitos entre o mapa de engenharia e os cadastros operacionais legados.
-- Mantém os registros originais e permite reconciliar sem duplicar nem apagar dados.
ALTER TABLE network_map_assets
  ADD COLUMN IF NOT EXISTS site_id uuid REFERENCES sites(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS device_id uuid REFERENCES network_devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fiber_inventory_cable_id uuid REFERENCES fiber_inventory_cables(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fiber_route_cable_id uuid REFERENCES fiber_cables(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS splice_box_id uuid REFERENCES fiber_splice_boxes(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS splitter_id uuid REFERENCES fiber_splitter_inventory(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS backbone_link_id uuid REFERENCES backbone_links(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS optical_link_id uuid REFERENCES fiber_optical_links(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS fttx_inventory_id uuid REFERENCES fttx_inventory(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_site ON network_map_assets(site_id) WHERE site_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_device ON network_map_assets(device_id) WHERE device_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_inventory_cable ON network_map_assets(fiber_inventory_cable_id) WHERE fiber_inventory_cable_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_route_cable ON network_map_assets(fiber_route_cable_id) WHERE fiber_route_cable_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_splice_box ON network_map_assets(splice_box_id) WHERE splice_box_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_splitter ON network_map_assets(splitter_id) WHERE splitter_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_backbone_link ON network_map_assets(backbone_link_id) WHERE backbone_link_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_optical_link ON network_map_assets(optical_link_id) WHERE optical_link_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_map_asset_fttx_inventory ON network_map_assets(fttx_inventory_id) WHERE fttx_inventory_id IS NOT NULL;

ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_site_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_site_type
  CHECK (site_id IS NULL OR asset_type='POP');
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_device_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_device_type
  CHECK (device_id IS NULL OR asset_type IN ('OLT','RADIO','MPLS_DEVICE','OTHER'));
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_fiber_inventory_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_fiber_inventory_type
  CHECK ((fiber_inventory_cable_id IS NULL AND fiber_route_cable_id IS NULL) OR asset_type='FIBER_CABLE');
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_splice_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_splice_type
  CHECK (splice_box_id IS NULL OR asset_type IN ('CEO','SUB','DIO'));
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_splitter_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_splitter_type
  CHECK (splitter_id IS NULL OR asset_type='SPLITTER');
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_backbone_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_backbone_type
  CHECK ((backbone_link_id IS NULL AND optical_link_id IS NULL) OR asset_type='PTP_LINK');
ALTER TABLE network_map_assets DROP CONSTRAINT IF EXISTS ck_map_asset_fttx_type;
ALTER TABLE network_map_assets ADD CONSTRAINT ck_map_asset_fttx_type
  CHECK (fttx_inventory_id IS NULL OR asset_type IN ('CTO','CUSTOMER','MANHOLE'));

-- Backfill seguro: somente códigos/IDs explicitamente iguais e correspondência 1:1.
UPDATE network_map_assets a SET site_id=s.id
  FROM sites s WHERE a.asset_type='POP' AND a.site_id IS NULL AND a.code=s.code;
UPDATE network_map_assets a SET fiber_inventory_cable_id=f.id
  FROM fiber_inventory_cables f
  WHERE a.asset_type='FIBER_CABLE' AND a.fiber_inventory_cable_id IS NULL AND a.code=f.code;
UPDATE network_map_assets a SET fiber_route_cable_id=f.id
  FROM fiber_cables f
  WHERE a.asset_type='FIBER_CABLE' AND a.fiber_route_cable_id IS NULL AND a.code=f.code;
UPDATE network_map_assets a SET splice_box_id=b.id
  FROM fiber_splice_boxes b
  WHERE a.asset_type IN ('CEO','SUB','DIO') AND a.splice_box_id IS NULL AND a.code=b.code;
UPDATE network_map_assets a SET splitter_id=s.id
  FROM fiber_splitter_inventory s
  WHERE a.asset_type='SPLITTER' AND a.splitter_id IS NULL AND a.code=s.code;
UPDATE network_map_assets a SET backbone_link_id=b.id
  FROM backbone_links b
  WHERE a.asset_type='PTP_LINK' AND a.backbone_link_id IS NULL AND a.code=b.code;
UPDATE network_map_assets a SET optical_link_id=o.id
  FROM fiber_optical_links o
  WHERE a.asset_type='PTP_LINK' AND a.optical_link_id IS NULL AND a.code=o.code;
UPDATE fiber_optical_links o SET asset_id=a.id
  FROM network_map_assets a
  WHERE a.optical_link_id=o.id AND o.asset_id IS NULL;
UPDATE network_map_assets a SET fttx_inventory_id=f.id
  FROM fttx_inventory f
  WHERE a.asset_type=f.asset_type AND a.asset_type IN ('CTO','CUSTOMER','MANHOLE')
    AND a.fttx_inventory_id IS NULL AND a.code=f.code;

WITH explicit_device_matches AS (
  SELECT a.id AS asset_id,d.id AS device_id,
    count(*) OVER (PARTITION BY a.id) AS asset_matches,
    count(*) OVER (PARTITION BY d.id) AS device_matches
  FROM network_map_assets a
  JOIN network_devices d ON
    (a.properties->>'device_id'=d.id::text OR
     (d.zabbix_hostid IS NOT NULL AND a.properties->>'zabbix_hostid'=d.zabbix_hostid))
  WHERE a.asset_type IN ('OLT','RADIO','MPLS_DEVICE','OTHER') AND a.device_id IS NULL
)
UPDATE network_map_assets a SET device_id=m.device_id
FROM explicit_device_matches m
WHERE a.id=m.asset_id AND m.asset_matches=1 AND m.device_matches=1;


-- SL Rádio: inventário e monitoramento wireless no PostgreSQL existente.
CREATE TABLE IF NOT EXISTS radio_sites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(50) NOT NULL UNIQUE,
 name varchar(160) NOT NULL, address text, latitude double precision, longitude double precision,
 tower_height_m numeric(8,2), notes text, status varchar(20) NOT NULL DEFAULT 'ACTIVE'
 CHECK(status IN ('ACTIVE','MAINTENANCE','INACTIVE')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(latitude IS NULL OR latitude BETWEEN -90 AND 90),
 CHECK(longitude IS NULL OR longitude BETWEEN -180 AND 180)
);
CREATE TABLE IF NOT EXISTS radio_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id uuid REFERENCES radio_sites(id) ON DELETE SET NULL,
 code varchar(60) NOT NULL UNIQUE, name varchar(160) NOT NULL,
 vendor varchar(20) NOT NULL CHECK(vendor IN ('MIMOSA','CAMBIUM','UBIQUITI')),
 model varchar(100) NOT NULL, family varchar(60), variant varchar(100), management_protocol varchar(30), role varchar(20) NOT NULL DEFAULT 'PTP'
 CHECK(role IN ('PTP','AP','SM','CPE')),
 management_ip inet, mac_address varchar(32), serial_number varchar(100), firmware varchar(100),
 latitude double precision, longitude double precision, antenna_height_m numeric(8,2),
 azimuth_deg numeric(7,2), frequency_mhz numeric(10,3), channel_width_mhz numeric(8,2),
 polarization varchar(20), status varchar(20) NOT NULL DEFAULT 'UNKNOWN'
 CHECK(status IN ('ONLINE','DEGRADED','OFFLINE','UNKNOWN','MAINTENANCE')),
 last_seen_at timestamptz, notes text, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(latitude IS NULL OR latitude BETWEEN -90 AND 90),
 CHECK(longitude IS NULL OR longitude BETWEEN -180 AND 180),
 CHECK(azimuth_deg IS NULL OR azimuth_deg BETWEEN 0 AND 360)
);
CREATE INDEX IF NOT EXISTS ix_radio_devices_site ON radio_devices(site_id);
CREATE INDEX IF NOT EXISTS ix_radio_devices_vendor_model ON radio_devices(vendor,model);
CREATE TABLE IF NOT EXISTS radio_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code varchar(60) NOT NULL UNIQUE,
 name varchar(180) NOT NULL, technology varchar(10) NOT NULL CHECK(technology IN ('PTP','PTMP')),
 device_a_id uuid NOT NULL REFERENCES radio_devices(id) ON DELETE RESTRICT,
 device_b_id uuid REFERENCES radio_devices(id) ON DELETE RESTRICT,
 ap_device_id uuid REFERENCES radio_devices(id) ON DELETE RESTRICT,
 distance_km numeric(10,3), capacity_mbps numeric(12,2), frequency_mhz numeric(10,3),
 channel_width_mhz numeric(8,2), geom geometry(LineString,4326),
 status varchar(20) NOT NULL DEFAULT 'UNKNOWN' CHECK(status IN ('ONLINE','DEGRADED','OFFLINE','UNKNOWN','MAINTENANCE')),
 notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(device_b_id IS NULL OR device_a_id <> device_b_id)
);
CREATE INDEX IF NOT EXISTS ix_radio_links_a ON radio_links(device_a_id);
CREATE INDEX IF NOT EXISTS ix_radio_links_b ON radio_links(device_b_id);
CREATE TABLE IF NOT EXISTS radio_samples (
 id bigserial PRIMARY KEY, device_id uuid REFERENCES radio_devices(id) ON DELETE CASCADE,
 link_id uuid REFERENCES radio_links(id) ON DELETE CASCADE,
 metric_key varchar(80) NOT NULL, metric_value double precision, unit varchar(20),
 source varchar(30) NOT NULL, quality varchar(20) NOT NULL DEFAULT 'VALID'
 CHECK(quality IN ('VALID','STALE','UNSUPPORTED','ERROR')),
 observed_at timestamptz NOT NULL DEFAULT now(), raw jsonb NOT NULL DEFAULT '{}'::jsonb,
 CHECK(device_id IS NOT NULL OR link_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_radio_samples_device_time ON radio_samples(device_id,observed_at DESC);
CREATE INDEX IF NOT EXISTS ix_radio_samples_link_time ON radio_samples(link_id,observed_at DESC);
CREATE TABLE IF NOT EXISTS radio_alarms (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), device_id uuid REFERENCES radio_devices(id) ON DELETE CASCADE,
 link_id uuid REFERENCES radio_links(id) ON DELETE CASCADE, code varchar(80) NOT NULL,
 severity varchar(15) NOT NULL CHECK(severity IN ('INFO','WARNING','CRITICAL')),
 message text NOT NULL, status varchar(15) NOT NULL DEFAULT 'OPEN'
 CHECK(status IN ('OPEN','ACKNOWLEDGED','CLOSED')),
 opened_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 acknowledged_by varchar(100), closed_at timestamptz,
 CHECK(device_id IS NOT NULL OR link_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS ix_radio_alarms_open ON radio_alarms(status,severity,opened_at DESC);
CREATE TABLE IF NOT EXISTS radio_documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), site_id uuid REFERENCES radio_sites(id) ON DELETE CASCADE,
 device_id uuid REFERENCES radio_devices(id) ON DELETE CASCADE,
 link_id uuid REFERENCES radio_links(id) ON DELETE CASCADE,
 document_type varchar(50) NOT NULL, title varchar(180) NOT NULL, reference text,
 notes text, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(num_nonnulls(site_id,device_id,link_id)=1)
);
CREATE TABLE IF NOT EXISTS radio_integrations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), vendor varchar(20) NOT NULL CHECK(vendor IN ('MIMOSA','CAMBIUM')),
 integration_type varchar(30) NOT NULL, name varchar(120) NOT NULL,
 base_url text, client_id varchar(200), enabled boolean NOT NULL DEFAULT false,
 status varchar(20) NOT NULL DEFAULT 'NOT_CONFIGURED'
 CHECK(status IN ('NOT_CONFIGURED','READY','CONNECTED','ERROR')),
 last_sync_at timestamptz, last_error text, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);

-- Identificação técnica detalhada por família/variante e método de gerenciamento.
ALTER TABLE radio_devices ADD COLUMN IF NOT EXISTS family varchar(60);
ALTER TABLE radio_devices ADD COLUMN IF NOT EXISTS variant varchar(100);
ALTER TABLE radio_devices ADD COLUMN IF NOT EXISTS management_protocol varchar(30);

-- SL Radio: amplia fabricantes sem remover registros existentes.
-- Idempotente para bancos DEV já inicializados antes do suporte Ubiquiti.
ALTER TABLE radio_devices DROP CONSTRAINT IF EXISTS radio_devices_vendor_check;
ALTER TABLE radio_devices ADD CONSTRAINT radio_devices_vendor_check
  CHECK (vendor IN ('MIMOSA','CAMBIUM','UBIQUITI'));
ALTER TABLE radio_integrations DROP CONSTRAINT IF EXISTS radio_integrations_vendor_check;
ALTER TABLE radio_integrations ADD CONSTRAINT radio_integrations_vendor_check
  CHECK (vendor IN ('MIMOSA','CAMBIUM','UBIQUITI'));



-- SL Radio: perfis planejados de configuração. Não executam comandos no equipamento.
CREATE TABLE IF NOT EXISTS radio_config_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 device_id uuid NOT NULL REFERENCES radio_devices(id) ON DELETE CASCADE,
 title varchar(140) NOT NULL,
 settings jsonb NOT NULL DEFAULT '{}'::jsonb,
 notes text,
 status varchar(16) NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','APPROVED','ARCHIVED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_radio_config_drafts_device_time
 ON radio_config_drafts(device_id,created_at DESC);


-- Histórico de alterações administrativas dos ativos do mapa (Gestão de Backbone).
CREATE TABLE IF NOT EXISTS network_asset_history (
 id bigserial PRIMARY KEY,
 asset_id uuid NOT NULL REFERENCES network_map_assets(id) ON DELETE CASCADE,
 username varchar(100) NOT NULL,
 action varchar(20) NOT NULL,
 changes jsonb NOT NULL DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_network_asset_history_asset_time
 ON network_asset_history(asset_id, created_at DESC);


-- Anexos persistentes da Gestão de Backbone, armazenados no PostgreSQL.
CREATE TABLE IF NOT EXISTS network_asset_attachments (
 id bigserial PRIMARY KEY,
 asset_id uuid NOT NULL REFERENCES network_map_assets(id) ON DELETE CASCADE,
 filename varchar(180) NOT NULL,
 content_type varchar(100) NOT NULL,
 file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 10485760),
 content bytea NOT NULL,
 uploaded_by varchar(100) NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_network_asset_attachments_asset_time
 ON network_asset_attachments(asset_id, created_at DESC);


-- SL Condomínios: CRM nativo do SL Monitor, com tabelas isoladas.
CREATE TABLE IF NOT EXISTS sl_condominiums (
 id bigserial PRIMARY KEY,name varchar(180) NOT NULL,document varchar(30),manager_name varchar(140),manager_phone varchar(40),manager_email varchar(180),address text,neighborhood varchar(120),city varchar(100) NOT NULL DEFAULT 'Guarulhos',state char(2) NOT NULL DEFAULT 'SP',latitude double precision CHECK(latitude IS NULL OR latitude BETWEEN -90 AND 90),longitude double precision CHECK(longitude IS NULL OR longitude BETWEEN -180 AND 180),units_count integer CHECK(units_count IS NULL OR units_count>=0),stage varchar(30) NOT NULL DEFAULT 'LEAD' CHECK(stage IN ('LEAD','CONTACTED','MEETING','PROPOSAL','NEGOTIATION','CUSTOMER','LOST')),interest varchar(30) NOT NULL DEFAULT 'INTERNET' CHECK(interest IN ('INTERNET','DEDICATED','CCTV','WIFI','FTTH','MULTIPLE','OTHER')),monthly_value numeric(12,2) CHECK(monthly_value IS NULL OR monthly_value>=0),notes text,assigned_to varchar(100),created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ix_sl_condominiums_stage ON sl_condominiums(stage,updated_at DESC);
CREATE TABLE IF NOT EXISTS sl_condominium_activities (id bigserial PRIMARY KEY,condominium_id bigint NOT NULL REFERENCES sl_condominiums(id) ON DELETE CASCADE,activity_type varchar(30) NOT NULL DEFAULT 'NOTE' CHECK(activity_type IN ('NOTE','CALL','MEETING','EMAIL','WHATSAPP','STAGE_CHANGE')),description text NOT NULL,created_by varchar(100) NOT NULL DEFAULT 'SL Monitor',created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ix_sl_condo_activities_time ON sl_condominium_activities(condominium_id,created_at DESC);
