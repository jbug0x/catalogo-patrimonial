# Como contribuir

Correções, ideias e melhorias são bem-vindas, de qualquer instituição ou pessoa.

## Relatar um problema ou sugerir algo

Abra uma [issue](https://github.com/jbug0x/catalogo-patrimonial/issues) dizendo o que fez, o que esperava e o que aconteceu.

**Não publique dados reais.** Antes de enviar um print ou uma planilha, troque números de patrimônio e de série, nomes de pessoas, nomes de máquinas e endereços de rede por exemplos inventados.

**Falha de segurança:** não descreva o problema numa issue pública. Abra uma issue pedindo um contato reservado, sem os detalhes.

## Enviar uma mudança

1. Prepare o ambiente seguindo [Rodar em desenvolvimento](README.md#rodar-em-desenvolvimento).
2. Crie uma branch para a mudança. Se ela for grande, abra uma issue antes, para combinar o caminho.
3. Rode as verificações. Os testes usam um banco separado, criado sozinho:

   ```bash
   pnpm typecheck
   pnpm lint
   pnpm test
   ```

4. Abra um pull request explicando o que muda para quem usa o sistema.

## Regras do projeto

- **Nada de uma instituição só.** Nome, logo, cores, origens e formatos de número são configurados no Admin. Se a sua instituição precisa de uma regra diferente, ela deve virar configuração, não código fixo.
- **O número de patrimônio é texto**, com os zeros à esquerda.
- **Falta de dado ou conflito não impede salvar:** vira pendência.
- **A importação não corrige nada sozinha.**
- **Validação e permissão são conferidas no servidor**, e toda alteração fica na auditoria.
- Textos, nomes no código e commits em português simples.
- Mudou uma tela? Atualize o artigo dela em `src/lib/ajuda/artigos.ts`.
- Nas telas, use só as cores de `src/app/globals.css`.
- Mudou `src/db/schema.ts`? Gere a migração com `pnpm db:gerar` e envie junto. Não altere migração já publicada: há instalações que já passaram por ela.
- Nunca envie `.env`, senhas, planilhas ou fotos reais. As pastas `dados/` e `arquivos/` já ficam fora do git.

## Licença

Ao contribuir, você concorda em publicar a sua mudança sob a [GNU AGPL-3.0](LICENSE).
