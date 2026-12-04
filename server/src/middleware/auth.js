import prisma from "../lib/prisma.js";
import { COOKIE_NAME, verifyToken } from "../lib/token.js";

// Memastikan request datang dari user yang sudah login.
export async function authenticate(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) {
      return res
        .status(401)
        .json({ success: false, message: "Silakan masuk terlebih dahulu." });
    }

    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!user) {
      return res
        .status(401)
        .json({ success: false, message: "Sesi tidak valid." });
    }

    req.user = user;
    next();
  } catch {
    return res
      .status(401)
      .json({ success: false, message: "Sesi berakhir, silakan masuk lagi." });
  }
}

// Membatasi akses berdasarkan role. Contoh: authorize("ADMIN")
export function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Kamu tidak punya akses ke halaman ini.",
      });
    }
    next();
  };
}
