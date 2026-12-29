# Instalação em servidor sem internet

Para servidores sem acesso à internet: as imagens são montadas numa máquina com Docker e copiadas. O sistema tem banco, volumes e rede próprios e atende na porta definida em `APP_PORTA`. Nos exemplos, troque o que está entre `<>` pelos valores do seu ambiente.

## Primeira instalação

Numa máquina com internet e Docker, na raiz do projeto (escolha um nome para a versão, como a data):

```bash
V=2026-01-31
docker build --target app -t patrimonio-app:$V .
docker build --target ferramentas -t patrimonio-ferramentas:$V .
docker pull postgres:17-alpine
docker save patrimonio-app:$V patrimonio-ferramentas:$V postgres:17-alpine | gzip -1 > imagens.tar.gz
```

Copie o `imagens.tar.gz` para uma pasta temporária do servidor, e esta pasta (`infra/servidor`) para `<pasta do sistema>`. No servidor:

```bash
cd <pasta do sistema>
bash instalar.sh <pasta temporária> 2026-01-31
docker compose run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```

O `instalar.sh` gera as senhas no `.env` e para, sem mexer em nada, se já houver instalação. Para trazer os dados de outra instalação, ponha também o `banco.dump` e o `fotos.tar` na pasta temporária; nesse caso não precisa criar o administrador.

Abra `http://<servidor>:3000`. Para usar um endereço sem a porta, veja [Endereço próprio](../../README.md#endereço-próprio).

## Versão nova

Na máquina de desenvolvimento, na raiz do projeto (troque a versão):

```bash
V=2026-02-15
docker build --target app -t patrimonio-app:$V .
docker build --target ferramentas -t patrimonio-ferramentas:$V .
docker save patrimonio-app:$V patrimonio-ferramentas:$V | gzip -1 > imagens.tar.gz
scp imagens.tar.gz <usuário>@<servidor>:<pasta temporária>/
```

No servidor:

```bash
cd <pasta do sistema>
./backup.sh
gunzip -c <pasta temporária>/imagens.tar.gz | docker load
sed -i "s/^VERSAO=.*/VERSAO=2026-02-15/" .env
docker compose up -d --no-build --pull never
```

As migrações do banco rodam sozinhas antes do app subir.

## Backup

`./backup.sh` grava banco e fotos na pasta definida em `DESTINO`, no próprio script, e guarda 14 dias. Para rodar todo dia, agende no cron:

```
<minuto> <hora> * * * cd <pasta do sistema> && ./backup.sh >> <arquivo de log> 2>&1
```

Copie também para fora do servidor.

### Restaurar

```bash
cd <pasta do sistema>
docker compose stop app
docker compose exec -T db pg_restore -U patrimonio -d patrimonio --clean --if-exists < "<pasta de backup>/banco_<data>.dump"
docker compose run --rm --no-deps -T --user root --entrypoint tar app -C /app/arquivos -xzpf - < "<pasta de backup>/fotos_<data>.tar.gz"
docker compose start app
```

## Comandos

```bash
docker compose ps
docker compose logs --tail 50 app
docker compose run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```
