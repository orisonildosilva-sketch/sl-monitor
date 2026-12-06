from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_dashboard_marks_data_as_demo():
    response = client.get("/api/v1/dashboard/summary")
    assert response.status_code == 200
    assert response.json()["source_connected"] is False

def test_zabbix_status_uses_local_connector_and_is_not_configured():
    response = client.get("/api/v1/integrations/zabbix/status")
    assert response.status_code == 200
    assert response.json()["mode"] == "local-connector"
    assert response.json()["configured"] is False
    assert response.json()["connected"] is False
