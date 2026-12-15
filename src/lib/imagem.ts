// Roda no navegador: reduz a foto antes de enviar (celular tira fotos de 3 a 8 MB).

async function carregar(arquivo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      // Respeita a orientação EXIF (foto "deitada" do celular).
      return await createImageBitmap(arquivo, { imageOrientation: "from-image" });
    } catch {
      // Alguns navegadores não decodificam certos formatos aqui; tenta pelo <img>.
    }
  }
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function paraJpeg(origem: ImageBitmap | HTMLImageElement, ladoMaximo: number, qualidade: number) {
  const largura = "naturalWidth" in origem ? origem.naturalWidth : origem.width;
  const altura = "naturalHeight" in origem ? origem.naturalHeight : origem.height;
  const escala = Math.min(1, ladoMaximo / Math.max(largura, altura));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // fundo branco para PNG com transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(origem, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao converter a foto."))), "image/jpeg", qualidade),
  );
}

/** Foto (até 1600px) e miniatura (até 400px), ambas em JPEG. */
export async function prepararImagem(arquivo: File) {
  const origem = await carregar(arquivo);
  try {
    const [foto, miniatura] = await Promise.all([
      paraJpeg(origem, 1600, 0.82),
      paraJpeg(origem, 400, 0.75),
    ]);
    return { foto, miniatura };
  } finally {
    if ("close" in origem) origem.close();
  }
}
