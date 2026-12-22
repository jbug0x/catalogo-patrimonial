#!/usr/bin/env bash
# Primeira instalação: carrega as imagens, cria o .env e restaura os dados copiados.
#   ./instalar.sh <pasta com imagens.tar.gz, banco.dump, fotos.tar e soma.txt>
set -euo pipefail
ORIGEM=$(realpath "$1")
cd "$(dirname "$0")"
if [ -e .env ] || docker volume inspect patrimonio_dados-postgres >/dev/null 2>&1; then
  echo "Já existe uma instalação aqui; nada foi alterado." >&2; exit 1
fi
(cd "$ORIGEM" && sha256sum -c soma.txt)
gunzip -c "$ORIGEM/imagens.tar.gz" | docker load
umask 077
sed -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^SEGREDO_APP=.*/SEGREDO_APP=$(openssl rand -hex 32)/" .env.example > .env
docker compose up -d --wait --no-build --pull never db
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction' < "$ORIGEM/banco.dump"
docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/arquivos -xpf - < "$ORIGEM/fotos.tar"
docker compose up -d --no-build --pull never
docker compose ps -a
