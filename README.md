# Catálogo Patrimonial

App web, pensado para celular, para patrimoniar itens: número de patrimônio, número de série, estado, observação, fotos e localização (setor > sala).

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind · Postgres 17 · Drizzle ORM · Docker. Fotos no Cloudflare R2 (fase 2).

## O que já funciona (fase 1)

- Login com usuário e senha; sessão de 30 dias guardada no banco.
- Perfis **admin** (gerencia usuários e locais) e **operador** (cadastra itens).
- Admin: criar e editar usuários, redefinir senha, desativar conta.
- Admin: pré-cadastro de **setores** e **salas**, com renomear e desativar.
- Qualquer usuário: trocar a própria senha em **Conta**.
- Bloqueio de 15 minutos após 5 senhas erradas no mesmo login.

## Rodar em desenvolvimento

Requisitos: Node 24, pnpm e Docker.

```bash
cp .env.example .env        # e troque a senha do Postgres (nos dois lugares)
docker compose up -d db     # sobe só o Postgres, na porta 5433
pnpm install
pnpm db:migrar              # cria as tabelas
pnpm admin:criar admin "Administrador" "admin12345"   # admin só para desenvolvimento
pnpm dev                    # http://localhost:3000
```

## Subir em produção (servidor com Docker)

```bash
cp .env.example .env        # senha forte do Postgres; COOKIE_SEGURO=true se for HTTPS
docker compose --profile producao up -d --build
docker compose --profile producao run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```

O app fica na porta `APP_PORTA` (3000). Coloque na frente um proxy com HTTPS (Caddy, Nginx) ou um Cloudflare Tunnel. O Postgres só aceita conexões da própria máquina.

As migrações rodam sozinhas a cada `up`, antes do app iniciar.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | App em modo desenvolvimento |
| `pnpm db:gerar` | Gera migração a partir de `src/db/schema.ts` |
| `pnpm db:migrar` | Aplica as migrações |
| `pnpm admin:criar <login> "<Nome>" <senha>` | Cria um admin ou redefine a senha dele |
| `pnpm typecheck` / `pnpm lint` | Checagens |

## Estrutura

```
src/
  app/
    login/            tela e actions de login/logout
    (app)/            área logada (layout com menu)
      admin/usuarios/ cadastro de usuários
      admin/locais/   setores e salas
      conta/          trocar senha
  db/schema.ts        tabelas
  lib/auth.ts         sessão, exigirUsuario(), exigirAdmin()
  proxy.ts            redireciona para /login sem cookie
drizzle/              migrações SQL
scripts/              migrar e criar admin
```

## Próximas fases

2. Cadastro de itens com fotos (R2), listagem e filtros.
3. Relatório Excel (só link ou miniatura da foto) e histórico de alterações.
4. PWA e backup automático do banco.
5. Leitura do código de barras da etiqueta e painel com totais.
