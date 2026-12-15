import { createHash } from "node:crypto";

export const proofLimit = 5 * 1024 * 1024;
const formats = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };
export const proofTypes = Object.keys(formats);

export class PaymentError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function storageConfig(env) {
  try {
    const url = new URL(env.METRO_PROOF_STORAGE_URL);
    const bucket = env.METRO_PROOF_BUCKET;
    const key = env.METRO_PROOF_SERVICE_KEY;
    if (url.protocol !== "https:" || url.href !== url.origin + "/" ||
        !/^[a-z0-9][a-z0-9-]{1,62}$/.test(bucket ?? "") || !key?.trim()) return null;
    return { url: url.origin + "/storage/v1", bucket, key };
  } catch {
    return null;
  }
}

export function bankInstructions(env = process.env) {
  const name = env.METRO_BANK_NAME?.trim();
  const holder = env.METRO_BANK_HOLDER?.trim();
  const account = env.METRO_BANK_ACCOUNT?.trim();
  const mode = env.METRO_BANK_MODE;
  if (!["DEMO", "LIVE"].includes(mode) || !storageConfig(env) ||
      !name || !holder || [name, holder].some(x => x.length > 120 || /[\u0000-\u001f]/.test(x)) ||
      !/^\d{5,34}$/.test(account ?? "")) return null;
  return { name, holder, account, demo: mode === "DEMO" };
}

export function proofKey(orderId, bytes) {
  return orderId + "/" + createHash("sha256").update(bytes).digest("hex") + ".jpg";
}

export async function sanitizeProof(bytes, type) {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || !formats[type])
    throw new PaymentError(400, "Pilih bukti JPEG, PNG, atau WebP.");
  if (bytes.length > proofLimit) throw new PaymentError(413, "Batas ukuran bukti adalah 5 MiB.");
  const signatureMatches = {
    "image/jpeg": bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
    "image/png": bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
    "image/webp": bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP",
  };
  if (!signatureMatches[type]) throw new PaymentError(400, "Isi bukti tidak sesuai dengan format gambar.");
  const { default: sharp } = await import("sharp").catch(() => {
    throw new PaymentError(503, "Pemrosesan bukti belum tersedia.");
  });
  try {
    const image = sharp(bytes, { limitInputPixels: 16000000, failOn: "warning" });
    const meta = await image.metadata();
    if (meta.format !== formats[type] || (meta.pages ?? 1) !== 1) throw new Error();
    // Decode, strip metadata, and serve only the newly encoded still image.
    return await image.rotate().resize({ width: 2600, height: 2600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
  } catch {
    throw new PaymentError(400, "Bukti tidak dapat dibaca. Gunakan satu gambar hingga 16 megapiksel.");
  }
}

async function privateStore() {
  const config = storageConfig(process.env);
  const unavailable = () => new PaymentError(503, "Penyimpanan bukti belum tersedia. Periksa status pembayaran dan coba lagi.");
  if (!config) throw unavailable();
  const request = async (route, options = {}, timeout = 20000) => {
    try {
      return await fetch(config.url + route, {
        ...options, redirect: "error", signal: AbortSignal.timeout(timeout),
        headers: { apikey: config.key, Authorization: "Bearer " + config.key, ...options.headers },
      });
    } catch { throw unavailable(); }
  };
  const bucket = await request("/bucket/" + config.bucket, {}, 3000);
  const info = bucket.ok ? await bucket.json().catch(() => null) : null;
  if (info?.public !== false || info.id !== config.bucket) throw unavailable();
  return { request, bucket: config.bucket, unavailable };
}

export async function availableBank() {
  const bank = bankInstructions();
  if (!bank) return null;
  try {
    await Promise.all([import("sharp"), privateStore()]);
    return bank;
  } catch {
    return null;
  }
}

export async function storeProof(key, jpeg) {
  const store = await privateStore();
  const response = await store.request("/object/" + store.bucket + "/" + key, {
    method: "POST", headers: { "Content-Type": "image/jpeg", "x-upsert": "false" }, body: jpeg,
  });
  if (response.ok) return;
  const error = await response.json().catch(() => ({}));
  // Immutable per-order digest. A retry may find the identical upload already present.
  if (error.error === "Duplicate" || error.code === "KeyAlreadyExists" || error.code === "ResourceAlreadyExists") return;
  throw store.unavailable();
}

export async function readProof(key) {
  if (!/^[0-9a-f-]{36}\/[0-9a-f]{64}\.jpg$/.test(key)) throw new PaymentError(503, "Bukti tidak tersedia.");
  const store = await privateStore();
  const response = await store.request("/object/authenticated/" + store.bucket + "/" + key);
  if (!response.ok) throw store.unavailable();
  return Buffer.from(await response.arrayBuffer());
}
