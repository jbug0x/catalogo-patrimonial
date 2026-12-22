// Libera o navegador a enviar fotos direto para o bucket R2 (rodar uma vez).
// Uso: pnpm r2:cors   (lê R2_* e APP_URL do .env)
import "dotenv/config";
import { createHash } from "node:crypto";
import { AwsClient } from "aws4fetch";

async function main() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, APP_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error("Preencha R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY e R2_BUCKET no .env.");
  }
  const origens = [APP_URL, "http://localhost:3030"].filter(Boolean) as string[];

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<CORSConfiguration>
  <CORSRule>
${origens.map((o) => `    <AllowedOrigin>${new URL(o).origin}</AllowedOrigin>`).join("\n")}
    <AllowedMethod>PUT</AllowedMethod>
    <AllowedMethod>GET</AllowedMethod>
    <AllowedHeader>content-type</AllowedHeader>
    <MaxAgeSeconds>3600</MaxAgeSeconds>
  </CORSRule>
</CORSConfiguration>`;

  const cliente = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: "s3",
    region: "auto",
  });
  const resposta = await cliente.fetch(
    `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}?cors`,
    {
      method: "PUT",
      body: xml,
      headers: {
        "Content-Type": "application/xml",
        "Content-MD5": createHash("md5").update(xml).digest("base64"),
      },
    },
  );
  if (!resposta.ok) throw new Error(`R2 respondeu ${resposta.status}: ${await resposta.text()}`);
  console.log(`CORS configurado no bucket ${R2_BUCKET} para: ${origens.join(", ")}`);
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : erro);
  process.exit(1);
});
