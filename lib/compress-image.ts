// Compress an image File to stay under maxMB using the Canvas API.
// Returns the original file unchanged if it already fits.
export async function compressImage(file: File, maxMB = 1): Promise<File> {
  const maxBytes = maxMB * 1024 * 1024;
  if (file.size <= maxBytes) return file;

  const bitmap = await createImageBitmap(file);
  let { width, height } = bitmap;

  // Scale longest side to 1920px at most
  const maxDim = 1920;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // Reduce JPEG quality in steps until under limit
  for (let q = 0.85; q >= 0.25; q -= 0.1) {
    const blob = await toBlob(canvas, "image/jpeg", q);
    if (blob && blob.size <= maxBytes) {
      return blobToFile(blob, file.name);
    }
  }

  // Last resort: scale canvas down and try again
  const downscale = Math.sqrt(maxBytes / (width * height * 3));
  if (downscale < 1) {
    canvas.width = Math.round(width * downscale);
    canvas.height = Math.round(height * downscale);
    ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height);
  }
  const blob = await toBlob(canvas, "image/jpeg", 0.7);
  if (blob) return blobToFile(blob, file.name);

  return file;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

function blobToFile(blob: Blob, originalName: string): File {
  const name = originalName.replace(/\.[^.]+$/, ".jpg");
  return new File([blob], name, { type: "image/jpeg" });
}
