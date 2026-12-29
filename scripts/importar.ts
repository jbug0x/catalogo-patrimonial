// Importa a planilha pela linha de comando (também serve de "seed" do banco).
// Usa as tabelas e colunas que o sistema reconhece sozinho; para escolher, use a tela Admin > Importar.
// Uso:  pnpm importar "dados/patrimonio.xlsx"            (só prévia)
//       pnpm importar "dados/patrimonio.xlsx" --confirmar
import "dotenv/config";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { criarBd } from "../src/db/conexao";
import { categorias } from "../src/db/schema";
import { idTabela } from "../src/lib/importacao/campos";
import { ErroImportacao, executarImportacao, hashDoArquivo, tabelasJaImportadas } from "../src/lib/importacao/executar";
import { bensDoPlanoParaPendencias, existentesDe, planejarImportacao } from "../src/lib/importacao/planejar";
import { abrirPlanilha, ErroPlanilha } from "../src/lib/importacao/planilha";
import { detectarTabelas } from "../src/lib/importacao/tabelas";
import { detectarPendencias, resumirPendencias } from "../src/lib/pendencias";
import { bensParaPendencias } from "../src/lib/pendencias-bd";
import { lerRegras } from "../src/lib/regras-bd";

async function main() {
  const args = process.argv.slice(2);
  const confirmar = args.includes("--confirmar");
  const caminho = args.find((a) => !a.startsWith("--"));
  if (!caminho) throw new Error('Informe o arquivo: pnpm importar "dados/planilha.xlsx" [--confirmar]');
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL não definida.");

  const bytes = new Uint8Array(readFileSync(caminho));
  const hash = hashDoArquivo(bytes);
  const grades = await abrirPlanilha(bytes);
  const { bd, conexao } = criarBd(url, 2);
  try {
    const [feitas, atuais, cadastradas, regras] = await Promise.all([
      tabelasJaImportadas(bd, hash),
      bensParaPendencias(bd),
      bd.select({ nome: categorias.nome, tipo: categorias.tipo }).from(categorias),
      lerRegras(bd),
    ]);
    const tabelas = grades.flatMap((g) => detectarTabelas(g, regras.origens)).filter((t) => t.sugerida && !feitas.has(idTabela(t.config)));
    if (!tabelas.length) {
      throw new ErroImportacao(feitas.size ? "As tabelas deste arquivo já foram importadas." : "Não reconheci nenhuma tabela de bens.");
    }
    const plano = planejarImportacao(
      grades,
      { tabelas: tabelas.map((t) => t.config), pularExistentes: true },
      regras,
      existentesDe(atuais, cadastradas),
    );
    const pendencias = detectarPendencias(bensDoPlanoParaPendencias(plano), regras);

    console.log(`\nArquivo: ${basename(caminho)}`);
    for (const a of plano.abas) console.log(`  ${a.aba.padEnd(18)} ${String(a.bens).padStart(5)} bens`);
    if (plano.jaExistentes.length) console.log(`  Já estão no sistema (ficam de fora): ${plano.jaExistentes.length}`);
    if (plano.abasIgnoradas.length) console.log(`  Abas ignoradas: ${plano.abasIgnoradas.join(", ")}`);
    console.log(`  Setores: ${plano.setores.length} · Locais: ${plano.locais.length} · Categorias: ${plano.categorias.length}`);
    console.log(`  Linhas com observação da importação: ${plano.bens.filter((b) => b.observacoes.length).length}`);
    console.log(`\nPendências para revisão (${pendencias.length}):`);
    for (const r of resumirPendencias(pendencias)) console.log(`  ${String(r.total).padStart(4)}  ${r.rotulo}`);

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
