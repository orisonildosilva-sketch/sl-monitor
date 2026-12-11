import pytest
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app import main as main_module
from app import network_engineering as engineering
from app import network as network_module
from app import auth as auth_module

AUTH_HEADERS = {"Authorization": "Bearer test-token"}


@pytest.fixture(autouse=True)
def authenticated_test_user(monkeypatch):
    monkeypatch.setattr(main_module, "user_from_token", lambda token: {
        "id": "00000000-0000-0000-0000-000000000001", "username": "test-admin",
        "display_name": "Test Admin", "role": "admin", "active": True, "token_version": 1,
    } if token == "test-token" else None)

client = TestClient(app)


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_dashboard_marks_data_as_demo():
    response = client.get("/api/v1/dashboard/summary", headers=AUTH_HEADERS)
    assert response.status_code == 200
    assert response.json()["source_connected"] is False


def test_zabbix_status_uses_local_connector_and_is_not_configured():
    response = client.get("/api/v1/integrations/zabbix/status", headers=AUTH_HEADERS)
    assert response.status_code == 200
    assert response.json()["mode"] == "local-connector"
    assert response.json()["configured"] is False
    assert response.json()["connected"] is False


def test_openapi_exposes_engineering_crud_routes():
    schema = client.get("/openapi.json").json()
    paths = schema["paths"]
    expected = {
        "/api/v1/network/events": {"get"},
        "/api/v1/network/engineering/inventory/reconciliation": {"get"},
        "/api/v1/network/engineering/assets/{asset_id}/link": {"post"},
        "/api/v1/network/engineering/assets": {"get", "post"},
        "/api/v1/network/engineering/assets/{asset_id}": {"patch", "delete"},
        "/api/v1/network/engineering/documents": {"get", "post"},
        "/api/v1/network/engineering/fiber/cables": {"get", "post"},
        "/api/v1/network/engineering/fiber/boxes": {"get", "post"},
        "/api/v1/network/engineering/fiber/fusions": {"get", "post"},
        "/api/v1/network/engineering/fiber/optical-links": {"get", "post"},
        "/api/v1/network/engineering/topology/connections": {"get", "post"},
        "/api/v1/network/engineering/topology/connections/{connection_id}": {"delete"},
    }
    for path, methods in expected.items():
        assert path in paths, f"Rota ausente: {path}"
        assert methods.issubset(paths[path]), f"Métodos ausentes em {path}"


def test_asset_payload_rejects_empty_code_and_name():
    with pytest.raises(ValidationError):
        engineering.AssetIn(code="", name="", asset_type="CEO",
                            geometry={"type": "Point", "coordinates": [0, 0]})


def test_asset_payload_accepts_geojson_and_defaults_properties():
    asset = engineering.AssetIn(
        code="CEO-001", name="CEO Central", asset_type="CEO",
        geometry={"type": "Point", "coordinates": [-46.5, -23.4]},
    )
    assert asset.code == "CEO-001"
    assert asset.properties == {}


def test_document_payload_rejects_unknown_type():
    with pytest.raises(ValidationError):
        engineering.DocumentIn(document_type="INVALID", title="Documento")


def test_fiber_cable_payload_rejects_missing_required_fields():
    with pytest.raises(ValidationError):
        engineering.FiberCableIn(code="FO-01", name="Cabo")


def test_splice_box_payload_rejects_zero_capacity():
    with pytest.raises(ValidationError):
        engineering.SpliceBoxIn(code="CEO-01", name="Caixa", capacity=0)


def test_fusion_payload_rejects_zero_fiber_number():
    with pytest.raises(ValidationError):
        engineering.FusionIn(box_id="box", cable_a_id="a", fiber_a=0,
                             cable_b_id="b", fiber_b=1)


def test_splitter_payload_rejects_unsupported_ratio():
    with pytest.raises(ValidationError):
        engineering.FiberSplitterIn(code="SPL-01", name="Splitter",
                                    ratio="1:12", output_count=12)


def test_physical_connection_payload_rejects_invalid_validation_status():
    with pytest.raises(ValidationError):
        engineering.PhysicalConnectionIn(
            code="CON-01", name="Conexão", from_asset_id="a",
            to_asset_id="b", validation_status="CONFIRMED",
        )


