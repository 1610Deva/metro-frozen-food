import { createHash } from "node:crypto";
import { CatalogError } from "./catalog.service.js";

export const imageLimit = 5 * 1024 * 1024;
const pixelLimit = 16_000_000;
const productBucket = "metro-product-images";
const formats = new Map([["image/jpeg", "jpeg"], ["image/png", "png"], ["image/webp", "webp"]]);

export function supportsImageType(type) {
  return formats.has(type);
}

export function imageError(code) {
  const messages = {
    IMAGE_TYPE: [415, "Pilih gambar JPEG, PNG, atau WebP."],
    IMAGE_ENCODING: [415, "Unggah file asli tanpa kompresi pada permintaan."],
    IMAGE_TOO_LARGE: [413, "Ukuran file maksimal 5 MiB."],
    IMAGE_INVALID: [400, "Isi file tidak cocok dengan format gambar atau tidak dapat dibaca."],
    IMAGE_ANIMATED: [400, "Gambar animasi tidak didukung."],
    IMAGE_PIXELS: [400, "Resolusi gambar maksimal 16 megapiksel."],
    IMAGE_PROCESSING_UNAVAILABLE: [503, "Pemrosesan gambar belum tersedia."],
    IMAGE_STORAGE_CONFIG: [503, "Konfigurasi penyimpanan gambar produk belum sesuai."],
    IMAGE_STORAGE_UNAVAILABLE: [503, "Penyimpanan gambar produk sedang tidak dapat diakses."],
  };
  const [status, message] = messages[code];
  return new CatalogError(status, message, code, status < 500 ? { imageUrl: message } : undefined);
}

const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

function signatureMatches(bytes, format) {
  if (format === "jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (format === "png") return bytes.subarray(0, 8).equals(pngSignature);
  return bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

function hasAnimationChunk(bytes, format) {
  if (format === "jpeg") return false;
  // APNG can be decoded as a still by libvips. Inspect container chunks as well as decoded page count.
  for (let offset = format === "png" ? 8 : 12; offset + 8 <= bytes.length;) {
    if (format === "png") {
      const size = bytes.readUInt32BE(offset);
      const type = bytes.toString("ascii", offset + 4, offset + 8);
      if (type === "acTL" || type === "fcTL" || type === "fdAT") return true;
      offset += size + 12;
    } else {
      const type = bytes.toString("ascii", offset, offset + 4);
      const size = bytes.readUInt32LE(offset + 4);
      if (type === "ANIM" || type === "ANMF" || (type === "VP8X" && (bytes[offset + 8] & 2))) return true;
      offset += size + 8 + (size % 2);
    }
  }
  return false;
}

export async function normalizeProductImage(bytes, type) {
  const format = formats.get(type);
  if (!format) throw imageError("IMAGE_TYPE");
  if (!Buffer.isBuffer(bytes) || !bytes.length) throw imageError("IMAGE_INVALID");
  if (bytes.length > imageLimit) throw imageError("IMAGE_TOO_LARGE");
  if (!signatureMatches(bytes, format)) throw imageError("IMAGE_INVALID");
  if (hasAnimationChunk(bytes, format)) throw imageError("IMAGE_ANIMATED");
  const { default: sharp } = await import("sharp").catch(() => { throw imageError("IMAGE_PROCESSING_UNAVAILABLE"); });
  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: pixelLimit });
    const metadata = await image.metadata();
    if (metadata.format !== format || !metadata.width || !metadata.height) throw imageError("IMAGE_INVALID");
    if ((metadata.pages ?? 1) > 1) throw imageError("IMAGE_ANIMATED");
    if (metadata.width * metadata.height > pixelLimit) throw imageError("IMAGE_PIXELS");
    return await image.rotate().resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 }).toBuffer();
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    throw imageError(/pixel limit/i.test(error.message) ? "IMAGE_PIXELS" : "IMAGE_INVALID");
  }
}

function storageConfig(env) {
  try {
    const url = new URL(env.METRO_PROOF_STORAGE_URL);
    const key = env.METRO_PROOF_SERVICE_KEY;
    if (env.METRO_PRODUCT_IMAGE_BUCKET !== productBucket || env.METRO_PROOF_BUCKET === productBucket ||
      url.protocol !== "https:" || url.href !== url.origin + "/" || !key?.trim()) throw new Error();
    return { base: url.origin + "/storage/v1", key };
  } catch {
    throw imageError("IMAGE_STORAGE_CONFIG");
  }
}

async function matchesBytes(response, expected) {
  if (!response.ok || !response.body) return false;
  const reader = response.body.getReader();
  let offset = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return offset === expected.length;
      const end = offset + value.length;
      if (end > expected.length || !expected.subarray(offset, end).equals(value)) return false;
      offset = end;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function storeProductImage(bytes, { env = process.env, fetcher = fetch } = {}) {
  const { base, key } = storageConfig(env);
  const path = productBucket + "/v1/" + createHash("sha256").update(bytes).digest("hex") + ".webp";
  const request = (route, options = {}, timeout = 3000) => fetcher(base + route, {
    ...options, redirect: "error", signal: AbortSignal.timeout(timeout),
    headers: { apikey: key, Authorization: "Bearer " + key, ...options.headers },
  });
  try {
    const bucket = await request("/bucket/" + productBucket);
    if (!bucket.ok) throw imageError(bucket.status === 404 ? "IMAGE_STORAGE_CONFIG" : "IMAGE_STORAGE_UNAVAILABLE");
    const info = await bucket.json();
    if (info.id !== productBucket || info.public !== true) throw imageError("IMAGE_STORAGE_CONFIG");

    const response = await request("/object/" + path, {
      method: "POST", headers: { "Content-Type": "image/webp", "x-upsert": "false" }, body: bytes,
    }, 12000);
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const duplicate = response.status === 409 || error?.error === "Duplicate" ||
        ["KeyAlreadyExists", "ResourceAlreadyExists", "Duplicate"].includes(error?.code);
      if (!duplicate || !await matchesBytes(await request("/object/authenticated/" + path), bytes)) {
        throw imageError("IMAGE_STORAGE_UNAVAILABLE");
      }
    } else {
      await response.body?.cancel();
    }
    return { imageUrl: base + "/object/public/" + path };
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    throw imageError("IMAGE_STORAGE_UNAVAILABLE");
  }
}
