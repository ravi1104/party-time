import crypto from "crypto";

function getConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) throw new Error("Cloudinary not configured.");
  return { cloudName, apiKey, apiSecret };
}

function sign(params: Record<string, string>, apiSecret: string): string {
  const str = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join("&") + apiSecret;
  return crypto.createHash("sha256").update(str).digest("hex");
}

export async function uploadToCloudinary(file: File, folder?: string): Promise<string> {
  const { cloudName, apiKey, apiSecret } = getConfig();
  const resourceType = file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "image" : "raw";

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signParams: Record<string, string> = { timestamp };
  if (folder) signParams.folder = folder;
  const signature = sign(signParams, apiSecret);

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", apiKey);
  form.append("timestamp", timestamp);
  form.append("signature", signature);
  if (folder) form.append("folder", folder);

  const res = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
    { method: "POST", body: form }
  );
  const data = (await res.json()) as { secure_url?: string; error?: { message: string } };
  if (!res.ok || !data.secure_url) throw new Error(data.error?.message ?? "Cloudinary upload failed.");
  return data.secure_url;
}

export async function deleteFromCloudinary(url: string): Promise<void> {
  if (!url.includes("res.cloudinary.com")) return;
  try {
    const { cloudName, apiKey, apiSecret } = getConfig();
    const resourceType = url.includes("/video/") ? "video" : url.includes("/raw/") ? "raw" : "image";
    // Extract public_id: everything after /upload/v{digits}/ and before the extension
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^./]+)?$/);
    if (!match) return;
    const publicId = match[1];

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = sign({ public_id: publicId, timestamp }, apiSecret);

    const form = new FormData();
    form.append("public_id", publicId);
    form.append("api_key", apiKey);
    form.append("timestamp", timestamp);
    form.append("signature", signature);

    await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`,
      { method: "POST", body: form }
    );
  } catch { /* best-effort cleanup */ }
}
