-- Monitoramento automático de traçados geográficos por leituras RX SFP do Zabbix.
-- Idempotente; aplicar somente no ambiente DEV antes da validação operacional.
ALTER TABLE fiber_optical_links
  ADD COLUMN IF NOT EXISTS asset_id uuid REFERENCES network_map_assets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS rx_itemid_a varchar(100),
  ADD COLUMN IF NOT EXISTS rx_itemid_b varchar(100),
  ADD COLUMN IF NOT EXISTS degraded_threshold_a double precision,
  ADD COLUMN IF NOT EXISTS critical_threshold_a double precision,
  ADD COLUMN IF NOT EXISTS degraded_threshold_b double precision,
  ADD COLUMN IF NOT EXISTS critical_threshold_b double precision;

CREATE INDEX IF NOT EXISTS ix_fiber_optical_links_asset
  ON fiber_optical_links(asset_id);
