#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
mkdir -p "$BACKUP_DIR"
cd "$ROOT_DIR"

if [[ ! -f .env ]]; then
  echo "ERRO: arquivo .env não encontrado." >&2
  exit 1
fi

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$BACKUP_DIR/slmonitor-$STAMP.dump"
TMP="$OUT.tmp"
trap 'rm -f "$TMP"' EXIT

docker compose -f docker-compose.prod.yml exec -T db sh -lc \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$TMP"

test -s "$TMP"
mv "$TMP" "$OUT"
sha256sum "$OUT" > "$OUT.sha256"
echo "Backup concluído: $OUT"
echo "Copie o arquivo .dump e seu .sha256 para o servidor externo de backup."
