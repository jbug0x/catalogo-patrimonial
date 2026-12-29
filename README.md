# Controle de Patrimônio

Sistema web, pensado para celular, para cadastrar, localizar e conferir o patrimônio de uma instituição: computadores, monitores, móveis, equipamentos. É software livre, e cada lugar usa o próprio nome, logo e cores.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind · Postgres 17 · Drizzle ORM · Docker · fotos no Cloudflare R2 ou numa pasta do servidor.

## Regras do patrimônio

- O número é sempre guardado como texto, com os zeros à esquerda. Cada instituição cadastra os formatos que usa (veja [Personalizar](#personalizar)); número que não segue nenhum é salvo e vira pendência. Sem formato cadastrado, qualquer número serve.
- Um bem pode ter um número principal e vários secundários (antigos). Bem sem número é identificado pelo código interno `BEM-000123`.
- A importação **não corrige nada**: grava os dados como estão e lista o que precisa de revisão manual (pendências).

## Pendências

Falta de dado ou conflito **nunca impede salvar**: o bem é gravado e fica sinalizado. As pendências são recalculadas a cada tela, então somem sozinhas quando o bem é corrigido.

- **Todo bem** precisa de: número de patrimônio, setor, local e estado de conservação. Se o bem não tem número, marque **Este bem não tem patrimônio** no cadastro e ele deixa de ser cobrado.
- **Monitor** precisa também de: número de série (ou outro código).
- **Computador** precisa também de: número de série (outro código não basta), dizer se tem monitor secundário e, se tiver, o monitor cadastrado e vinculado, ou a resposta **Sim, com o mesmo patrimônio do computador**, ou **Sim, sem patrimônio (sem plaqueta)**, que dispensam cadastrar o monitor. Se está na rede, também a licença.
- Cada **origem** (`Admin > Origens`) diz se cobra número de série. Desmarque nas de bens cedidos, se for o caso.
- **Conflitos:** patrimônio ou série repetidos, número fora do padrão, monitor não encontrado, ambíguo ou ligado a vários computadores.
- O que faz um bem seguir as regras de computador ou de monitor é o **tipo da categoria** (`Admin > Categorias`), não o nome.
- Ao digitar um patrimônio, o cadastro mostra os bens que já usam aquele número e, no caso de monitor, a que computador está ligado.
- Corrigir um bem a partir de **Pendências** volta para a mesma aba depois de salvar.
- Cadastrar um monitor liga-o sozinho aos computadores que já citavam o número dele.

### Preencher vários de uma vez

Em **Bens** e em **Pendências** (patrimônio, setor, local, conservação e monitor secundário), marque os bens, ou todos os do filtro, e use **Preencher**. Por padrão só completa o que está em branco; para trocar o que já existe, marque "Substituir". Em **Bens**, também dá para trocar o status; como todo bem já tem um, ele muda sempre que for escolhido. Cada bem alterado ganha o próprio registro no histórico.

## Resumo

A tela **Resumo** mostra os bens por conservação, categoria, setor e local, os computadores por setor (com ou sem monitor secundário) e as pendências, em gráficos ou em tabela, com filtros. Clicar numa barra abre os bens dela. **Baixar Excel** gera as mesmas contas com os filtros da tela, mais as abas Pendências e Bens.

## Importar planilha

Em **Admin > Importar planilha**, serve qualquer `.xlsx`:

1. **Arquivo.** O sistema procura as tabelas de todas as abas, inclusive com título em cima, uma abaixo da outra ou lado a lado.
2. **Tabelas e colunas.** Marque as tabelas e confira o que é cada coluna (ou "Não importar"). O que a tabela não diz, como categoria ou setor, pode ser preenchido para todas as linhas. Se os títulos foram achados na linha errada, informe a linha certa.
3. **Conferir e importar.** Mostra os primeiros bens, os avisos e as pendências. Só grava ao confirmar.

Bens que já estão no sistema (mesmo patrimônio ou, sem ele, mesma série) ficam de fora, a menos que você desmarque a opção. A mesma tabela do mesmo arquivo não entra duas vezes, mas dá para importar uma tabela agora e outra depois. `pnpm importar` faz o mesmo aceitando todas as sugestões.

## O que já funciona

- **Importação** da planilha (`Admin > Importar planilha` ou `pnpm importar`): você escolhe as tabelas e diz o que é cada coluna, confere a prévia e só então grava. Veja [Importar planilha](#importar-planilha).
- **Bens:** listagem com busca (número, código, série, nome na rede, descrição, marca, modelo, local, setor; sem diferenciar acentos), filtros e paginação; ficha completa; cadastro e edição com fotos; dados de computador (nome na rede, licença, guichê, monitores vinculados); status e origem.
- **Exclusão** de bem cadastrado por engano, só pelo Administrador, com motivo e confirmação. Um retrato do bem fica na auditoria. Bem que saiu de uso não se exclui: recebe o status "Baixado".
- **Voltar para onde estava:** a lista de Bens, as Pendências e o Resumo guardam os filtros, a página e a posição enquanto a aba do navegador estiver aberta. Clicar no menu da lista em que já se está limpa os filtros.
- **Movimentação** com motivo obrigatório e histórico (quem, quando, de onde, para onde).
- **Auditoria** de toda criação, edição, exclusão, movimentação, importação e alteração de cadastros.
- **Cadastros** de setores, locais, categorias, origens (renomear e desativar) e formatos de número.
- **Ajuda:** manual com o passo a passo de cada tarefa e uma busca que entende perguntas ("como crio um novo usuário?"), com sinônimos e erros de digitação. Não usa IA nem internet. Cada perfil vê só o que pode fazer.
- **Perfis:** Administrador (tudo), Técnico (cadastra, edita e move bens) e Consulta (só vê).

## Rodar em desenvolvimento

Requisitos: Node 24, pnpm e Docker.

```bash
git clone https://github.com/jbug0x/catalogo-patrimonial.git
cd catalogo-patrimonial
cp .env.example .env        # troque a senha do Postgres (nos dois lugares) e o SEGREDO_APP
docker compose up -d db     # sobe só o Postgres, na porta 5433
pnpm install
pnpm db:migrar              # cria as tabelas
pnpm admin:criar admin "Administrador" "admin12345"   # admin só para desenvolvimento
pnpm dev                    # http://localhost:3030
# Depois, em Admin > Importar planilha, envie o .xlsx (guarde-o em dados/, que não vai para o git)
```

Em desenvolvimento as fotos ficam na pasta `./arquivos` (`ARMAZENAMENTO=local`).

## Subir em produção (servidor com Docker)

> Para instalar num servidor sem acesso à internet, siga [infra/servidor/README.md](infra/servidor/README.md).

```bash
git clone https://github.com/jbug0x/catalogo-patrimonial.git
cd catalogo-patrimonial
cp .env.example .env        # troque a senha do Postgres e o SEGREDO_APP; veja COOKIE_SEGURO abaixo
docker compose --profile producao up -d --build
docker compose --profile producao run --rm migrar pnpm admin:criar <login> "<Nome>" <senha>
```

O app fica em `http://<servidor>:3000` (mude a porta em `APP_PORTA`). O Postgres só aceita conexões da própria máquina. As migrações rodam sozinhas a cada `up`, antes do app iniciar.

**`COOKIE_SEGURO`:** use `true` com HTTPS e `false` com `http://`. Se ficar `true` num endereço `http://`, o login não segura: a pessoa digita a senha certa e volta para a tela de entrada.

### Primeiros passos

Entre com o administrador e, em **Admin**:

1. **Aparência:** nome, logo e cores da instituição.
2. **Origens** e **Formatos de número:** de quem são os bens e como são os números. Dá para pular: sem formato, qualquer número serve.
3. **Categorias, setores e locais:** cadastre os seus, ou deixe a importação criar a partir da planilha.
4. **Usuários:** um login para cada pessoa.
5. **Importar planilha**, se já houver uma lista dos bens.

Se outra instituição já tem um arquivo de modelo parecido com o que você precisa, comece por **Modelos de configuração**: ele preenche os itens 1 e 2.

### Endereço próprio

Para abrir por um nome, sem a porta, ponha na frente um proxy como o [Caddy](https://caddyserver.com). Exemplo de `Caddyfile` com o sistema no servidor `192.0.2.10`:

```
# Rede interna, sem HTTPS (COOKIE_SEGURO=false)
http://patrimonio.exemplo.org {
	reverse_proxy 192.0.2.10:3000
}
```

Com um domínio público que aponte para o Caddy, tire o `http://` do endereço: ele cuida do certificado HTTPS sozinho. Aí use `COOKIE_SEGURO=true`.

No DNS, o nome aponta para a máquina **onde está o Caddy**, que pode não ser a do sistema. A porta 80 (e a 443, com HTTPS) dessa máquina precisa estar livre e liberada no firewall. Não exponha a porta 3000 para a internet.

### Backup

Banco e fotos, para a pasta atual:

```bash
docker compose exec -T db sh -c 'pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"' > banco.dump
docker compose exec -T app sh -c 'tar -C /app/arquivos -czf - .' > fotos.tar.gz
```

Agende para rodar todo dia e guarde uma cópia fora do servidor, junto com o `.env`. Com as fotos no R2, só o banco sai daqui. Um script pronto e o passo a passo para restaurar estão em [infra/servidor](infra/servidor/README.md#backup).

### Atualizar

Faça o backup antes:

```bash
git pull
docker compose --profile producao up -d --build
```

### Produção e testes na mesma máquina

| | Produção | Testes |
|---|---|---|
| Endereço | porta 3000 | porta 3030 |
| Como sobe | `docker compose --profile producao up -d --build` | `pnpm dev` |
| Banco | `POSTGRES_DB` (`patrimonio`) | o do `DATABASE_URL` (`patrimonio_dev`) |
| Fotos | volume `arquivos` | pasta `./arquivos` |

1. Faça a alteração e teste na 3030. Se mudou o banco, rode `pnpm db:migrar`, que só mexe no banco de testes.
2. Aprovada, rode o comando de produção: ele recompila, aplica as migrações no banco de produção e troca a versão na 3000.

O que é cadastrado num ambiente não aparece no outro. `pnpm admin:criar` e `pnpm importar` também usam o `DATABASE_URL`, ou seja, o banco de testes; na produção, use `docker compose --profile producao run --rm migrar pnpm ...`.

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
    admin/cadastros/    setores, locais, categorias e origens
    admin/formatos/     formatos de número
    admin/modelos/      salvar, exportar, importar e trocar a configuração
    admin/aparencia/    nome, logo e cores da instituição
    admin/usuarios/     usuários e perfis
    ajuda/              manual e busca
  db/schema.ts          tabelas
  lib/patrimonio.ts     limpeza e separação dos números
  lib/regras.ts         origens e formatos de número (regras puras, testadas)
  lib/pendencias.ts     regras de pendência (puras, testadas)
  lib/importacao/       leitura da planilha, detecção de tabelas, campos, plano e gravação
  lib/ajuda/            textos do manual (artigos.ts) e a busca (busca.ts)
  lib/auditoria.ts      registro de auditoria
tests/                  testes (vitest)
drizzle/                migrações SQL
scripts/                migrar, criar admin, importar, CORS do R2
```

## Personalizar

Em **Admin > Aparência**, sem mexer no código:

- **Textos:** nome do sistema, unidade, instituição e órgão superior.
- **Logo:** PNG, JPG ou WebP de até 500 KB. Fica no banco e entra no backup.
- **Cor principal:** botões, links e gráficos. O resto é neutro. O sistema a clareia no tema escuro ou escurece no claro quando precisa, para dar leitura.
- **Tema:** começa no escuro. Cada pessoa troca pelo botão no topo, e a escolha fica no navegador dela.

A tela mostra uma prévia antes de salvar. Vale para todos os usuários, para a tela de login, o ícone da aba e o Excel do Resumo.

Em **Admin > Modelos de configuração**, guarde a aparência (com a logo), as origens e os formatos como um modelo:

- **Salvar** a configuração em uso com um nome e ter vários modelos na lista.
- **Exportar** um modelo como arquivo `.json` e **importar** em outra instalação. Importar só põe o modelo na lista.
- **Usar** um modelo: a tela mostra antes tudo o que muda e como ficam as pendências. Nenhum bem é alterado; origem que não está no modelo é removida ou, se algum bem a usa, só desativada. A configuração de antes fica guardada como "Configuração anterior", para poder voltar.

O arquivo não leva bens, setores, locais, categorias, usuários nem senhas.

Em **Admin > Origens**, diga de quem podem ser os bens (próprio, cedido por outra instituição…), qual já vem escolhida e quais não cobram número de série.

Em **Admin > Formatos de número**, diga como são os números de patrimônio: com o que começam, quantos dígitos têm e com o que terminam. Por exemplo, "começa com `77`, depois 12 dígitos". Um formato pode valer para todos os bens ou só para os de uma origem. A tela tem um campo para testar números. Mudar um formato reavalia na hora os bens já cadastrados.

No código, as telas usam só as cores de `src/app/globals.css` (`blue` é a cor principal; não use cor solta). O padrão fica em `src/lib/aparencia.ts`, e o cálculo dos tons, em `src/lib/cores.ts`.

## Próximas fases

- Vistoria pelo celular com leitura de QR/código de barras.
- Etiquetas QR em PDF.
- Tela de auditoria.

## Contribuir

Veja [CONTRIBUTING.md](CONTRIBUTING.md).

## Licença

[GNU AGPL-3.0](LICENSE). Pode usar, copiar, modificar e distribuir. Quem modificar o sistema e o oferecer pela rede precisa dar aos usuários acesso ao código modificado: aponte o link do rodapé para ele em **Admin > Aparência**.
