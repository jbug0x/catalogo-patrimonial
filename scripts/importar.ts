// Importa a planilha pela linha de comando (também serve de "seed" do banco).
// Uso:  pnpm importar "dados/Patrimonios do GTI NUINF - organizado.xlsx"            (só prévia)
//       pnpm importar "dados/Patrimonios do GTI NUINF - organizado.xlsx" --confirmar
import "dotenv/config";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { criarBd } from "../src/db/conexao";
import { ErroImportacao, executarImportacao, hashDoArquivo, importacaoExistente } from "../src/lib/importacao/executar";
import { bensDoPlanoParaPendencias, planejarImportacao } from "../src/lib/importacao/planejar";
import { ErroPlanilha, lerPlanilha } from "../src/lib/importacao/planilha";
import { detectarPendencias, resumirPendencias } from "../src/lib/pendencias";

async function main() {
  const args = process.argv.slice(2);
  const confirmar = args.includes("--confirmar");
  const caminho = args.find((a) => !a.startsWith("--"));
  if (!caminho) throw new Error('Informe o arquivo: pnpm importar "dados/planilha.xlsx" [--confirmar]');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");

  const bytes = new Uint8Array(readFileSync(caminho));
  const plano = planejarImportacao(await lerPlanilha(bytes));
  const pendencias = detectarPendencias(bensDoPlanoParaPendencias(plano));

  console.log(`\nArquivo: ${basename(caminho)}`);
  for (const a of plano.abas) console.log(`  ${a.aba.padEnd(18)} ${String(a.bens).padStart(5)} bens`);
  if (plano.abasIgnoradas.length) console.log(`  Abas ignoradas: ${plano.abasIgnoradas.join(", ")}`);
  console.log(`  Setores: ${plano.setores.length} · Locais: ${plano.locais.length} · Categorias: ${plano.categorias.length}`);
  const anotadas = plano.bens.filter((b) => b.observacoes.length);
  console.log(`  Linhas com observação da importação: ${anotadas.length}`);
  console.log(`\nPendências para revisão (${pendencias.length}):`);
  for (const r of resumirPendencias(pendencias)) console.log(`  ${String(r.total).padStart(4)}  ${r.rotulo}`);

  const { bd, conexao } = criarBd(url, 2);
  try {
    const hash = hashDoArquivo(bytes);
    if (await importacaoExistente(bd, hash)) throw new ErroImportacao("Este arquivo já foi importado antes.");
    if (!confirmar) {
      console.log("\nNada foi gravado. Para importar, rode de novo com --confirmar.");
      return;
    }
    const { importacaoId } = await executarImportacao(bd, plano, { nome: basename(caminho), hash }, { usuarioId: null });
    console.log(`\nImportação concluída (${importacaoId}). Veja o relatório em Admin › Importar.`);
  } finally {
    await conexao.end();
  }
}

main().catch((erro) => {
  console.error(erro instanceof ErroPlanilha || erro instanceof ErroImportacao ? erro.message : erro);
  process.exit(1);
});
