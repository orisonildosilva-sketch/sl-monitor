"""Authentication and user administration for SL Monitor.

Access tokens are short-lived HMAC-SHA256 JWTs. Passwords are stored with
PBKDF2-HMAC-SHA256. No credentials or signing keys are stored in source control.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import time
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from app.db import connection, database_configured

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
ITERATIONS = 310_000
TOKEN_TTL_SECONDS = 8 * 60 * 60
USERNAME_RE = re.compile(r"^[A-Za-z0-9._-]{3,40}$")
DUMMY_HASH = "pbkdf2_sha256$310000$" + base64.urlsafe_b64encode(b"sl-monitor-dummy").decode() + "$" + base64.urlsafe_b64encode(b"0" * 32).decode()


def _secret() -> bytes:
    value = os.getenv("SLM_AUTH_SECRET", "")
    if len(value.encode("utf-8")) < 32:
        raise HTTPException(503, "Autenticação indisponível: configure SLM_AUTH_SECRET com pelo menos 32 bytes.")
    return value.encode("utf-8")


def _b64e(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64d(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return "pbkdf2_sha256$%s$%s$%s" % (ITERATIONS, _b64e(salt), _b64e(digest))


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), _b64d(salt), int(iterations))
        return hmac.compare_digest(_b64e(digest), expected)
    except (ValueError, TypeError):
        return False


def issue_token(user: dict) -> str:
    now = int(time.time())
    header = _b64e(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
    payload = _b64e(json.dumps({
        "sub": str(user["id"]), "role": user["role"],
        "ver": int(user["token_version"]), "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }, separators=(",", ":")).encode())
    unsigned = header + "." + payload
    signature = hmac.new(_secret(), unsigned.encode("ascii"), hashlib.sha256).digest()
    return unsigned + "." + _b64e(signature)


def user_from_token(token: str) -> dict | None:
    try:
        header, payload, signature = token.split(".")
        unsigned = header + "." + payload
        expected = hmac.new(_secret(), unsigned.encode("ascii"), hashlib.sha256).digest()
        if not hmac.compare_digest(_b64d(signature), expected):
            return None
        claims = json.loads(_b64d(payload))
        if claims.get("exp", 0) <= int(time.time()) or not claims.get("sub"):
            return None
    except Exception:
        return None
    if not database_configured():
        raise RuntimeError("Banco de dados indisponível para validar a sessão.")
    with connection() as conn:
        row = conn.execute("""SELECT id,username,display_name,role,active,token_version
            FROM app_users WHERE id=%s""", (claims["sub"],)).fetchone()
    if not row or not row["active"] or int(row["token_version"]) != int(claims.get("ver", -1)):
        return None
    return {**dict(row), "id": str(row["id"])}

def _audit(conn, username: str | None, action: str, success: bool, request: Request, details: str | None = None) -> None:
    source_ip = None
    if request.client:
        candidate = request.client.host
        if candidate and re.fullmatch(r"[0-9A-Fa-f:.]+", candidate):
            source_ip = candidate
    conn.execute("""INSERT INTO auth_audit_log(username,action,success,source_ip,details)
        VALUES(%s,%s,%s,%s,%s)""", (username, action, success, source_ip, details))


def bootstrap_admin() -> None:
    username = os.getenv("SLM_ADMIN_USERNAME", "").strip()
    password = os.getenv("SLM_ADMIN_PASSWORD", "")
    if not username and not password:
        logger.warning("Administrador inicial não configurado. Defina SLM_ADMIN_USERNAME e SLM_ADMIN_PASSWORD no ambiente DEV.")
        return
    if not USERNAME_RE.fullmatch(username) or len(password) < 12:
        logger.error("Bootstrap do administrador ignorado: usuário inválido ou senha com menos de 12 caracteres.")
        return
    if len(os.getenv("SLM_AUTH_SECRET", "").encode("utf-8")) < 32:
        logger.error("Bootstrap do administrador ignorado: SLM_AUTH_SECRET ausente ou menor que 32 bytes.")
        return
    with connection() as conn:
        exists = conn.execute("SELECT id,role,active FROM app_users WHERE lower(username)=lower(%s) FOR UPDATE",
                              (username,)).fetchone()
        if exists:
            if exists["role"] != "admin" or not exists["active"]:
                conn.execute("""UPDATE app_users SET role='admin',active=true,
                    token_version=token_version+1,failed_login_attempts=0,locked_until=NULL,updated_at=now()
                    WHERE id=%s""", (exists["id"],))
                logger.warning("Conta de bootstrap reativada/promovida para administrador; sessões anteriores invalidadas.")
            else:
                logger.info("Conta de administrador inicial já existe e está ativa.")
            return
        conn.execute("""INSERT INTO app_users(username,display_name,password_hash,role,active)
            VALUES(%s,%s,%s,'admin',true)""", (username, username, hash_password(password)))
        logger.info("Administrador inicial criado a partir das variáveis de ambiente.")


class LoginIn(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    password: str = Field(min_length=1, max_length=128)


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)


class UserCreateIn(BaseModel):
    username: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9._-]{3,40}$")
    display_name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=12, max_length=128)
    role: Literal["admin", "operator", "viewer"] = "operator"


class UserUpdateIn(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=100)
    role: Literal["admin", "operator", "viewer"] | None = None
    active: bool | None = None
    new_password: str | None = Field(default=None, min_length=12, max_length=128)


@router.get("/status")
def auth_status():
    configured = database_configured() and len(os.getenv("SLM_AUTH_SECRET", "").encode("utf-8")) >= 32
    users = 0
    if database_configured():
        try:
            with connection() as conn:
                row = conn.execute("SELECT count(*) AS total FROM app_users WHERE active=true").fetchone()
                users = int(row["total"])
        except Exception:
            configured = False
    ready = configured and users > 0
    message = None if ready else (
        "Nenhum usuário administrador ativo foi encontrado. Confira o bootstrap SLM_ADMIN_USERNAME/SLM_ADMIN_PASSWORD na API DEV."
        if configured else
        "Configure DATABASE_URL, SLM_AUTH_SECRET (32 bytes ou mais), SLM_ADMIN_USERNAME e SLM_ADMIN_PASSWORD na API DEV."
    )
    return {"ready": ready, "active_users": users,
            "bootstrap_required": configured and users == 0,
            "message": message}


@router.post("/login")
def login(data: LoginIn, request: Request):
    if not database_configured():
        raise HTTPException(503, "Banco de dados indisponível para autenticação.")
    _secret()
    user = None
    failure = "Usuário ou senha inválidos."
    locked = False
    valid = False
    with connection() as conn:
        user = conn.execute("""SELECT id,username,display_name,password_hash,role,active,
            token_version,failed_login_attempts,locked_until
            FROM app_users WHERE lower(username)=lower(%s)""", (data.username.strip(),)).fetchone()
        if not user:
            verify_password(data.password, DUMMY_HASH)
        elif user["locked_until"] and user["locked_until"] > datetime.now(timezone.utc):
            locked = True
        elif not user["active"] or not verify_password(data.password, user["password_hash"]):
            conn.execute("""UPDATE app_users SET
                failed_login_attempts=failed_login_attempts+1,
                locked_until=CASE WHEN failed_login_attempts+1 >= 5
                    THEN now()+interval '15 minutes' ELSE locked_until END
                WHERE id=%s""", (user["id"],))
        else:
            valid = True
            conn.execute("""UPDATE app_users SET failed_login_attempts=0,
                locked_until=NULL,last_login_at=now() WHERE id=%s""", (user["id"],))
        _audit(conn, data.username.strip(), "LOGIN", valid, request,
               "Conta temporariamente bloqueada." if locked else None)
    if locked:
        raise HTTPException(429, "Conta temporariamente bloqueada após tentativas inválidas. Tente novamente em 15 minutos.")
    if not valid or not user:
        raise HTTPException(401, failure)
    profile = {"id": str(user["id"]), "username": user["username"],
               "display_name": user["display_name"], "role": user["role"],
               "token_version": int(user["token_version"])}
    return {"access_token": issue_token(profile), "token_type": "bearer",
            "expires_in": TOKEN_TTL_SECONDS,
            "user": {k: profile[k] for k in ("id", "username", "display_name", "role")}}

@router.get("/me")
def current_user(request: Request):
    user = getattr(request.state, "auth_user", None)
    if not user:
        raise HTTPException(401, "Sessão inválida.")
    return {"user": {k: user[k] for k in ("id", "username", "display_name", "role")}}


@router.post("/change-password")
def change_password(data: PasswordChangeIn, request: Request):
    current = request.state.auth_user
    invalid = False
    with connection() as conn:
        user = conn.execute("SELECT id,username,display_name,role,password_hash FROM app_users WHERE id=%s FOR UPDATE",
                            (current["id"],)).fetchone()
        if not user or not verify_password(data.current_password, user["password_hash"]):
            _audit(conn, current["username"], "PASSWORD_CHANGE", False, request, "Senha atual inválida.")
            invalid = True
            row = None
        else:
            row = conn.execute("""UPDATE app_users SET password_hash=%s,
                token_version=token_version+1,failed_login_attempts=0,locked_until=NULL,updated_at=now()
                WHERE id=%s RETURNING token_version""",
                (hash_password(data.new_password), current["id"])).fetchone()
            _audit(conn, current["username"], "PASSWORD_CHANGE", True, request,
                   "Senha alterada; sessões anteriores invalidadas.")
    if invalid:
        raise HTTPException(401, "A senha atual está incorreta.")
    profile = {"id": str(user["id"]), "username": user["username"],
               "display_name": user["display_name"], "role": user["role"],
               "token_version": int(row["token_version"])}
    return {"access_token": issue_token(profile), "token_type": "bearer",
            "expires_in": TOKEN_TTL_SECONDS,
            "user": {k: profile[k] for k in ("id", "username", "display_name", "role")}}

@router.get("/audit")
def list_auth_audit(limit: int = 200):
    limit = max(1, min(int(limit), 1000))
    with connection() as conn:
        rows = conn.execute("""SELECT id,username,action,success,source_ip::text AS source_ip,
            details,created_at FROM auth_audit_log ORDER BY created_at DESC LIMIT %s""",
            (limit,)).fetchall()
    return {"items": [dict(row) for row in rows]}


@router.get("/users")
def list_users():
    with connection() as conn:
        rows = conn.execute("""SELECT id,username,display_name,role,active,last_login_at,created_at
            FROM app_users ORDER BY display_name,username""").fetchall()
    return {"items": [{**dict(row), "id": str(row["id"])} for row in rows]}


@router.post("/users", status_code=201)
def create_user(data: UserCreateIn, request: Request):
    with connection() as conn:
        try:
            row = conn.execute("""INSERT INTO app_users(username,display_name,password_hash,role)
                VALUES(%s,%s,%s,%s)
                RETURNING id,username,display_name,role,active,created_at""",
                (data.username.strip(), data.display_name.strip(), hash_password(data.password), data.role)).fetchone()
            _audit(conn, data.username.strip(), "USER_CREATED", True, request, "Perfil: " + data.role)
        except Exception as exc:
            if "unique" in str(exc).lower():
                raise HTTPException(409, "Já existe um usuário com esse login.")
            raise
    return {**dict(row), "id": str(row["id"])}


@router.patch("/users/{user_id}")
def update_user(user_id: str, data: UserUpdateIn, request: Request):
    if not data.model_fields_set:
        raise HTTPException(422, "Informe ao menos um campo para atualizar.")
    current = request.state.auth_user
    with connection() as conn:
        target = conn.execute("SELECT id,role,active FROM app_users WHERE id=%s FOR UPDATE", (user_id,)).fetchone()
        if not target:
            raise HTTPException(404, "Usuário não encontrado.")
        if str(target["id"]) == str(current["id"]) and (data.active is False or data.role not in (None, "admin")):
            raise HTTPException(409, "Não é permitido desativar ou rebaixar o próprio usuário administrador.")
        next_role = data.role or target["role"]
        next_active = target["active"] if data.active is None else data.active
        if target["role"] == "admin" and target["active"] and (next_role != "admin" or not next_active):
            count = conn.execute("SELECT count(*) AS total FROM app_users WHERE role='admin' AND active=true").fetchone()["total"]
            if int(count) <= 1:
                raise HTTPException(409, "O sistema precisa manter pelo menos um administrador ativo.")
        updates = []
        args = []
        if data.display_name is not None:
            updates.append("display_name=%s"); args.append(data.display_name.strip())
        if data.role is not None:
            updates.append("role=%s"); args.append(data.role)
        if data.active is not None:
            updates.append("active=%s"); args.append(data.active)
        if data.new_password is not None:
            updates.append("password_hash=%s"); args.append(hash_password(data.new_password))
        updates.append("token_version=token_version+1")
        updates.append("updated_at=now()")
        args.append(user_id)
        row = conn.execute(f"""UPDATE app_users SET {', '.join(updates)}
            WHERE id=%s RETURNING id,username,display_name,role,active,last_login_at,created_at""", args).fetchone()
        _audit(conn, row["username"], "USER_UPDATED", True, request,
               "Perfil/estado/senha alterados; sessões anteriores invalidadas.")
    return {**dict(row), "id": str(row["id"])}
