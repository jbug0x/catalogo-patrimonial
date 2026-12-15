import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { AwsClient } from "aws4fetch";

/**
 * Onde as fotos ficam.
 * - "r2": Cloudflare R2. O celular envia direto para o R2 por URL assinada.
 * - "local": pasta no servidor (desenvolvimento, ou produção sem R2).
 */
type Driver = "r2" | "local";

export const TAMANHO_MAXIMO_FOTO = 10 * 1024 * 1024; // 10 MB
const VALIDADE_UPLOAD_S = 10 * 60;
const VALIDADE_LEITURA_S = 60 * 60;

/** Formato das chaves que o próprio app gera. */
export const REGEX_CHAVE = /^fotos\/[0-9a-f-]{36}(-mini)?\.jpg$/;

function driver(): Driver {
  return process.env.ARMAZENAMENTO === "r2" ? "r2" : "local";
}

function segredo() {
  const s = process.env.SEGREDO_APP;
  if (!s || s.length < 32) throw new Error("SEGREDO_APP ausente ou curto (mínimo 32 caracteres).");
  return s;
}

// ---------- R2 ----------

let clienteR2: AwsClient | null = null;
function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error("ARMAZENAMENTO=r2, mas faltam R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY ou R2_BUCKET.");
  }
  clienteR2 ??= new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  return {
    cliente: clienteR2,
    url: (chave: string) =>
      new URL(`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/${chave}`),
  };
}

async function urlAssinadaR2(chave: string, metodo: "GET" | "PUT", validadeS: number) {
  const { cliente, url } = r2();
  const alvo = url(chave);
  alvo.searchParams.set("X-Amz-Expires", String(validadeS));
  const assinada = await cliente.sign(new Request(alvo, { method: metodo }), {
    aws: { signQuery: true },
  });
  return assinada.url;
}

// ---------- Local ----------

function pastaLocal() {
  return path.resolve(process.env.PASTA_ARQUIVOS ?? "./arquivos");
}

function caminhoLocal(chave: string) {
  if (!REGEX_CHAVE.test(chave)) throw new Error("Chave de arquivo inválida.");
  return path.join(pastaLocal(), chave);
}

function assinar(chave: string, expira: number) {
  return createHmac("sha256", segredo()).update(`${chave}:${expira}`).digest("base64url");
}

/** Confere a assinatura de um upload local (rota /api/upload). */
export function uploadLocalValido(chave: string, expira: number, assinatura: string) {
  if (!REGEX_CHAVE.test(chave) || !Number.isFinite(expira) || expira < Date.now() / 1000) {
    return false;
  }
  const esperado = Buffer.from(assinar(chave, expira));
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export async function gravarLocal(chave: string, dados: Buffer) {
  const destino = caminhoLocal(chave);
  await mkdir(path.dirname(destino), { recursive: true });
  await writeFile(destino, dados);
}

export async function lerLocal(chave: string) {
  return readFile(caminhoLocal(chave));
}

// ---------- API usada pelo app ----------

export type DestinoUpload = { chave: string; url: string };

/** Gera a chave de uma foto e da miniatura dela, e as URLs para enviar cada uma. */
export async function prepararUploadFoto(): Promise<{ foto: DestinoUpload; miniatura: DestinoUpload }> {
  const id = randomUUID();
  const chaves = { foto: `fotos/${id}.jpg`, miniatura: `fotos/${id}-mini.jpg` };

  const gerar = async (chave: string): Promise<DestinoUpload> => {
    if (driver() === "r2") {
      return { chave, url: await urlAssinadaR2(chave, "PUT", VALIDADE_UPLOAD_S) };
    }
    const expira = Math.floor(Date.now() / 1000) + VALIDADE_UPLOAD_S;
    const q = new URLSearchParams({ chave, expira: String(expira), assinatura: assinar(chave, expira) });
    return { chave, url: `/api/upload?${q}` };
  };

  return { foto: await gerar(chaves.foto), miniatura: await gerar(chaves.miniatura) };
}

/** URL temporária para o navegador baixar a foto do R2, ou null se o driver for local. */
export async function urlLeituraR2(chave: string): Promise<string | null> {
  if (driver() !== "r2") return null;
  return urlAssinadaR2(chave, "GET", VALIDADE_LEITURA_S);
}

/** Bytes de um arquivo (usado para embutir miniaturas no Excel). Null se não existir. */
export async function lerArquivo(chave: string): Promise<Buffer | null> {
  if (!REGEX_CHAVE.test(chave)) return null;
  try {
    if (driver() === "r2") {
      const { cliente, url } = r2();
      const resposta = await cliente.fetch(url(chave));
      return resposta.ok ? Buffer.from(await resposta.arrayBuffer()) : null;
    }
    return await lerLocal(chave);
  } catch {
    return null;
  }
}

/** Apaga arquivos; falhas são só registradas (o registro no banco já saiu). */
export async function removerArquivos(chaves: string[]) {
  await Promise.all(
    chaves.map(async (chave) => {
      try {
        if (driver() === "r2") {
          const { cliente, url } = r2();
          await cliente.fetch(url(chave), { method: "DELETE" });
        } else {
          await rm(caminhoLocal(chave), { force: true });
        }
      } catch (erro) {
        console.error(`Falha ao apagar ${chave}:`, erro);
      }
    }),
  );
}

/** Caminho público (dentro do app) para exibir uma foto. Exige login. */
export function caminhoFoto(chave: string) {
  return `/${chave}`;
}
