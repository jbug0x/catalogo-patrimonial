#!/usr/bin/env bash
# Primeira instalação: carrega as imagens e cria o .env com senhas novas.
#   ./instalar.sh <pasta com imagens.tar.gz> <versão das imagens>
# Para trazer os dados de outra instalação, ponha na mesma pasta banco.dump (pg_dump -Fc)
# e, se houver fotos, fotos.tar. Se houver soma.txt (sha256sum), os arquivos são conferidos antes.
set -euo pipefail
if [ $# -ne 2 ]; then
  echo "Uso: ./instalar.sh <pasta com imagens.tar.gz> <versão>" >&2; exit 1
fi
ORIGEM=$(realpath "$1")
VERSAO=$2
if ! [[ $VERSAO =~ ^[A-Za-z0-9_][A-Za-z0-9_.-]*$ ]]; then
  echo "Versão inválida: $VERSAO" >&2; exit 1
fi
cd "$(dirname "$0")"
if [ -e .env ] || docker volume inspect patrimonio_dados-postgres >/dev/null 2>&1; then
  echo "Já existe uma instalação aqui; nada foi alterado." >&2; exit 1
fi
if [ -f "$ORIGEM/soma.txt" ]; then (cd "$ORIGEM" && sha256sum -c soma.txt); fi
gunzip -c "$ORIGEM/imagens.tar.gz" | docker load
for imagem in "patrimonio-app:$VERSAO" "patrimonio-ferramentas:$VERSAO" postgres:17-alpine; do
  docker image inspect "$imagem" >/dev/null 2>&1 || { echo "Falta a imagem $imagem." >&2; exit 1; }
done
umask 077
sed -e "s/^VERSAO=.*/VERSAO=$VERSAO/" \
    -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" \
    -e "s/^SEGREDO_APP=.*/SEGREDO_APP=$(openssl rand -hex 32)/" .env.example > .env
if [ -f "$ORIGEM/banco.dump" ]; then
  docker compose up -d --wait --no-build --pull never db
  docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction' < "$ORIGEM/banco.dump"
fi
if [ -f "$ORIGEM/fotos.tar" ]; then
  docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/arquivos -xpf - < "$ORIGEM/fotos.tar"
fi
docker compose up -d --no-build --pull never
docker compose ps -a
if [ ! -f "$ORIGEM/banco.dump" ]; then
  echo 'Agora crie o administrador: docker compose run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>'
fi
