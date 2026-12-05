"""Cliente de leitura para a API JSON-RPC do Zabbix 4.4.x."""
import os
from typing import Any
import httpx


class ZabbixError(RuntimeError):
    pass


class ZabbixClient:
    def __init__(self) -> None:
        self.url = os.getenv(
            "ZABBIX_URL",
            "http://177.91.165.47/zabbix/api_jsonrpc.php",
        )
        self.username = os.getenv("ZABBIX_USERNAME", "")
        self.password = os.getenv("ZABBIX_PASSWORD", "")
        self.timeout = float(os.getenv("ZABBIX_TIMEOUT", "12"))

    @property
    def configured(self) -> bool:
        return bool(self.url and self.username and self.password)

    async def call(self, method: str, params: dict[str, Any], auth: str | None = None):
        payload: dict[str, Any] = {
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
            "id": 1,
        }
        if auth:
            payload["auth"] = auth
        async with httpx.AsyncClient(timeout=self.timeout) as client:
            response = await client.post(
                self.url,
                json=payload,
                headers={"Content-Type": "application/json-rpc"},
            )
            response.raise_for_status()
            data = response.json()
        if "error" in data:
            error = data["error"]
            raise ZabbixError(error.get("data") or error.get("message") or "Erro na API Zabbix")
        return data.get("result")

    async def version(self) -> str:
        return await self.call("apiinfo.version", {})

    async def login(self) -> str:
        if not self.configured:
            raise ZabbixError("Credenciais Zabbix não configuradas no ambiente.")
        # Zabbix 4.4 usa user.login; tokens de API não são suportados nesta versão.
        return await self.call(
            "user.login",
            {"user": self.username, "password": self.password},
        )

    async def host_summary(self) -> list[dict[str, Any]]:
        token = await self.login()
        try:
            return await self.call(
                "host.get",
                {
                    "output": ["hostid", "host", "name", "status"],
                    "selectInterfaces": ["interfaceid", "ip", "dns", "available", "type"],
                    "selectGroups": ["groupid", "name"],
                    "sortfield": "name",
                },
                auth=token,
            )
        finally:
            try:
                await self.call("user.logout", {}, auth=token)
            except Exception:
                pass
