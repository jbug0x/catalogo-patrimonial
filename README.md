# Patrimônio GTI/NUINF

Sistema web, pensado para celular, de controle e vistoria do patrimônio de TI do GTI/NUINF (Procon/ES).

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind · Postgres 17 · Drizzle ORM · Docker · fotos no Cloudflare R2 ou numa pasta do servidor.

## Regras do patrimônio

- Número padrão: `77` + 12 dígitos, sempre guardado como texto. Também são aceitos `009903/S`, números antigos de 5 a 7 dígitos e os de 4 dígitos do Sebrae. Qualquer outro só é salvo depois de confirmação e vira pendência.
- Um bem pode ter um número principal e vários secundários (antigos). Bem sem número é identificado pelo código interno `BEM-000123`.
- A importação **não corrige nada**: grava os dados como estão e lista o que precisa de revisão manual (pendências).

## O que já funciona (Fase 1)

- **Importação** da planilha (`Admin > Importar planilha` ou `pnpm importar`): prévia antes de gravar (contagens, setores/locais/categorias, observações, pendências), bloqueio de arquivo já importado e relatório depois.
- **Bens:** listagem com busca (número, código, série, nome na rede, descrição, marca, modelo, local, setor; sem diferenciar acentos), filtros e paginação; ficha completa; cadastro e edição com fotos; dados de computador (nome na rede, licença, guichê, monitores vinculados); status e origem.
- **Movimentação** com motivo obrigatório e histórico (quem, quando, de onde, para onde).
- **Auditoria** de toda criação, edição, movimentação, importação e alteração de cadastros.
- **Cadastros** de setores, locais e categorias (renomear e desativar).
- **Perfis:** Administrador (tudo), Técnico (cadastra, edita e move bens) e Consulta (só vê).

## Rodar em desenvolvimento

Requisitos: Node 24, pnpm e Docker.

```bash
cp .env.example .env        # troque a senha do Postgres (nos dois lugares) e o SEGREDO_APP
docker compose up -d db     # sobe só o Postgres, na porta 5433
pnpm install
pnpm db:migrar              # cria as tabelas
pnpm admin:criar admin "Administrador" "admin12345"   # admin só para desenvolvimento
pnpm dev                    # http://localhost:3000
# Depois, em Admin > Importar planilha, envie o .xlsx (guarde-o em dados/, que não vai para o git)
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

1. No painel da Cloudflare, crie um bucket R2 (ex.: `patrimonio`).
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
| `pnpm importar "<arquivo.xlsx>"` | Mostra a prévia da importação; com `--confirmar`, importa |
| `pnpm test` | Testes (usa um banco `<nome>_teste`, criado sozinho) |
| `pnpm r2:cors` | Configura o CORS do bucket R2 |
| `pnpm typecheck` / `pnpm lint` | Checagens |

## Estrutura

```
src/
  app/(app)/
    bens/               listagem, novo, [id] (ficha), [id]/editar, [id]/mover
    admin/importar/     prévia, confirmação e relatório da importação
    admin/cadastros/    setores, locais e categorias
    admin/usuarios/     usuários e perfis
  db/schema.ts          tabelas
  lib/patrimonio.ts     formatos de número
  lib/pendencias.ts     regras de pendência (puras, testadas)
  lib/importacao/       leitura da planilha, plano e gravação
  lib/auditoria.ts      registro de auditoria
tests/                  testes (vitest)
drizzle/                migrações SQL
scripts/                migrar, criar admin, importar, CORS do R2
```

## Próximas fases

2. Vistoria pelo celular com leitura de QR/código de barras.
3. Painel, tela de pendências, etiquetas QR em PDF e exportações Excel.
4. Tela de auditoria, Docker revisado, backup e atualização.
