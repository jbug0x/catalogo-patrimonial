#!/usr/bin/env bash
# Backup do banco e das fotos em /var/backups/patrimonio. Guarda DIAS dias.
set -euo pipefail
cd "$(dirname "$0")"
DESTINO=/var/backups/patrimonio
DIAS=${DIAS:-14}
umask 077
mkdir -p "$DESTINO"
q=$(date +%F_%H%M)
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > "$DESTINO/banco_$q.dump.parcial"
docker compose exec -T app tar -C /app/arquivos -czf - . > "$DESTINO/fotos_$q.tar.gz.parcial"
mv "$DESTINO/banco_$q.dump.parcial" "$DESTINO/banco_$q.dump"
mv "$DESTINO/fotos_$q.tar.gz.parcial" "$DESTINO/fotos_$q.tar.gz"
find "$DESTINO" -maxdepth 1 -type f \( -name 'banco_*.dump' -o -name 'fotos_*.tar.gz' \) -mtime +"$DIAS" -delete
echo "$(date '+%F %T') backup ok: $q"
