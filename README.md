# Catálogo Patrimonial

App web, pensado para celular, para patrimoniar itens: número de patrimônio, número de série, estado, observação, fotos e localização (setor > sala).

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind · Postgres 17 · Drizzle ORM · Docker · fotos no Cloudflare R2 ou numa pasta do servidor.

## O que já funciona

**Fase 1: acesso e locais**
- Login com usuário e senha; sessão de 30 dias guardada no banco.
- Perfis **admin** (gerencia usuários e locais) e **operador** (cadastra itens).
- Admin: criar e editar usuários, redefinir senha, desativar conta.
- Admin: pré-cadastro de **setores** e **salas**, com renomear e desativar.
- Qualquer usuário: trocar a própria senha em **Conta**.
- Bloqueio de 15 minutos após 5 senhas erradas no mesmo login.

**Fase 2: itens**
- Cadastro de item: patrimônio (único), nº de série, descrição, categoria, estado, setor/sala, observação e até 8 fotos.
- Fotos pela câmera ou galeria. O celular reduz cada foto antes de enviar (até 1600px, mais uma miniatura de 400px).
- O cadastro lembra o último setor e sala usados no aparelho.
- Patrimônio repetido é recusado, com link para o item que já existe.
- Edição com histórico: quem mudou o quê, mudanças de sala e fotos adicionadas/removidas.
- Listagem com busca (patrimônio, série ou descrição), filtro por setor/sala e por estado, e paginação.
- As fotos só abrem para quem está logado.

**Fase 3: relatório Excel**
- Botão **Excel** na listagem de itens (só admin), que exporta com os mesmos filtros da tela.
- Na hora de baixar, escolha entre **só o link** da foto ou a **miniatura dentro da célula**.
- Aba **Itens**: todos os campos, setor/sala, quem cadastrou e atualizou (horário de Brasília), links para a foto e para o item, filtro automático no cabeçalho.
- Aba **Resumo**: filtros usados, total, contagem por estado e por setor/sala.
- Os links da planilha usam `APP_URL`, se definido; senão, o endereço pelo qual o app foi acessado.

## Rodar em desenvolvimento

Requisitos: Node 24, pnpm e Docker.

```bash
cp .env.example .env        # troque a senha do Postgres (nos dois lugares) e o SEGREDO_APP
docker compose up -d db     # sobe só o Postgres, na porta 5433
pnpm install
pnpm db:migrar              # cria as tabelas
pnpm admin:criar admin "Administrador" "admin12345"   # admin só para desenvolvimento
pnpm dev                    # http://localhost:3000
```

Em desenvolvimento as fotos ficam na pasta `./arquivos` (`ARMAZENAMENTO=local`).

## Subir em produção (servidor com Docker)

```bash
cp .env.example .env        # senha forte do Postgres, SEGREDO_APP; COOKIE_SEGURO=true se for HTTPS
docker compose --profile producao up -d --build
docker compose --profile producao run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```

O app fica na porta `APP_PORTA` (3000). Coloque na frente um proxy com HTTPS (Caddy, Nginx) ou um Cloudflare Tunnel. O Postgres só aceita conexões da própria máquina. As migrações rodam sozinhas a cada `up`, antes do app iniciar.

### Fotos no Cloudflare R2 (opcional)

Sem R2, as fotos ficam no volume Docker `arquivos`. Para usar o R2:

1. No painel da Cloudflare, crie um bucket R2 (ex.: `catalogo-patrimonial`).
2. Em **R2 > Gerenciar tokens de API**, crie um token com permissão de **leitura e escrita de objetos** só nesse bucket.
3. No `.env`: `ARMAZENAMENTO=r2`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` e `APP_URL`.
4. Rode uma vez `pnpm r2:cors`, que libera o navegador a enviar as fotos direto para o bucket.
5. Reinicie o app.

O bucket continua privado: o app gera links temporários para enviar e para ver as fotos.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | App em modo desenvolvimento |
| `pnpm db:gerar` | Gera migração a partir de `src/db/schema.ts` |
| `pnpm db:migrar` | Aplica as migrações |
| `pnpm admin:criar <login> "<Nome>" <senha>` | Cria um admin ou redefine a senha dele |
| `pnpm r2:cors` | Configura o CORS do bucket R2 |
| `pnpm typecheck` / `pnpm lint` | Checagens |

## Estrutura

```
src/
  app/
    login/              tela e actions de login/logout
    (app)/              área logada (layout com menu)
      itens/            listagem, novo, [id] (detalhe) e [id]/editar
      admin/usuarios/   cadastro de usuários
      admin/locais/     setores e salas
      conta/            trocar senha
    api/upload/         recebe fotos quando ARMAZENAMENTO=local
    fotos/[arquivo]/    entrega as fotos (só logado)
    relatorios/itens/   gera o Excel (só admin)
  db/schema.ts          tabelas
  lib/auth.ts           sessão, exigirUsuario(), exigirAdmin()
  lib/armazenamento.ts  R2 ou pasta local
  lib/imagem.ts         redução das fotos no navegador
  lib/relatorio-excel.ts montagem da planilha
  lib/filtros-itens.ts  filtros da URL, iguais na listagem e no Excel
  proxy.ts              redireciona para /login sem cookie
drizzle/                migrações SQL
scripts/                migrar, criar admin, CORS do R2
```

## Próximas fases

4. PWA e backup automático do banco.
5. Leitura do código de barras da etiqueta e painel com totais.