def test_optical_link_payload_rejects_non_positive_capacity():
    with pytest.raises(ValidationError):
        engineering.OpticalLinkIn(
            code="OL-01", name="Enlace", site_a_id="a", site_b_id="b",
            device_a_id="da", port_a_id="pa", device_b_id="db",
            port_b_id="pb", capacity_mbps=0,
        )


@pytest.mark.parametrize(
    ("path", "payload"),
    [
        ("/api/v1/network/engineering/assets", {
            "code": "CEO-001", "name": "CEO Central", "asset_type": "CEO",
            "geometry": {"type": "Point", "coordinates": [-46.5, -23.4]},
        }),
        ("/api/v1/network/engineering/fiber/cables", {
            "code": "FO-001", "name": "Cabo principal", "fiber_count": 24,
        }),
        ("/api/v1/network/engineering/fiber/boxes", {
            "code": "CEO-001", "name": "Caixa central", "box_type": "CEO",
            "capacity": 24,
        }),
    ],
)
def test_create_routes_never_claim_success_without_database(monkeypatch, path, payload):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.post(path, json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 503
    assert "Banco" in response.json()["detail"]


def test_update_route_never_claims_success_without_database(monkeypatch):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.patch(
        "/api/v1/network/engineering/assets/00000000-0000-0000-0000-000000000001",
        json={"code": "CEO-002", "name": "CEO Atualizada"}, headers=AUTH_HEADERS,
    )
    assert response.status_code == 503


def test_delete_route_never_claims_success_without_database(monkeypatch):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.delete(
        "/api/v1/network/engineering/assets/00000000-0000-0000-0000-000000000001", headers=AUTH_HEADERS
    )
    assert response.status_code == 503


@pytest.mark.parametrize(
    ("item", "host_id", "endpoint", "message"),
    [
        ({"itemid": "1", "hostid": "host-a", "name": "SFP RX Power", "units": "dBm"}, "host-b", "A", "não pertence"),
    ],
)
def test_optical_rx_item_must_belong_to_expected_zabbix_host(item, host_id, endpoint, message):
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        engineering._validate_optical_rx_item(item, host_id, endpoint)
    assert exc.value.status_code == 422
    assert message in exc.value.detail


def test_optical_rx_item_rejects_missing_zabbix_host():
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        engineering._validate_optical_rx_item(
            {"itemid": "1", "hostid": "host-a", "name": "SFP RX Power", "units": "dBm"},
            None,
            "A",
        )
    assert exc.value.status_code == 422
    assert "hostid Zabbix" in exc.value.detail


def test_optical_rx_item_accepts_matching_host_and_dbm():
    engineering._validate_optical_rx_item(
        {"itemid": "1", "hostid": "host-a", "name": "SFP RX Power", "units": "dBm"},
        "host-a",
        "A",
    )


@pytest.mark.parametrize(
    ("item", "expected_host", "endpoint", "detail"),
    [
        ({"itemid": "2", "hostid": "host-a", "name": "SFP RX Power", "units": "mW"}, "host-a", "A", "dBm"),
        ({"itemid": "3", "hostid": "host-a", "name": "SFP TX Power", "units": "dBm"}, "host-a", "A", "RX/Receive"),
    ],
)
def test_optical_rx_item_rejects_wrong_unit_or_direction(item, expected_host, endpoint, detail):
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc:
        engineering._validate_optical_rx_item(item, expected_host, endpoint)
    assert exc.value.status_code == 422
    assert detail in exc.value.detail


@pytest.mark.parametrize(
    ("key", "expected"),
    [
        ("ifHCInOctets.17", 17),
        ("ifOutOctets.8", 8),
        ("net.if.in[ifHCInOctets.23]", 23),
        ("net.if.name[ifName.4]", 4),
        ("system.cpu.util", None),
        ("ifHCInOctets.0", None),
    ],
)
def test_zabbix_interface_index_extracts_only_positive_interface_indexes(key, expected):
    assert main_module._zabbix_interface_index({"key_": key}) == expected


def test_optical_items_expose_direction_and_never_guess_port_without_ifindex(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    previous = main_module._latest_connector_report
    main_module._latest_connector_report = {
        "zabbix_version": "4.4.10",
        "received_at": "2026-12-11T00:00:00+00:00",
        "hosts": [{"hostid": "host-a", "name": "Switch POP A"}],
        "items": [{
            "itemid": "9001", "hostid": "host-a", "name": "SFP RX Optical Power",
            "key_": "vendor.sfp.rx.power[1]", "lastvalue": "-8.2", "units": "dBm",
            "lastclock": "1797033600",
        }],
    }
    try:
        result = main_module.zabbix_optical_items()
        assert result["items_total"] == 1
        item = result["items"][0]
        assert item["metric_direction"] == "RX"
        assert item["metric_type"] == "RX_POWER"
        assert item["port_association"] == "UNMATCHED"
        assert item["port_name"] is None
    finally:
        main_module._latest_connector_report = previous


def test_optical_rx_item_must_match_registered_port_index():
    from fastapi import HTTPException
    good = {"hostid": "host-a", "name": "SFP RX Power", "key_": "ifHCInOctets.17", "units": "dBm"}
    engineering._validate_optical_rx_item(good, "host-a", "A", 17, "TenGigabitEthernet1/0/17")
    with pytest.raises(HTTPException) as exc:
        engineering._validate_optical_rx_item(
            {"hostid": "host-a", "name": "SFP RX Power", "key_": "ifHCInOctets.18", "units": "dBm"},
            "host-a", "A", 17, "TenGigabitEthernet1/0/17",
        )
    assert exc.value.status_code == 422
    assert "porta SFP cadastrada" in exc.value.detail


def test_optional_sfp_metric_requires_correct_host_and_direction():
    from fastapi import HTTPException
    good = {"hostid": "host-a", "name": "SFP TX Optical Power", "key_": "ifHCOutOctets.17", "units": "dBm"}
    engineering._validate_optional_optical_item(
        good, "host-a", 17, "TenGigabitEthernet1/0/17", "A", "TX"
    )
    with pytest.raises(HTTPException) as exc:
        engineering._validate_optional_optical_item(
            {"hostid": "host-b", "name": "SFP TX Optical Power", "key_": "ifHCOutOctets.17", "units": "dBm"},
            "host-a", 17, "TenGigabitEthernet1/0/17", "A", "TX",
        )
    assert exc.value.status_code == 422
    assert "não pertence" in exc.value.detail


def test_zabbix_item_port_name_match_is_exact():
    item = {"name": "SFP RX Optical Power on TenGigabitEthernet1/0/1", "key_": "vendor.sfp.rx"}
    assert main_module._zabbix_item_matches_port(item, "TenGigabitEthernet1/0/1")
    assert not main_module._zabbix_item_matches_port(item, "TenGigabitEthernet1/0/10")
    assert not main_module._zabbix_item_matches_port(item, None)



@pytest.mark.parametrize(
    ("asset_type", "geometry_type"),
    [
        ("POP", "Point"), ("OLT", "Point"), ("CTO", "Point"),
        ("SPLITTER", "Point"), ("CUSTOMER", "Point"), ("MANHOLE", "Point"),
        ("MPLS_DEVICE", "Point"), ("DIO", "Point"), ("CEO", "Point"),
        ("SUB", "Point"), ("RADIO", "Point"), ("FIBER_CABLE", "LineString"),
        ("PTP_LINK", "LineString"), ("OTHER", "Point"),
    ],
)
def test_engineering_asset_types_have_matching_geometry_rules(asset_type, geometry_type):
    assert asset_type in engineering.ASSET_TYPES
    allowed = {"Point"} if asset_type in {
        "POP", "OLT", "CTO", "SPLITTER", "CUSTOMER", "MANHOLE",
        "MPLS_DEVICE", "DIO", "CEO", "SUB", "RADIO", "OTHER",
    } else {"LineString"}
    assert geometry_type in allowed


@pytest.mark.parametrize(
    "item",
    [
        {"name": "Interface Gi0/1 input errors", "key_": "ifInErrors.1"},
        {"name": "Interface Gi0/1 output discards", "key_": "ifOutDiscards.1"},
        {"name": "Interface Gi0/1 CRC errors", "key_": "vendor.interface.crc.1"},
    ],
)
def test_switch_interface_error_and_discard_items_are_classified(item):
    assert main_module._resource_category(item) == "INTERFACE"


def test_dashboard_does_not_report_missing_database_counts_as_zero(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    result = main_module.dashboard_summary()
    assert result["database_status"] == "NOT_CONFIGURED"
    assert result["links_total"] is None
    assert result["active_alerts"] is None



def test_connector_report_keeps_zabbix_triggers_and_events(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(main_module, "_authorize_connector", lambda _candidate: None)
    previous = main_module._latest_connector_report
    payload = {
        "agent_version": "0.3.0",
        "zabbix_version": "4.4.10",
        "hosts": [{"hostid": "10001", "name": "Switch POP A"}],
        "items": [],
        "triggers": [{"triggerid": "20001", "description": "Interface down"}],
        "events": [{
            "eventid": "30001", "objectid": "20001", "clock": "1797033600",
            "value": "1", "acknowledged": "0", "severity": "4",
            "name": "Interface down", "hosts": [{"hostid": "10001"}],
        }],
    }
    try:
        response = client.post("/api/v1/connector/report", json=payload)
        assert response.status_code == 200
        assert main_module._latest_connector_report["triggers"][0]["triggerid"] == "20001"
        assert main_module._latest_connector_report["events"][0]["eventid"] == "30001"
    finally:
        main_module._latest_connector_report = previous



def test_network_events_endpoint_never_claims_data_without_database(monkeypatch):
    monkeypatch.setattr(network_module, "database_configured", lambda: False)
    response = client.get("/api/v1/network/events", headers=AUTH_HEADERS)
    assert response.status_code == 503
    assert "Banco" in response.json()["detail"]



def test_api_rejects_requests_without_bearer_token():
    response = client.get("/api/v1/dashboard/summary")
    assert response.status_code == 401


def test_viewer_cannot_modify_inventory(monkeypatch):
    monkeypatch.setattr(main_module, "user_from_token", lambda token: {
        "id": "00000000-0000-0000-0000-000000000002", "username": "viewer",
        "display_name": "Consulta", "role": "viewer", "active": True, "token_version": 1,
    })
    response = client.post("/api/v1/network/engineering/assets", json={
        "code": "CEO-TEST", "name": "CEO teste", "asset_type": "CEO",
        "geometry": {"type": "Point", "coordinates": [-46.5, -23.4]},
    }, headers=AUTH_HEADERS)
    assert response.status_code == 403


def test_password_hash_is_salted_and_verifiable():
    password = "Senha-Forte-2026!"
    first = auth_module.hash_password(password)
    second = auth_module.hash_password(password)
    assert first != second
    assert auth_module.verify_password(password, first)
    assert not auth_module.verify_password("senha-incorreta", first)



def test_auth_status_is_public_and_never_returns_secrets(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("SLM_AUTH_SECRET", raising=False)
    response = client.get("/api/v1/auth/status")
    assert response.status_code == 200
    payload = response.json()
    assert payload["ready"] is False
    assert "SLM_AUTH_SECRET" in payload["message"]
    assert "password" not in payload


def test_viewer_cannot_manage_users(monkeypatch):
    monkeypatch.setattr(main_module, "user_from_token", lambda token: {
        "id": "00000000-0000-0000-0000-000000000002", "username": "viewer",
        "display_name": "Consulta", "role": "viewer", "active": True, "token_version": 1,
    })
    response = client.get("/api/v1/auth/users", headers=AUTH_HEADERS)
    assert response.status_code == 403


def test_openapi_includes_authentication_and_password_routes():
    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/v1/auth/login" in paths
    assert "/api/v1/auth/me" in paths
    assert "/api/v1/auth/change-password" in paths
    assert "/api/v1/auth/users" in paths
    assert "/api/v1/auth/audit" in paths



@pytest.mark.parametrize(
    ("key", "direction", "bits", "if_index"),
    [
        ("ifHCInOctets.17", "RX", 64, 17),
        ("ifHCOutOctets.8", "TX", 64, 8),
        ("ifInOctets.4", "RX", 32, 4),
        ("net.if.out[ifOutOctets.21]", "TX", 32, 21),
        ("system.cpu.util", None, None, None),
    ],
)
def test_standard_if_mib_counters_are_identified_without_guessing(key, direction, bits, if_index):
    info = main_module._zabbix_counter_info({"key_": key})
    if direction is None:
        assert info is None
    else:
        assert info == {"direction": direction, "counter_bits": bits, "if_index": if_index}


def test_counter_rate_uses_exact_octet_delta_and_elapsed_time():
    start = datetime(2026, 12, 11, 0, 0, tzinfo=timezone.utc)
    rate, status = main_module._calculate_counter_rate(1_000_000_000_000, 1_000_001_000_000,
                                                        start, start + timedelta(seconds=10), 64)
    assert status == "VALID"
    assert rate == 800_000


@pytest.mark.parametrize(
    ("bits", "previous", "current", "expected_delta"),
    [
        (32, (1 << 32) - 10, 5, 15),
        (64, (1 << 64) - 100, 20, 120),
    ],
)
def test_counter_rate_detects_only_plausible_counter_rollover(bits, previous, current, expected_delta):
    start = datetime(2026, 12, 11, 0, 0, tzinfo=timezone.utc)
    rate, status = main_module._calculate_counter_rate(previous, current, start,
                                                        start + timedelta(seconds=10), bits)
    assert status == "VALID"
    assert rate == expected_delta * 8 / 10


def test_counter_rate_marks_counter_reset_instead_of_reporting_spike():
    start = datetime(2026, 12, 11, 0, 0, tzinfo=timezone.utc)
    rate, status = main_module._calculate_counter_rate(100_000, 10, start,
                                                        start + timedelta(seconds=10), 32)
    assert rate is None
    assert status == "RESET"


def test_counter_rate_rejects_stale_or_non_positive_intervals():
    start = datetime(2026, 12, 11, 0, 0, tzinfo=timezone.utc)
    stale_rate, stale_status = main_module._calculate_counter_rate(
        100, 200, start, start + timedelta(seconds=301), 32
    )
    invalid_rate, invalid_status = main_module._calculate_counter_rate(
        100, 200, start, start, 32
    )
    assert stale_rate is None and stale_status == "STALE"
    assert invalid_rate is None and invalid_status == "INVALID_INTERVAL"


def test_traffic_endpoint_is_not_available_without_database(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    response = client.get(
        "/api/v1/network/devices/00000000-0000-0000-0000-000000000001/traffic",
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 503



def test_64_bit_counter_delta_preserves_integer_precision_above_float_safe_range():
    start = datetime(2026, 12, 11, 0, 0, tzinfo=timezone.utc)
    previous = (1 << 63) + 123
    current = previous + 9
    rate, status = main_module._calculate_counter_rate(
        previous, current, start, start + timedelta(seconds=3), 64
    )
    assert status == "VALID"
    assert rate == 24



def test_inventory_reconciliation_requires_database(monkeypatch):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.get("/api/v1/network/engineering/inventory/reconciliation", headers=AUTH_HEADERS)
    assert response.status_code == 503


def test_map_asset_link_requires_database(monkeypatch):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.post(
        "/api/v1/network/engineering/assets/00000000-0000-0000-0000-000000000001/link",
        json={"entity_type": "SITE", "entity_id": "00000000-0000-0000-0000-000000000002"},
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 503


def test_asset_link_model_rejects_unknown_entity_types():
    with pytest.raises(ValidationError):
        engineering.AssetEntityLinkIn(entity_type="UNKNOWN", entity_id="entity-1")



def test_backup_restore_requires_active_admin_in_archive():
    good = {"app_users": {"rows": [{"role": "admin", "active": True}]}}
    inactive = {"app_users": {"rows": [{"role": "admin", "active": False}]}}
    viewer_only = {"app_users": {"rows": [{"role": "viewer", "active": True}]}}
    assert main_module._backup_has_active_admin(good)
    assert not main_module._backup_has_active_admin(inactive)
    assert not main_module._backup_has_active_admin(viewer_only)
    assert not main_module._backup_has_active_admin({})



def test_fttx_inventory_create_requires_database(monkeypatch):
    monkeypatch.setattr(engineering, "database_configured", lambda: False)
    response = client.post("/api/v1/network/engineering/fttx-inventory", json={
        "code": "CTO-TESTE", "name": "CTO teste", "asset_type": "CTO",
        "capacity_ports": 16,
    }, headers=AUTH_HEADERS)
    assert response.status_code == 503


def test_fttx_inventory_model_rejects_invalid_asset_type():
    with pytest.raises(ValidationError):
        engineering.FttxInventoryCreate(code="X1", name="Teste", asset_type="OLT")
