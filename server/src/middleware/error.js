const temporaryDatabaseErrors = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"]);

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
  // Do not log request bodies, URLs, or exception details that can contain private data.
  console.error("Terjadi kesalahan server saat memproses permintaan.");
  return res.status(500).json({ success: false, message: "Terjadi kesalahan pada server." });
}
