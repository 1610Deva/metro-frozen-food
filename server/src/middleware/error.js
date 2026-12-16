import { fileURLToPath } from "node:url";

const temporaryDatabaseErrors = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);
const sourceUrl = new URL("../", import.meta.url);
const sourceRoots = [sourceUrl.href, fileURLToPath(sourceUrl).replaceAll("\\", "/")];
const diagnosticRoutes = new Set(["/api/branches", "/api/admin/batches/candidates"]);
const errorNames = new Set([
  "Error", "TypeError", "ReferenceError", "RangeError", "SyntaxError", "AggregateError",
  "PrismaClientKnownRequestError", "PrismaClientUnknownRequestError", "PrismaClientValidationError",
  "PrismaClientInitializationError", "PrismaClientRustPanicError",
]);

function sourceLocation(stack) {
  if (typeof stack !== "string") return undefined;
  for (const frame of stack.split("\n").slice(1)) {
    if (!/^\s+at\s/.test(frame)) continue;
    const normalized = frame.replaceAll("\\", "/");
    for (const root of sourceRoots) {
      const index = normalized.lastIndexOf(root);
      if (index < 0) continue;
      const location = normalized.slice(index + root.length).match(
        /^((?:[\w-]+\/)*[\w.-]+\.js):(\d{1,7}):\d+\)?\s*$/,
      );
      if (location) return `server/src/${location[1]}:${location[2]}`;
    }
  }
  return undefined;
}

function logDevelopmentError(error, req) {
  const requestPath = req.originalUrl?.split("?", 1)[0].replace(/\/$/, "").toLowerCase();
  const route = req.route?.path;
  const code = [error.code, error.errorCode].find(value => typeof value === "string" && /^P\d{4}$/.test(value));
  console.error({
    method: /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/.test(req.method) ? req.method : "UNKNOWN",
    route: diagnosticRoutes.has(requestPath) ? requestPath : typeof route === "string" ? route : undefined,
    errorName: errorNames.has(error.name) ? error.name : "Error",
    prismaCode: code,
    source: sourceLocation(error.stack),
  });
}

export function isTemporaryDatabaseError(error) {
  return temporaryDatabaseErrors.has(error.code ?? error.errorCode);
}

// Express identifies error middleware by its four-argument signature.
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (isTemporaryDatabaseError(error)) {
    return res.status(503).json({
      success: false,
      message: "Layanan sementara tidak tersedia. Silakan coba lagi.",
    });
  }
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Format JSON tidak valid." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ success: false, message: "Ukuran permintaan terlalu besar." });
  }
  if (process.env.NODE_ENV === "development") {
    logDevelopmentError(error, req);
  } else {
    console.error("Terjadi kesalahan server saat memproses permintaan.");
  }
  return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server." });
}
