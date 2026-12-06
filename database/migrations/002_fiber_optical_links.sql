-- Enlaces ópticos ponto a ponto e identificação dos módulos SFP.
-- Aplicar primeiro no banco DEV. As portas devem existir em device_ports.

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
  module_type_a varchar(40),
  module_type_b varchar(40),
  module_speed_a varchar(30),
  module_speed_b varchar(30),
  module_vendor_a varchar(80),
  module_vendor_b varchar(80),
  wavelength_nm_a integer CHECK (wavelength_nm_a IS NULL OR wavelength_nm_a > 0),
  wavelength_nm_b integer CHECK (wavelength_nm_b IS NULL OR wavelength_nm_b > 0),
  operational_status varchar(20) NOT NULL DEFAULT 'PLANNED'
    CHECK (operational_status IN ('PLANNED','UP','DEGRADED','DOWN','MAINTENANCE','RETIRED')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (site_a_id <> site_b_id),
  CHECK (device_a_id <> device_b_id),
  CHECK (port_a_id <> port_b_id)
);

-- Uma porta física só pode pertencer a um enlace não encerrado.
CREATE UNIQUE INDEX IF NOT EXISTS ux_fiber_optical_link_port_a_active
  ON fiber_optical_links(port_a_id)
  WHERE operational_status <> 'RETIRED';
CREATE UNIQUE INDEX IF NOT EXISTS ux_fiber_optical_link_port_b_active
  ON fiber_optical_links(port_b_id)
  WHERE operational_status <> 'RETIRED';
CREATE INDEX IF NOT EXISTS ix_fiber_optical_links_sites
  ON fiber_optical_links(site_a_id, site_b_id);
CREATE INDEX IF NOT EXISTS ix_fiber_optical_links_status
  ON fiber_optical_links(operational_status);

COMMENT ON TABLE fiber_optical_links IS
  'Enlace físico POP → switch → SFP → fibra → SFP → switch → POP.';

-- Impede que a mesma porta apareça em qualquer lado de outro enlace ativo.
CREATE OR REPLACE FUNCTION prevent_sfp_port_reuse() RETURNS trigger AS $$
BEGIN
  IF NEW.operational_status <> 'RETIRED' AND EXISTS (
    SELECT 1 FROM fiber_optical_links old
    WHERE old.id <> COALESCE(NEW.id, gen_random_uuid())
      AND old.operational_status <> 'RETIRED'
      AND (old.port_a_id IN (NEW.port_a_id, NEW.port_b_id)
        OR old.port_b_id IN (NEW.port_a_id, NEW.port_b_id))
  ) THEN
    RAISE EXCEPTION 'SFP_PORT_ALREADY_ASSIGNED';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_sfp_port_reuse ON fiber_optical_links;
CREATE TRIGGER trg_prevent_sfp_port_reuse
BEFORE INSERT OR UPDATE OF port_a_id, port_b_id, operational_status
ON fiber_optical_links
FOR EACH ROW EXECUTE FUNCTION prevent_sfp_port_reuse();
