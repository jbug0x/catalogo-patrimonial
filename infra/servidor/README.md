# Patrimônio no servidor da Prodest

O mesmo servidor do Hub do Procon (`PROSRVPRAPP02`). Fica em `/opt/patrimonio`, com banco, volumes e rede próprios, na porta **3000** (a 80 é do Hub). O servidor não tem internet: as imagens são montadas numa máquina com Docker e copiadas.

## Primeira instalação

Copie esta pasta para `/opt/patrimonio` e rode `./instalar.sh <pasta com as imagens, o banco e as fotos>`. Ele gera as senhas no `.env` e para se já houver instalação.

## Versão nova

Na máquina de desenvolvimento, na raiz do projeto (troque a versão):

```bash
V=2026-12-23
docker build --target app -t patrimonio-app:$V .
docker build --target ferramentas -t patrimonio-ferramentas:$V .
docker save patrimonio-app:$V patrimonio-ferramentas:$V | gzip -1 > imagens.tar.gz
scp imagens.tar.gz root@<servidor>:/root/
```

No servidor:

```bash
cd /opt/patrimonio
./backup.sh
gunzip -c /root/imagens.tar.gz | docker load
sed -i "s/^VERSAO=.*/VERSAO=2026-12-23/" .env
docker compose up -d --no-build --pull never
```

As migrações do banco rodam sozinhas antes do app subir.

## Backup

`./backup.sh` grava banco e fotos em `/var/backups/patrimonio` e guarda 14 dias. Roda todo dia às 2h45 pelo cron do root (o do Hub é às 2h30), com registro em `/var/log/patrimonio-backup.log`:

```
45 2 * * * cd /opt/patrimonio && ./backup.sh >> /var/log/patrimonio-backup.log 2>&1
```

Copie também para fora do servidor.

### Restaurar

```bash
cd /opt/patrimonio
docker compose stop app
docker compose exec -T db pg_restore -U patrimonio -d patrimonio --clean --if-exists < /var/backups/patrimonio/banco_<data>.dump
docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/arquivos -xzpf - < /var/backups/patrimonio/fotos_<data>.tar.gz
docker compose start app
```

## Comandos

```bash
docker compose ps
docker compose logs --tail 50 app
docker compose run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```
